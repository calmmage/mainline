import {
  ExternalLink,
  Lightbulb,
  MessagesSquare,
  Play,
  RefreshCcw,
  RotateCcw
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { API_BASE, ApiUnavailableError, api } from "../../api";
import type { Vision, VisionSession } from "../../types";

const ISO_DAY = /^\d{4}-\d{2}-\d{2}/;

/** Creation day for grouping: `season` frontmatter if it's a date, else mtime's date. */
function dayKey(vision: Vision): string {
  if (vision.season && ISO_DAY.test(vision.season)) return vision.season.slice(0, 10);
  return vision.mtime.slice(0, 10);
}

function StatusBadge({ session }: { session?: VisionSession | null }) {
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
      <span className="rounded-full bg-amber/15 px-2 py-0.5 text-[10px] text-amber">launching…</span>
    );
  }
  return (
    <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] text-red-300">failed</span>
  );
}

function VisionRow({
  vision,
  selected,
  onSelect
}: {
  vision: Vision;
  selected: boolean;
  onSelect: (vision: Vision) => void;
}) {
  return (
    <button
      role="option"
      aria-selected={selected}
      onClick={() => onSelect(vision)}
      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${
        selected ? "bg-accent/15 text-slate-100" : "text-slate-300 hover:bg-panel2"
      }`}
    >
      <Lightbulb size={13} className={`shrink-0 ${selected ? "text-accent" : "text-slate-500"}`} />
      <span className="truncate">{vision.title}</span>
      {vision.session && <StatusBadge session={vision.session} />}
    </button>
  );
}

/** Editable note body. Mounts once the body has loaded (keyed by vision) so its draft
 *  starts correct; auto-saves on blur (focus change) when dirty. */
function BodyEditor({
  initial,
  onSave
}: {
  initial: string;
  onSave: (body: string) => Promise<string>;
}) {
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const dirty = draft !== initial;

  const save = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    setSaveError(false);
    try {
      const saved = await onSave(draft);
      setDraft(saved);
      setJustSaved(true);
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };

  const status = saving
    ? "saving…"
    : saveError
      ? "save failed"
      : dirty
        ? "unsaved — blur to save"
        : justSaved
          ? "saved"
          : "";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1">
      <textarea
        value={draft}
        spellCheck={false}
        onChange={(event) => {
          setDraft(event.target.value);
          setJustSaved(false);
        }}
        onBlur={() => void save()}
        className="min-h-0 flex-1 resize-none rounded-lg border border-line bg-panel2 p-3 font-mono text-xs leading-relaxed text-slate-200 outline-none focus:border-accent/50"
      />
      <div
        className={`h-3 text-right text-[10px] ${saveError ? "text-red-300" : "text-slate-500"}`}
      >
        {status}
      </div>
    </div>
  );
}

function DetailPane({
  vision,
  body,
  sessions,
  loading,
  busy,
  onStart,
  onContinue,
  onSave,
  onOpenObsidian
}: {
  vision: Vision;
  body: string | null;
  sessions: VisionSession[];
  loading: boolean;
  busy: boolean;
  onStart: (vision: Vision) => void;
  onContinue: (vision: Vision) => void;
  onSave: (vision: Vision, body: string) => Promise<string>;
  onOpenObsidian: (vision: Vision) => void;
}) {
  const linked = vision.session?.status === "linked" && vision.session.session_id;
  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Lightbulb size={16} className="text-accent" />
          <h2 className="text-lg font-semibold text-slate-100">{vision.title}</h2>
          <StatusBadge session={vision.session} />
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          <span>{dayKey(vision)}</span>
          {vision.project && <span>· {vision.project}</span>}
          {vision.repo && <span>· repo {vision.repo}</span>}
          <span className="truncate font-mono">· {vision.rel_path}</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          className="flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs text-slate-200 hover:bg-panel2 disabled:opacity-50"
          onClick={() => onStart(vision)}
          disabled={busy}
          title="Open a builder-agent chat for this vision"
        >
          <Play size={13} />
          Start work
        </button>
        {linked && (
          <button
            className="flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs text-accent hover:bg-panel2 disabled:opacity-50"
            onClick={() => onContinue(vision)}
            disabled={busy}
            title="Resume the saved chat"
          >
            <RotateCcw size={13} />
            Continue
          </button>
        )}
        <button
          className="flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs text-slate-200 hover:bg-panel2"
          onClick={() => onOpenObsidian(vision)}
          title="Open this note in Obsidian"
        >
          <ExternalLink size={13} />
          Open in Obsidian
        </button>
      </div>

      {loading && body === null ? (
        <div className="min-h-0 flex-1 rounded-lg border border-line bg-panel2 p-3 text-xs text-slate-500">
          Loading…
        </div>
      ) : (
        <BodyEditor
          key={vision.id}
          initial={body ?? vision.excerpt}
          onSave={(draft) => onSave(vision, draft)}
        />
      )}

      {sessions.length > 0 && (
        <div className="flex flex-col gap-1">
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
            Sessions ({sessions.length})
          </div>
          {sessions.map((session) => (
            <div
              key={session.id}
              className="flex items-center justify-between gap-2 rounded-md border border-line bg-panel px-2 py-1 text-[11px] text-slate-400"
            >
              <span className="flex items-center gap-2">
                <StatusBadge session={session} />
                <span className="font-mono">{session.runner}</span>
              </span>
              <span className="font-mono text-slate-600">{session.started_at.slice(0, 16)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function VisionsTab() {
  const [visions, setVisions] = useState<Vision[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offlineApiBase, setOfflineApiBase] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [body, setBody] = useState<string | null>(null);
  const [sessions, setSessions] = useState<VisionSession[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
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

  // Newest day first; visions arrive newest-mtime-first so day order is preserved.
  const groups = useMemo(() => {
    const byDay = new Map<string, Vision[]>();
    for (const vision of visions) {
      const key = dayKey(vision);
      const list = byDay.get(key) ?? [];
      list.push(vision);
      byDay.set(key, list);
    }
    return [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [visions]);
  const flat = useMemo(() => groups.flatMap(([, items]) => items), [groups]);

  const selected = useMemo(
    () => visions.find((vision) => vision.id === selectedId) ?? null,
    [visions, selectedId]
  );

  const select = useCallback(async (vision: Vision) => {
    setSelectedId(vision.id);
    setDetailLoading(true);
    setBody(null);
    setSessions([]);
    try {
      const [full, history] = await Promise.all([
        api.vision(vision.id),
        api.visionSessions(vision.id)
      ]);
      setBody(full.body ?? full.excerpt);
      setSessions(history);
    } catch (caught) {
      if (!(caught instanceof ApiUnavailableError)) {
        setError(caught instanceof Error ? caught.message : String(caught));
      }
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const move = (delta: number) => {
    if (!flat.length) return;
    const index = flat.findIndex((vision) => vision.id === selectedId);
    const next = index < 0 ? 0 : Math.min(flat.length - 1, Math.max(0, index + delta));
    void select(flat[next]);
  };

  const onStart = async (vision: Vision) => {
    setBusyId(vision.id);
    setError(null);
    try {
      const session = await api.startVisionWork(vision.id);
      setVisions((prev) => prev.map((v) => (v.id === vision.id ? { ...v, session } : v)));
      setSessions((prev) => [session, ...prev]);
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

  // Editor auto-save (on blur). Returns the canonical saved body so the editor resyncs.
  const onSave = async (vision: Vision, draft: string): Promise<string> => {
    setError(null);
    const saved = await api.saveVisionBody(vision.id, draft);
    const savedBody = saved.body ?? draft;
    setBody(savedBody);
    setVisions((prev) => prev.map((v) => (v.id === vision.id ? { ...v, excerpt: saved.excerpt } : v)));
    return savedBody;
  };

  const onOpenObsidian = async (vision: Vision) => {
    setError(null);
    try {
      await api.openVisionInObsidian(vision.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  return (
    <section className="flex h-full w-full flex-col">
      <header className="flex items-center justify-between border-b border-line px-5 py-3">
        <div>
          <div className="text-xs uppercase tracking-widest text-accent">Main</div>
          <h1 className="text-lg font-semibold text-slate-100">Visions</h1>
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
        <div className="m-3 rounded-lg border border-amber/40 bg-amber/10 p-3 text-sm text-amber">
          Starting the backend… waiting for the Mainline API at {offlineApiBase}. This retries
          automatically; if it persists, check Docker is running (logs: /tmp/mainline-backend.log).
        </div>
      )}
      {error && (
        <div className="m-3 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {/* Master: compact list grouped by day, mouse + keyboard select */}
        <div
          role="listbox"
          aria-label="Visions"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              move(1);
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              move(-1);
            }
          }}
          className="w-72 shrink-0 overflow-y-auto border-r border-line p-2 outline-none focus:ring-1 focus:ring-accent/40"
        >
          {!offlineApiBase && !loading && visions.length === 0 && (
            <div className="flex flex-col items-center gap-2 p-6 text-center text-xs text-slate-500">
              <MessagesSquare size={18} />
              No vision notes. Add `type: vision` frontmatter to an obsidian note.
            </div>
          )}
          {groups.map(([day, items]) => (
            <div key={day} className="mb-2">
              <div className="px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                {day}
              </div>
              {items.map((vision) => (
                <VisionRow
                  key={vision.id}
                  vision={vision}
                  selected={vision.id === selectedId}
                  onSelect={(v) => void select(v)}
                />
              ))}
            </div>
          ))}
        </div>

        {/* Detail: selected vision opens on the right half */}
        <div className="min-w-0 flex-1">
          {selected ? (
            <DetailPane
              vision={selected}
              body={body}
              sessions={sessions}
              loading={detailLoading}
              busy={busyId === selected.id}
              onStart={onStart}
              onContinue={onContinue}
              onSave={onSave}
              onOpenObsidian={onOpenObsidian}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-slate-600">
              <Lightbulb size={22} />
              Select a vision to open it here.
              <span className="text-[11px]">Source: {API_BASE}/visions · ↑/↓ to navigate</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
