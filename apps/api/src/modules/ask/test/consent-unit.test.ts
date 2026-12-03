/**
 * The AI consent check on its own (no database): only a yes as the newest answer counts, and a
 * visitor with no account never counts and never reaches the database.
 */
import { describe, expect, it } from "vitest";
import type { Deps } from "../../../deps";
import { hasAiConsent } from "../consent";

/** A database that returns the given rows (newest first, as the query orders them) and counts the calls. */
function depsWith(rows: { type: string; granted: boolean; wordingVersion: string; surface: string; at: Date }[]) {
  const seen = { calls: 0 };
  const tx = (async () => rows.slice(0, 1)) as unknown;
  const deps = {
    db: {
      service: async (_who: string | null, fn: (t: unknown) => Promise<unknown>) => {
        seen.calls++;
        return fn(tx);
      },
    },
  } as unknown as Deps;
  return { deps, seen };
}
const row = (granted: boolean) => ({ type: "ai_chat", granted, wordingVersion: "c-ai-1", surface: "ios.ask", at: new Date("2026-12-03T10:00:00Z") });

describe("hasAiConsent", () => {
  it("is false when the person was never asked", async () => {
    const { deps } = depsWith([]);
    expect(await hasAiConsent(deps, { userId: "u1", signedIn: true })).toBe(false);
  });
  it("is true when the newest answer is a yes", async () => {
    const { deps } = depsWith([row(true)]);
    expect(await hasAiConsent(deps, { userId: "u1", signedIn: true })).toBe(true);
  });
  it("is false when the newest answer is a no or a withdrawal", async () => {
    const { deps } = depsWith([row(false)]);
    expect(await hasAiConsent(deps, { userId: "u1", signedIn: true })).toBe(false);
  });
  it("is false for a visitor with no account, without asking the database", async () => {
    const { deps, seen } = depsWith([row(true)]);
    expect(await hasAiConsent(deps, { userId: "anon:ip:x|dev:y", signedIn: false })).toBe(false);
    expect(seen.calls).toBe(0);
  });
});
