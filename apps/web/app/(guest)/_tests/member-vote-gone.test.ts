// The signed-in member's vote card on the plan link: no vote is offered on a pitch that has gone.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VoteCard } from "../_components/plan/VoteCard";
import type { PlanData } from "../_components/plan/PlanHome";

const kept = { name: "Test Terrace", category: "food", pricePerHeadMinor: null, currency: "KES", priceBand: null, label: null };
const pitch = (id: string, target: typeof kept | null) =>
  ({ id, placeId: id, eventId: null, byTilly: false, mine: false, pitchedBy: null, reason: null, flags: [], status: "active", target });

describe("a gone pitch on the member's vote card", () => {
  const data = { plan: { members: [] }, pitches: [pitch("gone", null), pitch("kept", kept)], votes: {}, totals: null } as unknown as PlanData;
  const html = renderToStaticMarkup(createElement(VoteCard, { planId: "p", data, disabled: false, track: ((p: Promise<unknown>) => p) as never, onVotes: () => undefined }));

  it("is listed as gone with no vote buttons; the other pitch keeps its own", () => {
    expect(html).toContain("No longer listed");
    expect(html).not.toContain("Your vote for No longer listed");
    expect(html).toContain("Your vote for Test Terrace");
  });
});

describe("totals on the member's vote card", () => {
  const totals = { planId: "p", voters: 1, pitches: [{ pitchId: "kept", love: 0, in: 1, maybe: 0, pass: 0, total: 1 }] };
  const draw = (votes: Record<string, string>) => {
    const data = { plan: { members: [], status: "voting" }, pitches: [pitch("kept", kept)], votes, totals } as unknown as PlanData;
    return renderToStaticMarkup(createElement(VoteCard, { planId: "p", data, disabled: false, track: ((p: Promise<unknown>) => p) as never, onVotes: () => undefined }));
  };

  it("wait for your own vote", () => expect(draw({})).not.toContain("1 in ·"));
  it("show once you have voted", () => expect(draw({ kept: "in" })).toContain("1 in · 0 maybe · 0 pass"));
});
