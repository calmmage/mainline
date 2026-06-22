import {
  AlertTriangle,
  Bot,
  CalendarClock,
  Check,
  ChevronRight,
  GitBranch,
  ListTree,
  Play,
  Plus,
  Radar,
  RefreshCcw,
  Search,
  Sparkles,
  TerminalSquare
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import { API_BASE, ApiUnavailableError, api } from "../../api";
import { buildNodeTree, mainlineNodes, statusTone } from "../../domain";
import type { Automation, ChronologyEvent, MainlineNode, RunDetail, TreeNode, World } from "../../types";

type View = "start" | "mainline" | "tree" | "task" | "runs" | "chronology";

export function MainlineOldApp() {
  const [worlds, setWorlds] = useState<World[]>([]);
  const [selectedWorldId, setSelectedWorldId] = useState<string | null>(null);
  const [nodes, setNodes] = useState<MainlineNode[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedRun, setSelectedRun] = useState<RunDetail | null>(null);
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [chronology, setChronology] = useState<ChronologyEvent[]>([]);
  const [view, setView] = useState<View>("start");
  const [error, setError] = useState<string | null>(null);
  const [offlineApiBase, setOfflineApiBase] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const selectedWorld = worlds.find((world) => world.id === selectedWorldId) ?? null;
  const selectedNode = nodes.find((node) => node.id === selectedNodeId) ?? null;
  const activeNodes = useMemo(() => mainlineNodes(nodes), [nodes]);
  const tree = useMemo(() => buildNodeTree(nodes), [nodes]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const loadedWorlds = await api.worlds();
      setOfflineApiBase(null);
      setWorlds(loadedWorlds);
      const worldId = selectedWorldId ?? loadedWorlds[0]?.id ?? null;
      setSelectedWorldId(worldId);
      if (worldId) {
        const [loadedNodes, loadedAutomations, loadedChronology] = await Promise.all([
          api.nodes(worldId),
          api.automations(),
          api.chronology()
        ]);
        setNodes(loadedNodes);
        setAutomations(loadedAutomations.filter((automation) => automation.world_id === worldId));
        setChronology(loadedChronology.events.filter((event) => event.world_id === worldId));
        if (!selectedNodeId && loadedNodes[0]) setSelectedNodeId(loadedNodes[0].id);
        if (view === "start" && loadedWorlds.length > 0) setView("mainline");
      }
    } catch (caught) {
      if (caught instanceof ApiUnavailableError) {
        setOfflineApiBase(caught.apiBase);
      } else {
        setError(caught instanceof Error ? caught.message : String(caught));
      }
    } finally {
      setLoading(false);
    }
  }, [selectedNodeId, selectedWorldId, view]);

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const refreshWorld = async (nextWorldId = selectedWorldId) => {
    if (!nextWorldId) return;
    const [loadedNodes, loadedChronology, loadedAutomations] = await Promise.all([
      api.nodes(nextWorldId),
      api.chronology(),
      api.automations()
    ]);
    setNodes(loadedNodes);
    setChronology(loadedChronology.events.filter((event) => event.world_id === nextWorldId));
    setAutomations(loadedAutomations.filter((automation) => automation.world_id === nextWorldId));
  };

  const openRun = async (runId: string) => {
    const detail = await api.run(runId);
    setSelectedRun(detail);
    setView("runs");
  };

  return (
    <div className="app-shell">
      <aside className="nav">
        <div className="brand">
          <div className="brand-mark">ML</div>
          <div>
            <div className="brand-title">Mainline</div>
            <div className="brand-subtitle">active path</div>
          </div>
        </div>
        <button className="nav-command" onClick={() => setCommandOpen(true)}>
          <Search size={14} />
          Command
          <kbd>⌘K</kbd>
        </button>
        <NavButton icon={<Plus size={16} />} active={view === "start"} onClick={() => setView("start")}>
          Start World
        </NavButton>
        <NavButton icon={<Radar size={16} />} active={view === "mainline"} onClick={() => setView("mainline")}>
          Mainline
        </NavButton>
        <NavButton icon={<ListTree size={16} />} active={view === "tree"} onClick={() => setView("tree")}>
          Project Tree
        </NavButton>
        <NavButton icon={<TerminalSquare size={16} />} active={view === "task"} onClick={() => setView("task")}>
          Task Detail
        </NavButton>
        <NavButton icon={<Bot size={16} />} active={view === "runs"} onClick={() => setView("runs")}>
          Agent Timeline
        </NavButton>
        <NavButton
          icon={<CalendarClock size={16} />}
          active={view === "chronology"}
          onClick={() => setView("chronology")}
        >
          Chronology
        </NavButton>
        <div className="nav-footer">
          <button className="ghost-button" onClick={() => void load()}>
            <RefreshCcw size={14} /> Refresh
          </button>
          <span>{loading ? "syncing" : "local"}</span>
        </div>
      </aside>

      <main className="main">
        {error && <div className="error-strip">{error}</div>}
        <Header world={selectedWorld} worlds={worlds} onWorldChange={setSelectedWorldId} onRefresh={refreshWorld} />
        {offlineApiBase ? (
          <ApiOfflinePanel apiBase={offlineApiBase} onRetry={() => void load()} loading={loading} />
        ) : (
          <>
            {view === "start" && <StartWorld onCreated={(world) => {
              setWorlds((current) => [world, ...current]);
              setSelectedWorldId(world.id);
              setView("mainline");
              void refreshWorld(world.id);
            }} />}
            {view === "mainline" && (
              <MainlineView nodes={activeNodes} onSelect={(node) => {
                setSelectedNodeId(node.id);
                setView("task");
              }} />
            )}
            {view === "tree" && (
              <ProjectTreeView tree={tree} selectedNodeId={selectedNodeId} onSelect={setSelectedNodeId} />
            )}
            {view === "task" && selectedWorld && (
              <TaskDetail
                world={selectedWorld}
                node={selectedNode}
                nodes={nodes}
                onSelect={setSelectedNodeId}
                onChanged={() => void refreshWorld()}
                onRunCreated={(runId) => void openRun(runId)}
              />
            )}
            {view === "runs" && (
              <RunTimeline run={selectedRun} onApply={async (runId) => {
                await api.applyRun(runId);
                await refreshWorld();
                await openRun(runId);
              }} />
            )}
            {view === "chronology" && <Chronology events={chronology} onOpenRun={(runId) => void openRun(runId)} />}
          </>
        )}
      </main>

      <aside className="context">
        <ContextPanel
          world={selectedWorld}
          node={selectedNode}
          automations={automations}
          onAutomationRun={(runId) => void openRun(runId)}
          onChanged={() => void refreshWorld()}
        />
      </aside>

      {commandOpen && (
        <CommandPalette
          onClose={() => setCommandOpen(false)}
          actions={[
            ["Show Mainline", () => setView("mainline")],
            ["Open Project Tree", () => setView("tree")],
            ["Open Task Detail", () => setView("task")],
            ["Open Chronology", () => setView("chronology")],
            ["Refresh", () => void load()]
          ]}
        />
      )}
    </div>
  );
}

