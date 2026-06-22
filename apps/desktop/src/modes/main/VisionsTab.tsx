import {
  Lightbulb,
  MessagesSquare,
  Play,
  RefreshCcw,
  RotateCcw
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { API_BASE, ApiUnavailableError, api } from "../../api";
import type { Vision } from "../../types";

function SessionBadge({ vision }: { vision: Vision }) {
  const session = vision.session;
  if (!session) return null;
  if (session.status === "linked" && session.session_id) {
    return (
      <span className="rounded-full bg-accent/15 px-2 py-0.5 font-mono text-[10px] text-accent">
        chat {session.session_id.slice(0, 8)}
      </span>
    );
  }
  if (session.status === "pending") {
    return (
      <span className="rounded-full bg-amber/15 px-2 py-0.5 text-[10px] text-amber">
        launching…
      </span>
    );
  }
  return null;
}

function VisionCard({
  vision,
  busy,
  onStart,
  onContinue
}: {
  vision: Vision;
  busy: boolean;
  onStart: (vision: Vision) => void;
  onContinue: (vision: Vision) => void;
}) {
  const linked = vision.session?.status === "linked" && vision.session.session_id;

  return (
    <div className="rounded-lg border border-line bg-panel2 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Lightbulb size={14} className="shrink-0 text-accent" />
            <span className="truncate font-medium text-slate-100">{vision.title}</span>
            <SessionBadge vision={vision} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            {vision.project && <span>{vision.project}</span>}
            {vision.season && <span>· {vision.season}</span>}
            <span className="truncate font-mono">· {vision.rel_path}</span>
          </div>
          {vision.excerpt && (
            <p className="mt-2 line-clamp-3 whitespace-pre-line text-xs text-slate-400">
              {vision.excerpt}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-stretch gap-1.5">
          <button
            className="flex items-center justify-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs text-slate-200 hover:bg-panel2 disabled:opacity-50"
            onClick={() => onStart(vision)}
            disabled={busy}
            title="Open a builder-agent chat for this vision"
          >
            <Play size={13} />
            Start work
          </button>
          {linked && (
            <button
              className="flex items-center justify-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs text-accent hover:bg-panel2 disabled:opacity-50"
              onClick={() => onContinue(vision)}
              disabled={busy}
              title="Resume the saved chat"
            >
              <RotateCcw size={13} />
              Continue
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function VisionsTab() {
  const [visions, setVisions] = useState<Vision[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offlineApiBase, setOfflineApiBase] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // The app launches its backend on startup; retry while it boots.
  const retries = useRef(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const loaded = await api.visions();
      retries.current = 0;
      setOfflineApiBase(null);
      setVisions(loaded);
    } catch (caught) {
      if (caught instanceof ApiUnavailableError) {
        setOfflineApiBase(caught.apiBase);
        if (retries.current < 8) {
          retries.current += 1;
          window.setTimeout(() => void load(), 3000);
        }
      } else {
        setError(caught instanceof Error ? caught.message : String(caught));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onStart = async (vision: Vision) => {
    setBusyId(vision.id);
    setError(null);
    try {
      const session = await api.startVisionWork(vision.id);
      // Reflect the pending chat immediately, then poll so the discovered id shows up.
      setVisions((prev) => prev.map((v) => (v.id === vision.id ? { ...v, session } : v)));
      window.setTimeout(() => void load(), 4000);
      window.setTimeout(() => void load(), 9000);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusyId(null);
    }
  };

  const onContinue = async (vision: Vision) => {
    setBusyId(vision.id);
    setError(null);
    try {
      await api.continueVisionWork(vision.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusyId(null);
    }
  };

  const groups = useMemo(() => {
    const byProject = new Map<string, Vision[]>();
    for (const v of visions) {
      const key = v.project ?? "—";
      const list = byProject.get(key) ?? [];
      list.push(v);
      byProject.set(key, list);
    }
    return [...byProject.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [visions]);

  return (
    <section className="mx-auto flex h-full w-full max-w-3xl flex-col gap-4 p-6">
      <header className="flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-accent">Main</div>
          <h1 className="text-xl font-semibold text-slate-100">Visions</h1>
          <p className="text-xs text-slate-500">
            Obsidian vision pages — start a builder-agent chat and resume it later.
          </p>
        </div>
        <button
          className="flex items-center gap-1.5 rounded-lg border border-line bg-panel2 px-3 py-1.5 text-xs text-slate-300 hover:bg-panel disabled:opacity-50"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCcw size={14} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </header>

      {offlineApiBase && (
        <div className="rounded-lg border border-amber/40 bg-amber/10 p-3 text-sm text-amber">
          Starting the backend… waiting for the Mainline API at {offlineApiBase}. This retries
          automatically; if it persists, check Docker is running (logs: /tmp/mainline-backend.log).
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {!offlineApiBase && !loading && visions.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line p-8 text-center text-sm text-slate-500">
          <MessagesSquare size={20} />
          No vision notes found. Add `type: vision` frontmatter to an obsidian note.
        </div>
      )}

      <div className="flex flex-col gap-4">
        {groups.map(([project, items]) => (
          <div key={project} className="flex flex-col gap-2">
            <div className="px-1 text-xs font-medium uppercase tracking-wide text-slate-500">
              {project}
            </div>
            {items.map((vision) => (
              <VisionCard
                key={vision.id}
                vision={vision}
                busy={busyId === vision.id}
                onStart={onStart}
                onContinue={onContinue}
              />
            ))}
          </div>
        ))}
      </div>

      <footer className="mt-auto text-[10px] text-slate-600">
        Source: <code className="font-mono">{API_BASE}/visions</code> · launches{" "}
        <code className="font-mono">/builder-agent &lt;vision&gt;</code>; chat id discovered on disk.
      </footer>
    </section>
  );
}
