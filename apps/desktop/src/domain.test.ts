import { describe, expect, it } from "vitest";

import { buildNodeTree, mainlineNodes } from "./domain";
import type { MainlineNode } from "./types";

const nodes: MainlineNode[] = [
  {
    id: "project",
    world_id: "world",
    type: "project",
    title: "Core App",
    status: "active",
    visibility: "foregrounded",
    sort_order: 0,
    mainline_rank: 1,
    created_at: "2026-05-21T00:00:00Z",
    updated_at: "2026-05-21T00:00:00Z"
  },
  {
    id: "side",
    world_id: "world",
    type: "task",
    title: "Someday polish",
    status: "available",
    visibility: "collapsed",
    sort_order: 1,
    mainline_rank: null,
    created_at: "2026-05-21T00:00:00Z",
    updated_at: "2026-05-21T00:00:00Z"
  },
  {
    id: "task",
    world_id: "world",
    parent_id: "project",
    type: "task",
    title: "Run history",
    status: "in_progress",
    visibility: "foregrounded",
    sort_order: 0,
    mainline_rank: 2,
    created_at: "2026-05-21T00:00:00Z",
    updated_at: "2026-05-21T00:00:00Z"
  }
];

describe("Mainline domain helpers", () => {
  it("filters and orders only foregrounded active work", () => {
    expect(mainlineNodes(nodes).map((node) => node.title)).toEqual(["Core App", "Run history"]);
  });

  it("builds a parent-child tree without losing side work", () => {
    const tree = buildNodeTree(nodes);
    expect(tree.map((node) => node.id)).toEqual(["project", "side"]);
    expect(tree[0].children.map((node) => node.id)).toEqual(["task"]);
  });
});
