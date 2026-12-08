/**
 * T35: a Maybe is never counted as going. The guest "It's on" card says "N going" from the people
 * who are Going (`in`); a Maybe, an invite and a Can't go are not in it. Every name is made up.
 */
import { describe, expect, it } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ItsOn } from "../_components/plan/ItsOn";

const member = (userId: string, firstName: string, state: string, role = "member") => ({
  userId, firstName, state, role, joinApproved: true, kind: "member", answered: true,
});

function card(states: string[]): string {
  const names = ["Amani", "Wanjiru", "Otieno", "Achieng", "Kamau"];
  const members = states.map((s, i) => member(`00000000-0000-4000-8000-00000000000${i}`, names[i]!, s, i === 0 ? "organiser" : "member"));
  const data = {
    plan: { members, agreedWindow: null, proposedWindow: null },
    pitches: [{ id: "p1", placeId: null, eventId: null }],
    result: { status: "decided", winningPitchId: "p1", reasons: [], runnerUpIds: [], needsOrganiserConfirm: false, organiserConfirmed: true, summary: "It's on.", tieMessage: null },
    resultFailed: false,
  };
  return renderToStaticMarkup(React.createElement(ItsOn, { data: data as never, planId: "plan-1" }));
}

describe("a Maybe is not going on the It's on card", () => {
  it("counts only the people who are Going", () => {
    const html = card(["in", "in", "maybe", "invited", "out"]);
    expect(html).toContain("2 going");
    expect(html).not.toContain("3 going");
    expect(html).not.toContain("5 going");
  });

  it("a Maybe alone gives no going count above the people who said yes", () => {
    expect(card(["in", "maybe", "maybe"])).toContain("1 going");
  });
});