function ApiOfflinePanel({
  apiBase,
  onRetry,
  loading
}: {
  apiBase: string;
  onRetry: () => void;
  loading: boolean;
}) {
  return (
    <section className="screen offline-screen" aria-live="polite">
      <div className="offline-heading">
        <AlertTriangle size={24} />
        <div>
          <div className="eyebrow">Startup dependency</div>
          <h2>Mainline API is offline</h2>
        </div>
      </div>
      <p>
        The desktop shell loaded, but it could not reach the local API at <code>{apiBase}</code>. Start Postgres and the
        FastAPI service, then retry the connection.
      </p>
      <div className="startup-commands">
        <div>
          <small>Start storage</small>
          <code>docker compose -f infra/docker-compose.yml up -d</code>
        </div>
        <div>
          <small>Start API</small>
          <code>uv run uvicorn mainline_api.main:app --app-dir apps/api --reload --port 8770</code>
        </div>
      </div>
      <div className="button-row">
        <button className="primary-button" onClick={onRetry} disabled={loading}>
          <RefreshCcw size={16} /> {loading ? "Checking..." : "Retry connection"}
        </button>
        <span className="path-pill">Expected API: {API_BASE}</span>
      </div>
    </section>
  );
}

function Header({
  world,
  worlds,
  onWorldChange,
  onRefresh
}: {
  world: World | null;
  worlds: World[];
  onWorldChange: (worldId: string) => void;
  onRefresh: (worldId?: string) => Promise<void>;
}) {
  return (
    <header className="topbar">
      <div>
        <div className="eyebrow">World</div>
        <h1>{world?.name ?? "No world selected"}</h1>
      </div>
      <div className="topbar-actions">
        <select
          value={world?.id ?? ""}
          onChange={(event) => {
            onWorldChange(event.target.value);
            void onRefresh(event.target.value);
          }}
        >
          {worlds.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <span className="path-pill">{world?.repo_path ?? "Create a world to begin"}</span>
      </div>
    </header>
  );
}

function StartWorld({ onCreated }: { onCreated: (world: World) => void }) {
  const [name, setName] = useState("Mainline Alpha");
  const [repoPath, setRepoPath] = useState("/Users/petrlavrov/work/projects/mainline");
  const [description, setDescription] = useState("A local command center world.");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const world = await api.createWorld({ name, repo_path: repoPath, description_md: description });
    await api.createNode(world.id, {
      type: "project",
      title: "Core App",
      why_md: "Make project work navigable without showing the whole backlog.",
      status: "active",
      visibility: "foregrounded",
      mainline_rank: 1
    });
    await api.createNode(world.id, {
      type: "direction",
      title: "Agent Run History",
      why_md: "AI work must become inspectable project memory.",
      status: "active",
      visibility: "foregrounded",
      mainline_rank: 2
    });
    onCreated(world);
  }

  return (
    <section className="screen start-screen">
      <div className="screen-title">
        <div>
          <div className="eyebrow">Start New World</div>
          <h2>Create a repo-linked workspace</h2>
        </div>
        <Sparkles size={22} />
      </div>
      <form className="form-grid" onSubmit={(event) => void submit(event)}>
        <label>
          Name
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          Repo path
          <input value={repoPath} onChange={(event) => setRepoPath(event.target.value)} />
        </label>
        <label className="span-2">
          Why this world exists
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <button className="primary-button" type="submit">
          <Plus size={16} /> Start World
        </button>
      </form>
    </section>
  );
}

