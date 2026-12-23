// The API sends no counts to someone who has not voted (GD-10), so the page must not turn that into
// "0 people have voted"; and the note about seeing totals shows only while it is true.
import { VOTE_TOTALS_NOTE } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlanTheme } from "../kit";
import { PlanHome } from "../PlanHome";
import { makeData, makePlan, PLAN } from "./world";
import "./views";

const NOTE = VOTE_TOTALS_NOTE.split(".")[0]!;
const draw = (data: ReturnType<typeof makeData>) =>
  renderToStaticMarkup(<PlanTheme><PlanHome planId={PLAN} initial={{ data }} /></PlanTheme>).replace(/&#x27;/g, "'");
const noCounts = { planId: PLAN, pitches: [], voters: 0 };

describe("a plan whose totals are not the reader's yet", () => {
  it("does not say nobody has voted", () => {
    const html = draw(makeData({ votes: new Map(), totals: noCounts }));
    expect(html).toContain("The plan locks on its own");
    expect(html).not.toContain("0 people have voted");
  });
  it("drops the totals note when the votes are hidden", () => {
    expect(draw(makeData({ totals: { ...noCounts, hidden: true } }))).not.toContain(NOTE);
  });
  it("drops the totals note once the plan is decided, and keeps it before your vote", () => {
    expect(draw(makeData({ votes: new Map(), totals: noCounts }))).toContain(NOTE);
    expect(draw(makeData({ planOver: { status: "locked", agreedWindow: makePlan().proposedWindow, deadline: null } }))).not.toContain(NOTE);
  });
  it("does not show hidden votes' counts on a plan that expired with no decision", () => {
    const html = draw(makeData({ votes: new Map(), planOver: { status: "expired", deadline: null } }));
    expect(html).not.toContain("1 in · 1 maybe");
    expect(draw(makeData({ planOver: { status: "locked", agreedWindow: makePlan().proposedWindow, deadline: null }, votes: new Map() }))).toContain("2 in");
  });
});
