export type NodeStatus =
  | "available"
  | "active"
  | "in_progress"
  | "waiting"
  | "blocked"
  | "done"
  | "failed"
  | "abandoned";

export type NodeVisibility = "hidden" | "collapsed" | "foregrounded" | "archived";

export type NodeType =
  | "project"
  | "direction"
  | "task"
  | "objective"
  | "note"
  | "decision"
  | "artifact_ref";

export interface World {
  id: string;
  name: string;
  repo_path: string;
  description_md?: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface MainlineNode {
  id: string;
  world_id: string;
  parent_id?: string | null;
  type: NodeType;
  title: string;
  why_md?: string | null;
  body_md?: string | null;
  done_definition_md?: string | null;
  next_action?: string | null;
  status: NodeStatus;
  visibility: NodeVisibility;
  sort_order: number;
  mainline_rank?: number | null;
  created_at: string;
  updated_at: string;
}

export interface TreeNode extends MainlineNode {
  children: TreeNode[];
}

export interface RunEvent {
  id: string;
  run_id: string;
  sequence: number;
  ts: string;
  event_type: string;
  title: string;
  body_md?: string | null;
  metadata_json: Record<string, unknown>;
}

export interface Artifact {
  id: string;
  world_id: string;
  node_id?: string | null;
  run_id?: string | null;
  artifact_type: string;
  title: string;
  content_md?: string | null;
  file_path?: string | null;
  metadata_json: Record<string, unknown>;
  created_at: string;
}

export interface Run {
  id: string;
  world_id: string;
  node_id?: string | null;
  source_type: string;
  runner: string;
  status: string;
  mode: string;
  prompt?: string | null;
  final_output_md?: string | null;
  proposed_changes_json: Record<string, unknown>;
  created_at: string;
}

export interface RunDetail extends Run {
  events: RunEvent[];
  artifacts: Artifact[];
}

export interface Automation {
  id: string;
  world_id: string;
  name: string;
  kind: "daily_digest" | "stale_work_sweep";
  schedule: string;
  prompt?: string | null;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export type CheckStatus = "pass" | "fail" | "unknown";

export interface DesiredFeature {
  id: string;
  project: string;
  title: string;
  deprecated: boolean;
  /** Manual-only trust flag. AI never sets true; auto-check may only clear it. */
  stable: boolean;
  how_to_check_human?: string | null;
  how_to_check_ai?: string | null;
  last_auto_checked_at?: string | null;
  last_check_status: CheckStatus;
  notes_md?: string | null;
  created_at: string;
  updated_at: string;
}

export interface VisionSession {
  id: string;
  vision_id: string;
  vision_path: string;
  vision_title: string;
  runner: "claude" | "codex";
  cwd: string;
  status: "pending" | "linked" | "failed";
  session_id?: string | null;
  resume_command?: string | null;
  started_at: string;
  linked_at?: string | null;
}

export interface Vision {
  id: string;
  path: string;
  rel_path: string;
  title: string;
  type?: string | null;
  season?: string | null;
  project?: string | null;
  repo?: string | null;
  excerpt: string;
  body?: string | null;
  mtime: string;
  /** Latest launched chat for this vision, if any. */
  session?: VisionSession | null;
}

export interface ChronologyEvent {
  id: string;
  run_id: string;
  world_id: string;
  node_id?: string | null;
  source_type: string;
  runner: string;
  event_type: string;
  title: string;
  body_md?: string | null;
  ts: string;
  metadata_json: Record<string, unknown>;
}
