export interface FlowNode {
  id: string;
  label: string;
  kind: "page" | "table" | "service" | "flow";
  file?: string;
  columns?: string[];
  updated_at?: string;
  commit_message?: string;
}
export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}
export interface FlowGraph {
  nodes: FlowNode[];
  edges: FlowEdge[];
  warnings?: string[];
}
export interface FlowSnapshot {
  project_id: string;
  repo: string;
  branch: string;
  sha: string;
  commit_message: string;
  synced_at: string | null;
  graphs: Record<string, FlowGraph>;
  mermaid: Record<string, string>;
  manual_sources: Record<string, string>;
  status: "idle" | "syncing" | "ready" | "error";
  error: string | null;
  webhook_ready: boolean;
}
export interface FlowDeployment {
  id: string;
  project_id: string;
  state: string;
  url: string | null;
  sha: string;
  author: string;
  created_at: string;
  screenshot_path: string | null;
  description?: string;
}
