import type {
  Automation,
  ChronologyEvent,
  DesiredFeature,
  MainlineNode,
  Run,
  RunDetail,
  Vision,
  VisionSession,
  World
} from "./types";

export const API_BASE = import.meta.env.VITE_MAINLINE_API_URL ?? "http://127.0.0.1:8770";

export class ApiUnavailableError extends Error {
  readonly apiBase: string;
  readonly originalError?: unknown;

  constructor(apiBase: string, cause?: unknown) {
    super(`Mainline API is not reachable at ${apiBase}.`);
    this.name = "ApiUnavailableError";
    this.apiBase = apiBase;
    this.originalError = cause;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
      ...init
    });
  } catch (caught) {
    throw new ApiUnavailableError(API_BASE, caught);
  }
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`${response.status} ${response.statusText}: ${body}`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const api = {
  worlds: () => request<World[]>("/worlds"),
  createWorld: (body: { name: string; repo_path: string; description_md?: string }) =>
    request<World>("/worlds", { method: "POST", body: JSON.stringify(body) }),
  nodes: (worldId: string, mainline = false) =>
    request<MainlineNode[]>(`/worlds/${worldId}/nodes${mainline ? "?mainline=true" : ""}`),
  createNode: (worldId: string, body: Partial<MainlineNode> & { type: string; title: string }) =>
    request<MainlineNode>(`/worlds/${worldId}/nodes`, {
      method: "POST",
      body: JSON.stringify(body)
    }),
  patchNode: (nodeId: string, body: Partial<MainlineNode>) =>
    request<MainlineNode>(`/nodes/${nodeId}`, { method: "PATCH", body: JSON.stringify(body) }),
  createRun: (body: {
    world_id: string;
    node_id?: string | null;
    runner: "manual" | "codex" | "claude";
    prompt?: string;
    proposed_changes?: Record<string, unknown>;
  }) => request<Run>("/runs", { method: "POST", body: JSON.stringify(body) }),
  run: (runId: string) => request<RunDetail>(`/runs/${runId}`),
  applyRun: (runId: string) =>
    request<{ applied: boolean; updated_node_id?: string }>(`/runs/${runId}/apply`, {
      method: "POST"
    }),
  chronology: () => request<{ events: ChronologyEvent[] }>("/chronology"),
  automations: () => request<Automation[]>("/automations"),
  createAutomation: (body: {
    world_id: string;
    name: string;
    kind: "daily_digest" | "stale_work_sweep";
    schedule: string;
    prompt?: string;
  }) => request<Automation>("/automations", { method: "POST", body: JSON.stringify(body) }),
  runAutomation: (automationId: string) =>
    request<Run>(`/automations/${automationId}/run-now`, { method: "POST" }),
  streamUrl: (runId: string) => `${API_BASE}/runs/${runId}/events/stream`,
  desiredFeatures: () => request<DesiredFeature[]>("/desired-features"),
  patchDesiredFeature: (featureId: string, body: Partial<DesiredFeature>) =>
    request<DesiredFeature>(`/desired-features/${featureId}`, {
      method: "PATCH",
      body: JSON.stringify(body)
    }),
  visions: () => request<Vision[]>("/visions"),
  vision: (visionId: string) => request<Vision>(`/visions/${visionId}`),
  visionSessions: (visionId: string) =>
    request<VisionSession[]>(`/visions/${visionId}/sessions`),
  saveVisionBody: (visionId: string, body: string) =>
    request<Vision>(`/visions/${visionId}`, { method: "PUT", body: JSON.stringify({ body }) }),
  openVisionInObsidian: (visionId: string) =>
    request<void>(`/visions/${visionId}/open-in-obsidian`, { method: "POST" }),
  startVisionWork: (visionId: string, runner: "claude" | "codex" = "claude") =>
    request<VisionSession>(`/visions/${visionId}/start-work`, {
      method: "POST",
      body: JSON.stringify({ runner })
    }),
  continueVisionWork: (visionId: string) =>
    request<VisionSession>(`/visions/${visionId}/continue`, { method: "POST" })
};
