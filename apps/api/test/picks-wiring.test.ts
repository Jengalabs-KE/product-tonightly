/**
 * No database. The live route for Tilly's picks must hand the agent the Explore port
 * (pbp64 fix1): without it the picks silently come from the old search.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const seen: { ports?: unknown; explore?: unknown; audit?: unknown }[] = [];
const { explorePort, explorePicksPort } = vi.hoisted(() => {
  const port = { marker: "explore-port" };
  return { explorePort: port, explorePicksPort: vi.fn(() => port) };
});

vi.mock("../src/modules/pitches/candidates", () => ({ explorePicksPort }));
vi.mock("../src/modules/ask/runtime", () => ({
  askRuntime: async () => ({ catalog: { marker: "catalog" }, tilly: { audit: { marker: "audit" } } }),
}));
vi.mock("../src/lib/agent-pause", async (real) => ({ ...(await real<typeof import("../src/lib/agent-pause")>()), agentOff: async () => false }));
vi.mock("../src/modules/ask/suggest", () => ({
  CapReached: class CapReached extends Error {},
  PlanNotOpen: class PlanNotOpen extends Error {},
  planForPicks: async () => ({ open: true, citySlug: "nairobi", groupSize: 2, tillyPicksOn: true }),
  suggestPorts: () => ({ marker: "old-ports" }),
}));
vi.mock("../src/modules/ask/agents", () => ({
  lightClean: (s: string) => s,
  redactPII: (s: string) => s,
  SuggestAgent: class {
    constructor(d: { ports?: unknown; explore?: unknown; audit?: unknown }) {
      seen.push(d);
    }
    async run() {
      return { kind: "nothing_fits", message: "none" };
    }
  },
}));

beforeEach(() => {
  seen.length = 0;
  explorePicksPort.mockClear();
});

describe("POST /plans/:planId/tilly-picks wiring", () => {
  it("builds the agent with the Explore port, and keeps the old ports and audit", async () => {
    const { askHandlers } = await import("../src/modules/ask/routes");
    const deps = { marker: "deps" };
    const out = await askHandlers.tillyPicks({
      deps,
      user: { userId: "user-1" },
      params: { planId: "plan-1" },
      body: { trigger: "picks" },
    } as never);
    expect(out).toMatchObject({ kind: "nothing_fits" });
    expect(explorePicksPort).toHaveBeenCalledWith(deps, { marker: "catalog" }, "user-1");
    expect(seen).toHaveLength(1);
    expect(seen[0]!.explore).toBe(explorePort);
    expect(seen[0]!.ports).toEqual({ marker: "old-ports" });
    expect(seen[0]!.audit).toEqual({ marker: "audit" });
  });
});