function MainlineView({ nodes, onSelect }: { nodes: MainlineNode[]; onSelect: (node: MainlineNode) => void }) {
  return (
    <section className="screen">
      <div className="screen-title">
        <div>
          <div className="eyebrow">Active few</div>
          <h2>Mainline</h2>
        </div>
        <span className="metric">{nodes.length} foregrounded</span>
      </div>
      <div className="mainline-list">
        {nodes.map((node, index) => (
          <button className="mainline-row" key={node.id} onClick={() => onSelect(node)}>
            <span className="rank">{String(index + 1).padStart(2, "0")}</span>
            <span>
              <strong>{node.title}</strong>
              <small>{node.why_md ?? node.next_action ?? "No context yet"}</small>
            </span>
            <StatusPill status={node.status} />
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
    </section>
  );
}

function ProjectTreeView({
  tree,
  selectedNodeId,
  onSelect
}: {
  tree: TreeNode[];
  selectedNodeId: string | null;
  onSelect: (nodeId: string) => void;
}) {
  return (
    <section className="screen">
      <div className="screen-title">
        <div>
          <div className="eyebrow">Full structure</div>
          <h2>Project Tree</h2>
        </div>
        <GitBranch size={22} />
      </div>
      <div className="tree-panel">
        {tree.map((node) => (
          <TreeRow key={node.id} node={node} depth={0} selectedNodeId={selectedNodeId} onSelect={onSelect} />
        ))}
      </div>
    </section>
  );
}

function TreeRow({
  node,
  depth,
  selectedNodeId,
  onSelect
}: {
  node: TreeNode;
  depth: number;
  selectedNodeId: string | null;
  onSelect: (nodeId: string) => void;
}) {
  const [open, setOpen] = useState(depth < 2);
  return (
    <div>
      <div className={`tree-row ${selectedNodeId === node.id ? "selected" : ""}`} style={{ paddingLeft: 12 + depth * 18 }}>
        <button className="icon-button" onClick={() => setOpen((value) => !value)}>
          <ChevronRight size={14} className={open ? "rotate" : ""} />
        </button>
        <button className="tree-title" onClick={() => onSelect(node.id)}>
          <span>{node.title}</span>
          <small>{node.type}</small>
        </button>
        <StatusPill status={node.status} />
      </div>
      {open &&
        node.children.map((child) => (
          <TreeRow key={child.id} node={child} depth={depth + 1} selectedNodeId={selectedNodeId} onSelect={onSelect} />
        ))}
    </div>
  );
}

function TaskDetail({
  world,
  node,
  nodes,
  onSelect,
  onChanged,
  onRunCreated
}: {
  world: World;
  node: MainlineNode | null;
  nodes: MainlineNode[];
  onSelect: (nodeId: string) => void;
  onChanged: () => void;
  onRunCreated: (runId: string) => void;
}) {
  const [title, setTitle] = useState(node?.title ?? "");
  const [why, setWhy] = useState(node?.why_md ?? "");
  const [nextAction, setNextAction] = useState(node?.next_action ?? "");
  const [prompt, setPrompt] = useState("Inspect this task and autonomously move it forward.");

  useEffect(() => {
    setTitle(node?.title ?? "");
    setWhy(node?.why_md ?? "");
    setNextAction(node?.next_action ?? "");
  }, [node?.id]);

  if (!node) {
    return (
      <section className="screen">
        <h2>Select a task</h2>
      </section>
    );
  }
  const currentNode = node;

  async function save() {
    await api.patchNode(currentNode.id, { title, why_md: why, next_action: nextAction });
    onChanged();
  }

  async function createChild(type: "task" | "objective") {
    const child = await api.createNode(world.id, {
      type,
      parent_id: currentNode.id,
      title: type === "objective" ? "New objective" : "New task",
      why_md: "Created from task detail.",
      status: "available",
      visibility: "collapsed"
    });
    onChanged();
    onSelect(child.id);
  }

  async function startRun(runner: "manual" | "codex" | "claude") {
    const run = await api.createRun({
      world_id: world.id,
      node_id: currentNode.id,
      runner,
      prompt,
      proposed_changes:
        runner === "manual" ? { node: { next_action: "Review the latest run artifact." } } : {}
    });
    onRunCreated(run.id);
  }

  const children = nodes.filter((item) => item.parent_id === node.id);

  return (
    <section className="screen task-detail">
      <div className="screen-title">
        <div>
          <div className="eyebrow">{node.type}</div>
          <h2>{node.title}</h2>
        </div>
        <StatusPill status={node.status} />
      </div>
      <div className="detail-grid">
        <div className="editor-panel">
          <label>
            Title
            <input value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label>
            Why this matters
            <textarea value={why} onChange={(event) => setWhy(event.target.value)} />
          </label>
          <label>
            Next action
            <input value={nextAction} onChange={(event) => setNextAction(event.target.value)} />
          </label>
          <button className="primary-button" onClick={() => void save()}>
            <Check size={16} /> Save state
          </button>
        </div>
        <div className="agent-panel">
          <h3>Agent launch</h3>
          <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} />
          <div className="button-row">
            <button onClick={() => void startRun("codex")}>
              <Bot size={15} /> Codex
            </button>
            <button onClick={() => void startRun("claude")}>
              <Bot size={15} /> Claude
            </button>
            <button onClick={() => void startRun("manual")}>
              <Play size={15} /> Manual
            </button>
          </div>
          <div className="button-row">
            <button onClick={() => void createChild("task")}>Create task</button>
            <button onClick={() => void createChild("objective")}>Create objective</button>
          </div>
        </div>
      </div>
      <h3>Objectives / children</h3>
      <div className="children-list">
        {children.map((child) => (
          <button key={child.id} onClick={() => onSelect(child.id)}>
            <span>{child.title}</span>
            <StatusPill status={child.status} />
          </button>
        ))}
      </div>
    </section>
  );
}

function RunTimeline({ run, onApply }: { run: RunDetail | null; onApply: (runId: string) => Promise<void> }) {
  if (!run) {
    return (
      <section className="screen">
        <h2>No run selected</h2>
      </section>
    );
  }
  return (
    <section className="screen">
      <div className="screen-title">
        <div>
          <div className="eyebrow">{run.runner}</div>
          <h2>Run Timeline</h2>
        </div>
        <StatusPill status={run.status} />
      </div>
      <div className="timeline">
        {run.events.map((event) => (
          <div className="timeline-event" key={event.id}>
            <span className="sequence">{event.sequence}</span>
            <div>
              <strong>{event.title}</strong>
              <small>{event.event_type}</small>
              {event.body_md && <p>{event.body_md}</p>}
            </div>
          </div>
        ))}
      </div>
      <div className="artifact-grid">
        {run.artifacts.map((artifact) => (
          <article key={artifact.id} className="artifact">
            <h3>{artifact.title}</h3>
            <pre>{artifact.content_md}</pre>
          </article>
        ))}
      </div>
      <button className="primary-button" onClick={() => void onApply(run.id)}>
        <Check size={16} /> Apply proposed changes
      </button>
    </section>
  );
}

function Chronology({ events, onOpenRun }: { events: ChronologyEvent[]; onOpenRun: (runId: string) => void }) {
  return (
    <section className="screen">
      <div className="screen-title">
        <div>
          <div className="eyebrow">Global event log</div>
          <h2>Chronology</h2>
        </div>
        <span className="metric">{events.length} events</span>
      </div>
      <div className="chronology-list">
        {events.map((event) => (
          <button key={event.id} onClick={() => onOpenRun(event.run_id)}>
            <span>{new Date(event.ts).toLocaleString()}</span>
            <strong>{event.title}</strong>
            <small>{event.runner} / {event.event_type}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

function ContextPanel({
  world,
  node,
  automations,
  onAutomationRun,
  onChanged
}: {
  world: World | null;
  node: MainlineNode | null;
  automations: Automation[];
  onAutomationRun: (runId: string) => void;
  onChanged: () => void;
}) {
  async function ensureAutomation(kind: "daily_digest" | "stale_work_sweep") {
    if (!world) return;
    const existing = automations.find((automation) => automation.kind === kind);
    const automation =
      existing ??
      (await api.createAutomation({
        world_id: world.id,
        name: kind === "daily_digest" ? "Daily Digest" : "Stale Work Sweep",
        kind,
        schedule: "manual",
        prompt: kind === "daily_digest" ? "Summarize active work." : "Find stale branches."
      }));
    const run = await api.runAutomation(automation.id);
    onChanged();
    onAutomationRun(run.id);
  }

  return (
    <div className="context-panel">
      <div>
        <div className="eyebrow">Context</div>
        <h3>{node?.title ?? "No task selected"}</h3>
        <p>{node?.why_md ?? "Select a node to see why it matters and launch agents."}</p>
      </div>
      <div className="context-section">
        <h4>Automations</h4>
        <button onClick={() => void ensureAutomation("daily_digest")}>Run Daily Digest</button>
        <button onClick={() => void ensureAutomation("stale_work_sweep")}>Run Stale Sweep</button>
      </div>
      <div className="context-section">
        <h4>Hints</h4>
        <p>Foreground only active work. Keep side paths collapsed until they become relevant.</p>
      </div>
    </div>
  );
}

function CommandPalette({
  actions,
  onClose
}: {
  actions: [string, () => void][];
  onClose: () => void;
}) {
  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div className="palette" onClick={(event) => event.stopPropagation()}>
        <div className="palette-input">
          <Search size={16} />
          <span>Command palette</span>
        </div>
        {actions.map(([label, action]) => (
          <button
            key={label}
            onClick={() => {
              action();
              onClose();
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function NavButton({
  children,
  icon,
  active,
  onClick
}: {
  children: string;
  icon: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button className={`nav-button ${active ? "active" : ""}`} onClick={onClick}>
      {icon}
      {children}
    </button>
  );
}

function StatusPill({ status }: { status: string }) {
  return <span className={`status-pill ${statusTone(status)}`}>{status.replace("_", " ")}</span>;
}
