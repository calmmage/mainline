import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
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
  excerpt: "Idea: surface the obsidian vision pages in the mainline app",
  body: null,
  mtime: "2026-06-22T00:00:00Z",
  session: null
};

function mockFetchJson(payload: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ ok: true, json: async () => payload } as Response)
  );
}

describe("VisionsTab", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("renders vision notes with a Start work action", async () => {
    mockFetchJson([VISION]);
    render(<VisionsTab />);

    expect(await screen.findByText("View visions in Mainline app")).toBeInTheDocument();
    expect(screen.getByText(/inbox\/View visions in Mainline app\.md/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /start work/i })).toBeInTheDocument();
    // No linked chat yet → no Continue button.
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
