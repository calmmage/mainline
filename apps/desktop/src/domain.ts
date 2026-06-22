import type { MainlineNode, TreeNode } from "./types";

const ACTIVE_STATUSES = new Set(["active", "in_progress", "waiting", "blocked"]);

export function mainlineNodes(nodes: MainlineNode[]): MainlineNode[] {
  return [...nodes]
    .filter((node) => node.visibility === "foregrounded" && ACTIVE_STATUSES.has(node.status))
    .sort((a, b) => {
      const aRank = a.mainline_rank ?? Number.MAX_SAFE_INTEGER;
      const bRank = b.mainline_rank ?? Number.MAX_SAFE_INTEGER;
      if (aRank !== bRank) return aRank - bRank;
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return a.title.localeCompare(b.title);
    });
}

export function buildNodeTree(nodes: MainlineNode[]): TreeNode[] {
  const byId = new Map<string, TreeNode>();
  for (const node of nodes) {
    byId.set(node.id, { ...node, children: [] });
  }

  const roots: TreeNode[] = [];
  for (const treeNode of byId.values()) {
    if (treeNode.parent_id && byId.has(treeNode.parent_id)) {
      byId.get(treeNode.parent_id)!.children.push(treeNode);
    } else {
      roots.push(treeNode);
    }
  }

  const sortTree = (items: TreeNode[]) => {
    items.sort((a, b) => {
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return a.title.localeCompare(b.title);
    });
    items.forEach((item) => sortTree(item.children));
  };
  sortTree(roots);
  return roots;
}

export function statusTone(status: string): string {
  if (status === "blocked" || status === "failed") return "danger";
  if (status === "waiting") return "amber";
  if (status === "done") return "done";
  if (status === "in_progress") return "accent";
  return "muted";
}
