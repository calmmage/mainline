import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  ExternalLink,
  Eye,
  EyeOff,
  RefreshCcw,
  ShieldCheck,
  Terminal,
  XCircle
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { API_BASE, ApiUnavailableError, api } from "../../api";
import type { DesiredFeature } from "../../types";

const LINK_RE = /^[a-z][a-z0-9+.-]*:\/\//i; // http(s)://, raycast://, etc.

function checkBadge(status: DesiredFeature["last_check_status"]) {
  if (status === "pass")
    return { icon: <CheckCircle2 size={14} className="text-accent" />, label: "passing" };
  if (status === "fail")
    return { icon: <XCircle size={14} className="text-red-400" />, label: "failing" };
  return { icon: <CircleDashed size={14} className="text-slate-500" />, label: "unchecked" };
}

function HumanCheck({ value }: { value: string }) {
  if (LINK_RE.test(value.trim())) {
    return (
      <a
        href={value.trim()}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 text-accent hover:underline"
      >
        <ExternalLink size={12} />
        {value.trim()}
      </a>
    );
  }
  return <span className="text-slate-300">{value}</span>;
}

function FeatureRow({
  feature,
  onToggle
}: {
  feature: DesiredFeature;
  onToggle: (id: string, patch: Partial<DesiredFeature>) => void;
}) {
  const badge = checkBadge(feature.last_check_status);
  const lastChecked = feature.last_auto_checked_at
    ? new Date(feature.last_auto_checked_at).toLocaleString()
    : "never";

  return (
    <div
      className={`rounded-lg border border-line bg-panel2 p-3 ${
        feature.deprecated ? "opacity-50" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium text-slate-100">{feature.title}</span>
            {feature.deprecated && (
              <span className="rounded bg-slate-700/60 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-slate-300">
                deprecated
              </span>
            )}
          </div>
          {feature.notes_md && (
            <p className="mt-1 text-xs text-slate-400">{feature.notes_md}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1 text-xs text-slate-400" title={badge.label}>
          {badge.icon}
          <span>{badge.label}</span>
        </div>
      </div>

      <div className="mt-2 space-y-1 text-xs">
        {feature.how_to_check_human && (
          <div className="flex items-baseline gap-2">
            <span className="shrink-0 text-slate-500">check (human):</span>
            <HumanCheck value={feature.how_to_check_human} />
          </div>
        )}
        {feature.how_to_check_ai && (
          <div className="flex items-baseline gap-2">
            <span className="shrink-0 text-slate-500">check (ai):</span>
            <code className="inline-flex items-center gap-1 rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
              <Terminal size={11} />
              {feature.how_to_check_ai}
            </code>
          </div>
        )}
        <div className="flex items-baseline gap-2 text-slate-500">
          <span>last auto-checked:</span>
          <span>{lastChecked}</span>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-4 border-t border-line/60 pt-2 text-xs">
        <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
          <input
            type="checkbox"
            checked={feature.stable}
            onChange={(e) => onToggle(feature.id, { stable: e.target.checked })}
          />
          <ShieldCheck size={13} className={feature.stable ? "text-accent" : "text-slate-500"} />
          stable
        </label>
        <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
          <input
            type="checkbox"
            checked={feature.deprecated}
            onChange={(e) => onToggle(feature.id, { deprecated: e.target.checked })}
          />
          deprecated
        </label>
      </div>
    </div>
  );
}

function ProjectGroup({
  project,
  features,
  onToggle
}: {
  project: string;
  features: DesiredFeature[];
  onToggle: (id: string, patch: Partial<DesiredFeature>) => void;
}) {
  const [open, setOpen] = useState(false);
  const failing = features.filter((f) => f.last_check_status === "fail").length;

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-panel">
      <button
        className="flex w-full items-center gap-2 px-4 py-3 text-left hover:bg-panel2"
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronRight
          size={16}
          className={`text-slate-500 transition-transform ${open ? "rotate-90" : ""}`}
        />
        <span className="font-medium text-slate-100">{project}</span>
        <span className="rounded-full bg-panel2 px-2 py-0.5 text-xs text-slate-400">
          {features.length}
        </span>
        {failing > 0 && (
          <span className="flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-xs text-red-400">
            <AlertTriangle size={11} />
            {failing} failing
          </span>
        )}
      </button>
      {open && (
        <div className="space-y-2 border-t border-line p-3">
          {features.map((feature) => (
            <FeatureRow key={feature.id} feature={feature} onToggle={onToggle} />
          ))}
        </div>
      )}
    </div>
  );
}

export function DesiredFeaturesApp() {
  const [features, setFeatures] = useState<DesiredFeature[]>([]);
  const [showHidden, setShowHidden] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offlineApiBase, setOfflineApiBase] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const loaded = await api.desiredFeatures();
      setOfflineApiBase(null);
      setFeatures(loaded);
    } catch (caught) {
      if (caught instanceof ApiUnavailableError) setOfflineApiBase(caught.apiBase);
      else setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onToggle = async (id: string, patch: Partial<DesiredFeature>) => {
    // Optimistic update, then persist.
    setFeatures((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
    try {
      const updated = await api.patchDesiredFeature(id, patch);
      setFeatures((prev) => prev.map((f) => (f.id === id ? updated : f)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      void load();
    }
  };

  const visible = useMemo(
    () => (showHidden ? features : features.filter((f) => !f.stable && !f.deprecated)),
    [features, showHidden]
  );

  const groups = useMemo(() => {
    const byProject = new Map<string, DesiredFeature[]>();
    for (const f of visible) {
      const list = byProject.get(f.project) ?? [];
      list.push(f);
      byProject.set(f.project, list);
    }
    return [...byProject.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [visible]);

  const hiddenCount = features.length - visible.length;

  return (
    <section className="mx-auto flex h-full w-full max-w-3xl flex-col gap-4 p-6">
      <header className="flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-accent">Experimental</div>
          <h1 className="text-xl font-semibold text-slate-100">Desired System Features</h1>
          <p className="text-xs text-slate-500">
            Behaviours your tools should have — recorded by agents, reviewed here.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="flex items-center gap-1.5 rounded-lg border border-line bg-panel2 px-3 py-1.5 text-xs text-slate-300 hover:bg-panel"
            onClick={() => setShowHidden((v) => !v)}
            title="Stable and deprecated features are hidden by default"
          >
            {showHidden ? <EyeOff size={14} /> : <Eye size={14} />}
            {showHidden ? "Hide stable/deprecated" : `Show stable/deprecated${hiddenCount ? ` (${hiddenCount})` : ""}`}
          </button>
          <button
            className="flex items-center gap-1.5 rounded-lg border border-line bg-panel2 px-3 py-1.5 text-xs text-slate-300 hover:bg-panel disabled:opacity-50"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCcw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>
      </header>

      {offlineApiBase && (
        <div className="rounded-lg border border-amber/40 bg-amber/10 p-3 text-sm text-amber">
          Mainline API not reachable at {offlineApiBase}. Start it to load features.
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {!offlineApiBase && !loading && groups.length === 0 && (
        <div className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-slate-500">
          {features.length === 0
            ? "No features recorded yet. Agents append them as you chat."
            : "All features are stable or deprecated — toggle “Show stable/deprecated” to see them."}
        </div>
      )}

      <div className="flex flex-col gap-3">
        {groups.map(([project, items]) => (
          <ProjectGroup key={project} project={project} features={items} onToggle={onToggle} />
        ))}
      </div>

      <footer className="mt-auto text-[10px] text-slate-600">
        Source: <code className="font-mono">{API_BASE}/desired-features</code> · “stable” is
        manual-only; AI never checks it.
      </footer>
    </section>
  );
}
