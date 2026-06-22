import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Vision } from "../../types";
import { VisionsTab } from "./VisionsTab";

const VISION: Vision = {
  id: "260807712dfb",
  path: "/Users/x/work/mainline/obsidian/inbox/View visions in Mainline app.md",
  rel_path: "inbox/View visions in Mainline app.md",
  title: "View visions in Mainline app",
  type: "vision",
  season: "2026-06-22",
  project: null,
  repo: null,
  excerpt: "Idea: surface the obsidian vision pages in the mainline app",
  body: null,
  mtime: "2026-06-22T00:00:00Z",
  session: null
};

/** Route the three endpoints the tab calls: list, single (body), sessions history. */
function mockApi() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL) => {
      const u = String(url);
      let payload: unknown = [];
      if (u.endsWith("/sessions")) payload = [];
      else if (/\/visions\/[^/]+$/.test(u)) payload = { ...VISION, body: "the full body" };
      else if (u.endsWith("/visions")) payload = [VISION];
      return { ok: true, json: async () => payload } as Response;
    })
  );
}

describe("VisionsTab", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists visions, then opens the selected one in the detail pane", async () => {
    mockApi();
    render(<VisionsTab />);

    // Master list shows the title; detail actions are hidden until a vision is selected.
    const row = await screen.findByText("View visions in Mainline app");
    expect(screen.queryByRole("button", { name: /start work/i })).not.toBeInTheDocument();

    fireEvent.click(row);

    // Detail pane: rel_path, Start work, Open in Obsidian; no Continue (no linked chat).
    expect(await screen.findByText(/inbox\/View visions in Mainline app\.md/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /start work/i })).toBeInTheDocument();
    const obsidian = screen.getByRole("link", { name: /open in obsidian/i });
    expect(obsidian).toHaveAttribute("href", expect.stringContaining("obsidian://open?path="));
    expect(screen.queryByRole("button", { name: /continue/i })).not.toBeInTheDocument();
  });

  describe("offline", () => {
    beforeEach(() => {
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    });

    it("shows an offline notice when the API is unreachable", async () => {
      render(<VisionsTab />);
      expect(await screen.findByText(/waiting for the Mainline API/i)).toBeInTheDocument();
    });
  });
});
