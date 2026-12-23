/** The group flow for a web guest: join and pitch, the wait, Simply decide, It's on. Made-up people only. */
import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FlowView } from "../_components/plan/FlowCard";
import { ItsOn } from "../_components/plan/ItsOn";
import { inJoinAndPitch, isGoingOutPlace, joinAndPitchLine, organiserNext, pitchLimitLine, waitingLine } from "../_lib/flow";
import type { Pitch, Plan } from "../_lib/types";

const id = (n: number) => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, "0")}`;
const place = (n: number, name: string) => ({ pitchId: id(n), name, in: 0, maybe: 0, pass: 0, picks: 0 });
const NOW = new Date("2027-02-05T15:00:00Z");

type Opt = { mode?: "open" | "simple"; phase?: "join_pitch" | "vote" | "decided"; ready?: boolean; role?: "organiser" | "member"; members?: number; state?: "in" | "out"; status?: string;
  winner?: boolean; second?: boolean; kind?: string; also?: string[]; until?: string | null };
function plan(o: Opt = {}): Plan {
  const n = o.members ?? 3;
  const members = Array.from({ length: n }, (_, i) => ({ userId: id(100 + i), firstName: ["Amani", "Wanjiru", "Otieno"][i % 3], role: i === 0 ? "organiser" : "member", state: "in", joinApproved: true, answered: false }));
  const phase = o.phase ?? "vote";
  return {
    id: id(1), status: o.status ?? "voting", myRole: o.role ?? "member", myState: o.state ?? "in", members, title: "Dinner", occasion: "dinner",
    pitchAllowance: { limit: 3, used: 0, left: 3 },
    loop: {
      mode: o.mode ?? "open", pitchUntil: phase === "join_pitch" ? "2027-02-05T17:00:00Z" : null,
      result: {
        ready: o.ready ?? phase === "decided", because: phase === "join_pitch" ? "join_pitch" : o.ready ? "all_voted" : "waiting", phase,
        winner: o.winner === false ? null : place(2, "Test Kitchen One"), reason: o.winner === false ? null : "Most people said In.",
        runnerUp: o.second === false ? null : place(3, "Test Kitchen Two"), turnedDown: [],
        next: { kind: o.kind ?? (o.ready ? "organiser_confirm" : "wait_for_votes"), who: "organiser", pitchId: id(2), until: o.until === undefined ? "2027-02-05T18:00:00Z" : o.until, also: o.also ?? [] },
      },
    },
  } as unknown as Plan;
}
const pitch = (n: number): Pitch => ({ id: id(n), status: "active", mine: false, flags: [], target: { name: `Place ${n}`, category: "restaurant" } }) as unknown as Pitch;
const view = (p: Plan, pitches: Pitch[] = [pitch(2), pitch(3)]) =>
  renderToStaticMarkup(React.createElement(FlowView, { plan: p, pitches, busy: null, err: null, onAct: () => undefined, now: NOW }));
const text = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("join and pitch", () => {
  it("says when the vote opens and offers no vote; only the organiser can open it early", () => {
    const p = plan({ phase: "join_pitch" });
    expect(inJoinAndPitch(p, NOW.getTime())).toBe(true);
    expect(joinAndPitchLine(p, NOW)).toMatch(/Join and add places until .*The vote opens then\./);
    const member = view(p);
    expect(member).toContain('data-testid="join-pitch"');
    expect(member).not.toContain("open-vote-now");
    expect(view(plan({ phase: "join_pitch", role: "organiser" }))).toContain('data-testid="open-vote-now"');
  });
  it("the fourth pitch is refused in words, and everyday places are not offered", () => {
    expect(pitchLimitLine(3)).toBe("You have used your 3 pitches. Take one back to add another.");
    expect(pitchLimitLine(1)).toBe("You have used your 1 pitch. Take one back to add another.");
    expect(isGoingOutPlace({ category: "other" })).toBe(false);
    expect(isGoingOutPlace({ category: "restaurant" })).toBe(true);
  });
});

describe("the vote waits", () => {
  it("tells the organiser, and only them, when they won't be asked to confirm", () => {
    const near = (role: "organiser" | "member", lockAt: string) => {
      const p = plan({ role });
      Object.assign(p.loop!, { cutoff: "2027-02-05T18:00:00Z", lockAt });
      return text(view(p));
    };
    const line = "decided straight away then. You won't be asked to confirm.";
    expect(near("organiser", "2027-02-05T18:00:00Z")).toContain(line);
    expect(near("member", "2027-02-05T18:00:00Z")).not.toContain(line);
    expect(near("organiser", "2027-02-05T18:15:00Z")).not.toContain(line);
  });
  it("shows a waiting line, and no confirm, until everyone voted or time ended", () => {
    const p = plan({ role: "organiser", ready: false });
    expect(waitingLine(p, NOW)).toMatch(/^Waiting for the rest to vote\./);
    const out = view(p);
    expect(out).toContain('data-testid="waiting-line"');
    expect(out).not.toContain("flow-confirm");
  });
  it("the organiser confirms once it is ready; a member does not", () => {
    expect(view(plan({ role: "organiser", ready: true }))).toContain("Confirm Test Kitchen One");
    expect(view(plan({ ready: true }))).not.toContain("flow-confirm");
    expect(organiserNext(plan({ ready: true }))).toBe("confirm");
  });
});

describe("Simply decide", () => {
  const simple = (o: Opt = {}) => plan({ mode: "simple", ready: true, ...o });
  it("shows the pick, the reason and the second best", () => {
    const t = text(view(simple()));
    expect(t).toContain("Test Kitchen One");
    expect(t).toContain("Most people said In.");
    expect(t).toContain("Second best: Test Kitchen Two");
  });
  it("only the organiser goes with it; a member who is in can say not this one", () => {
    const m = view(simple());
    expect(m).not.toContain("suggestion-confirm");
    expect(m).toContain("suggestion-reject");
    expect(text(m)).toContain("Only the organiser decides.");
    expect(view(simple({ role: "organiser" }))).toContain("suggestion-confirm");
  });
  it("a member who is out cannot turn it down", () => {
    expect(view(simple({ state: "out" }))).not.toContain("suggestion-reject");
  });
  it("with no second best the organiser can open a vote or pick one", () => {
    const p = simple({ role: "organiser", winner: false, kind: "offer_new_options", also: ["open_vote", "just_pick"] });
    const out = view(p);
    expect(out).toContain('data-testid="no-second-best"');
    expect(out).toContain("new-options-vote");
    expect(out).toContain("new-options-pick");
    expect(view(simple({ winner: false, kind: "offer_new_options", also: ["open_vote"] }))).not.toContain("new-options-vote");
  });
});

describe.each([1, 3, 12])("a group of %i on the guest page", (n) => {
  it.each(["open", "simple"] as const)("%s mode goes from join and pitch to It's on with a reason and the runner-up", (mode) => {
    const org = (o: Opt) => plan({ mode, members: n, role: "organiser", ...o });
    expect(view(org({ phase: "join_pitch" }))).toContain("join-pitch");
    if (mode === "open") expect(view(org({ ready: false }))).toContain("waiting-line");
    else expect(view(org({ ready: false }))).not.toContain("suggestion-confirm");
    expect(view(org({ ready: true }))).toContain(mode === "simple" ? "suggestion-confirm" : "flow-confirm");
    const decided = org({ phase: "decided", status: "locked" });
    const data = { plan: decided, pitches: [pitch(2), pitch(3)].map((p, i) => ({ ...p, id: id(2 + i) })), votes: {}, totals: null, needs: null, availability: null, resultFailed: false,
      result: { status: "decided", winningPitchId: id(2), runnerUpIds: [], reasons: [], needsOrganiserConfirm: false, organiserConfirmed: true, tieMessage: null } };
    const out = text(renderToStaticMarkup(React.createElement(ItsOn, { data: data as never, planId: id(1) })));
    expect(out).toContain("It's on");
    expect(out).toContain("Most people said In.");
    expect(out).toContain("Second best: Test Kitchen Two");
  });
});
