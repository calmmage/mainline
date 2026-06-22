import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

/** Route the endpoints the tab calls; returns the fetch mock for call assertions. */
function mockApi() {
  const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    let payload: unknown = [];
    let status = 200;
    if (u.endsWith("/open-in-obsidian")) status = 204;
    else if (u.endsWith("/sessions")) payload = [];
    else if (/\/visions\/[^/]+$/.test(u) && method === "PUT")
      payload = { ...VISION, body: "edited body" };
    else if (/\/visions\/[^/]+$/.test(u)) payload = { ...VISION, body: "the full body" };
    else if (u.endsWith("/visions")) payload = [VISION];
    return { ok: true, status, json: async () => payload } as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("VisionsTab", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists visions, then opens the selected one in an editable detail pane", async () => {
    mockApi();
    render(<VisionsTab />);

    const row = await screen.findByText("View visions in Mainline app");
    expect(screen.queryByRole("button", { name: /start work/i })).not.toBeInTheDocument();

    fireEvent.click(row);

    expect(await screen.findByText(/inbox\/View visions in Mainline app\.md/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /start work/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /open in obsidian/i })).toBeInTheDocument();
    // The body is an editable textarea seeded with the loaded body.
    const editor = (await screen.findByDisplayValue("the full body")) as HTMLTextAreaElement;
    expect(editor.tagName).toBe("TEXTAREA");
  });

  it("auto-saves the body on blur (PUT)", async () => {
    const fetchMock = mockApi();
    render(<VisionsTab />);
    fireEvent.click(await screen.findByText("View visions in Mainline app"));
    const editor = await screen.findByDisplayValue("the full body");

    fireEvent.change(editor, { target: { value: "new content" } });
    fireEvent.blur(editor);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/visions\/260807712dfb$/),
        expect.objectContaining({ method: "PUT", body: JSON.stringify({ body: "new content" }) })
      )
    );
  });

  it("opens in Obsidian via the backend", async () => {
    const fetchMock = mockApi();
    render(<VisionsTab />);
    fireEvent.click(await screen.findByText("View visions in Mainline app"));
    fireEvent.click(await screen.findByRole("button", { name: /open in obsidian/i }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/visions\/260807712dfb\/open-in-obsidian$/),
        expect.objectContaining({ method: "POST" })
      )
    );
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
