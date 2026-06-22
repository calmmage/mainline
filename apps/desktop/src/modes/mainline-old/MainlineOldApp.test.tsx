import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MainlineOldApp } from "./MainlineOldApp";

describe("MainlineOldApp startup", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows setup commands when the local API cannot be reached", async () => {
    render(<MainlineOldApp />);

    expect(await screen.findByRole("heading", { name: "Mainline API is offline" })).toBeInTheDocument();
    expect(screen.getByText("docker compose -f infra/docker-compose.yml up -d")).toBeInTheDocument();
    expect(
      screen.getByText("uv run uvicorn mainline_api.main:app --app-dir apps/api --reload --port 8765")
    ).toBeInTheDocument();
  });
});
