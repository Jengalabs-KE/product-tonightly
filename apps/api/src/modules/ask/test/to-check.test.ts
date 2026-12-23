/**
 * The places to check (walk pwalk9, M8) go out through the same last checks as every other card.
 * No database: the one query is answered by hand. Every name is made up.
 */
import { describe, expect, it } from "vitest";
import type { FinderAnswer, FinderOption } from "../agents";
import { guestNothing } from "../guest";
import { stillShowable } from "../stream";

const LIVE = "00000000-0000-4000-8000-000000000001";
const GONE = "00000000-0000-4000-8000-000000000002";
const card = (refId: string) => ({ refId, origin: "database", kind: "place", title: "Made-up", sources: [], cautions: ["Halal not confirmed. Ask them first."] }) as unknown as FinderOption;
/** Only `LIVE` is still listed. */
const deps = { db: { service: async () => [{ id: LIVE }] } } as unknown as Parameters<typeof stillShowable>[0];

describe("places to check", () => {
  it("one that is no longer listed is not sent", async () => {
    const a = await stillShowable(deps, { kind: "no_results", closest: [], toCheck: [card(LIVE), card(GONE)] } as unknown as FinderAnswer);
    expect(a.kind === "no_results" && a.toCheck?.map((o) => o.refId)).toEqual([LIVE]);
  });

  it("a guest on a plan is offered them, not told that nothing is known", () => {
    const a = { kind: "no_results", closest: [], toCheck: [card(LIVE)] } as unknown as FinderAnswer;
    const r = guestNothing(a, " around Westlands");
    expect(r.message).toBe("No place around Westlands is confirmed to fit yet. These are places to check with them first.");
    expect(r.picks.map((p) => p.refId)).toEqual([LIVE]);
  });

  it("a guest is told as before when there is nothing to check", () => {
    const r = guestNothing({ kind: "no_results", closest: [] } as unknown as FinderAnswer, "");
    expect(r.message).toBe("I don't know of anything like that for this plan's time. Try other words.");
    expect(r.picks).toEqual([]);
  });
});
