use std::fs::OpenOptions;
use std::io::{Read, Write};
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

/// Port the FastAPI backend listens on (must match the frontend's API_BASE).
/// Dedicated to Mainline to avoid colliding with other local services on 8765.
const API_PORT: u16 = 8770;
const BACKEND_LOG: &str = "/tmp/mainline-backend.log";

/// Holds the backend child process so we can stop it when the app quits.
fn backend_slot() -> &'static Mutex<Option<Child>> {
    static SLOT: OnceLock<Mutex<Option<Child>>> = OnceLock::new();
    SLOT.get_or_init(|| Mutex::new(None))
}

fn home() -> String {
    std::env::var("HOME").unwrap_or_default()
}

/// Repo root that holds `apps/api` and `infra/docker-compose.yml`.
fn repo_dir() -> PathBuf {
    if let Ok(p) = std::env::var("MAINLINE_REPO_DIR") {
        return PathBuf::from(p);
    }
    PathBuf::from(home()).join("work/projects/mainline-app")
}

/// First path that exists, else the bare command name (resolved via PATH at exec).
fn resolve(candidates: &[String], fallback: &str) -> String {
    candidates
        .iter()
        .find(|p| Path::new(p).exists())
        .cloned()
        .unwrap_or_else(|| fallback.to_string())
}

fn find_docker() -> String {
    resolve(
        &[
            "/usr/local/bin/docker".into(),
            "/opt/homebrew/bin/docker".into(),
        ],
        "docker",
    )
}

fn find_uv() -> String {
    resolve(
        &[
            "/opt/homebrew/bin/uv".into(),
            format!("{}/.local/bin/uv", home()),
            format!("{}/.cargo/bin/uv", home()),
        ],
        "uv",
    )
}

/// Build the backend command. Prefer the repo venv's python directly so the
/// spawned child IS uvicorn — killing it on exit actually stops the server.
/// (`uv run uvicorn` wraps uvicorn in a child that orphans when the wrapper
/// dies, leaking the server on the port.)
fn backend_command(repo: &Path) -> Command {
    let venv_python = repo.join(".venv/bin/python");
    let port = API_PORT.to_string();
    let uvicorn_args = [
        "-m",
        "uvicorn",
        "mainline_api.main:app",
        "--app-dir",
        "apps/api",
        "--host",
        "127.0.0.1",
        "--port",
        &port,
    ];
    if venv_python.exists() {
        let mut cmd = Command::new(venv_python);
        cmd.args(uvicorn_args);
        cmd
    } else {
        // Fallback: uv run (creates the venv if missing; may orphan on exit).
        let mut cmd = Command::new(find_uv());
        cmd.arg("run");
        cmd.args(uvicorn_args);
        cmd
    }
}

fn log_stdio() -> Stdio {
    OpenOptions::new()
        .create(true)
        .append(true)
        .open(BACKEND_LOG)
        .map(Stdio::from)
        .unwrap_or_else(|_| Stdio::null())
}

/// True only if OUR backend answers `GET /health` with `{"status":"ok"}` —
/// so a foreign service squatting the port is not mistaken for the backend.
fn backend_healthy(port: u16) -> bool {
    let addr = format!("127.0.0.1:{port}");
    let Ok(sock) = addr.parse() else { return false };
    let Ok(mut stream) = TcpStream::connect_timeout(&sock, Duration::from_millis(300)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(700)));
    if stream
        .write_all(b"GET /health HTTP/1.0\r\nHost: localhost\r\n\r\n")
        .is_err()
    {
        return false;
    }
    let mut buf = String::new();
    let _ = stream.read_to_string(&mut buf);
    buf.contains("200") && buf.contains("\"status\":\"ok\"")
}

/// Ensure Postgres is up (docker compose) and spawn the FastAPI backend.
/// Returns the backend child, or None if it was already healthy / couldn't start.
fn start_backend() -> Option<Child> {
    if backend_healthy(API_PORT) {
        eprintln!("[mainline] backend already healthy on :{API_PORT} — not spawning");
        return None;
    }

    let repo = repo_dir();
    if !repo.join("apps/api").is_dir() {
        eprintln!("[mainline] repo not found at {repo:?}; cannot launch backend");
        return None;
    }

    // 1. Bring Postgres up and wait for it to be healthy (no manual docker step).
    let compose = repo.join("infra/docker-compose.yml");
    let docker_status = Command::new(find_docker())
        .arg("compose")
        .arg("-f")
        .arg(&compose)
        .args(["up", "-d", "--wait", "--wait-timeout", "45"])
        .current_dir(&repo)
        .stdout(log_stdio())
        .stderr(log_stdio())
        .status();
    eprintln!("[mainline] docker compose up: {docker_status:?}");

    // 2. Spawn uvicorn against that Postgres.
    let child = backend_command(&repo)
        .current_dir(&repo)
        .stdout(log_stdio())
        .stderr(log_stdio())
        .spawn();

    match child {
        Ok(c) => {
            eprintln!("[mainline] backend spawned (pid {}) on :{API_PORT}", c.id());
            Some(c)
        }
        Err(e) => {
            eprintln!("[mainline] failed to spawn backend: {e}");
            None
        }
    }
}

fn stop_backend() {
    if let Ok(mut slot) = backend_slot().lock() {
        if let Some(mut child) = slot.take() {
            let _ = child.kill();
            let _ = child.wait();
            eprintln!("[mainline] backend stopped");
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .setup(|_app| {
            // Launch the backend off the UI thread so the window shows immediately;
            // the frontend retries until the API is reachable.
            std::thread::spawn(|| {
                if let Some(child) = start_backend() {
                    if let Ok(mut slot) = backend_slot().lock() {
                        *slot = Some(child);
                    }
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Mainline")
        .run(|_app_handle, event| {
            if let tauri::RunEvent::Exit = event {
                stop_backend();
            }
        });
}
