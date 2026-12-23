// plan/25 "I decide": what the organiser's screens say, and what the messages carry.
import { describe, expect, it } from "vitest";
import { routes } from "@tonightly/contracts";
import { sendNow, sendText } from "../SendToGroup";
import { statusText } from "../words";
import { draw, makeAsk, text } from "./views";
import { makePlan } from "./world";

const said = (name: string) => text(draw(name)).replace(/\s+/g, " ");
const asks = Object.fromEntries(["ask-from-place", "ask-event", "ask-search", "ask-asking", "ask-sheet", "ask-changed", "ask-on-sheet", "ask-on", "ask-off", "ask-off-sheet", "ask-over", "ask-over-on", "ask-gone", "ask-member", "ask-closed", "ask-closed-on", "ask-closed-member", "ask-confirm-cancel"].map((n) => [n, said(n)]));

describe("the organiser's page", () => {
  it("is drawn from what the API sends", () => {
    expect(() => routes.getPlan.response.parse({ plan: makePlan({ loop: { mode: "simple", shape: "pick_place", headCount: null, cutoff: null, lockAt: null, rsvpBy: null, lockReason: null, decidedPitchId: null, slots: [], iDecide: makeAsk() } }) })).not.toThrow();
  });
  it("shows the count, each answer and each suggestion, and It's on", () => {
    const t = asks["ask-asking"]!;
    for (const s of ["Who wants to go to Mlima Rooftop at 7pm?", "Sat 5 Dec · Westlands", "3 are in", "Neema", "No answer yet", "Sat 5 Dec, 8pm", "Pepper Court", "Use this", "It's on", "Call it off"]) expect(t).toContain(s);
  });
  it("keeps old answers apart after a change", () => {
    const t = asks["ask-changed"]!;
    expect(t).toContain("1 is in");
    expect(t).toContain("2 people said yes before the time changed, and haven't answered since.");
    expect(t).toContain("Yes, before the time changed");
  });
  it("a member sees no names, no suggestions and no decision to take", () => {
    const t = asks["ask-member"]!;
    for (const s of ["Baraka", "Neema", "Use this", "Change the time", "Send the link"]) expect(t).not.toContain(s);
    expect(t).toContain("3 are in");
    expect(t).toContain("Amani decides");
  });
  it("warns beside It's on when the place is closed then, and leaves the button working", () => {
    const warning = "Mlima Rooftop is closed at that time, by the hours we have. Check with the place before you say it's on, or change the time.";
    expect(asks["ask-closed"]).toContain(`${warning} It's on`);
    expect(draw("ask-closed")).not.toMatch(/<button[^>]*disabled[^>]*>(?:(?!<\/button>).)*It(&#x27;|')s on/);
    expect(asks["ask-closed-on"]).toContain("Mlima Rooftop is closed for part of that time, by the hours we have. Check with the place before you go, or change the time.");
    expect(asks["ask-closed-member"]).toContain("Mlima Rooftop is closed at that time, by the hours we have. The organiser decides.");
    expect(asks["ask-closed-member"]).not.toContain("Check with the place");
    for (const n of ["ask-asking", "ask-on", "ask-member"]) expect(asks[n]).not.toContain("is closed");
  });
  it("an event keeps its own time", () => {
    expect(asks["ask-event"]).toContain("The event sets the time.");
    expect(asks["ask-event"]).not.toContain("What time?");
  });
  it("offers no decision when it is off or over", () => {
    for (const n of ["ask-off", "ask-over"]) for (const s of ["Use this", "Change the time", "Your call", "I'm in"]) expect(asks[n]).not.toContain(s);
    expect(asks["ask-over"]).toContain("This one is over");
  });
  it("keeps the way to the bill after the plan's time, only for one that was on", () => {
    expect(draw("ask-over-on")).toMatch(/href="\/night\/[^"]+\/square-up"/);
    expect(asks["ask-over-on"]).toContain("Square up");
    for (const n of ["ask-over", "ask-off", "ask-asking"]) expect(asks[n]).not.toContain("Square up");
  });
  it("speaks of no vote, no pitch and no deadline, and never says Plansy posts anywhere", () => {
    for (const [n, t] of Object.entries(asks)) {
      expect(t, n).not.toMatch(/\bvot(e|es|ing)\b|pitch|deadline/i);
      expect(t, n).not.toMatch(/plansy (posts|sends|shares|tells)|we('ll| will) (post|send|tell|share)|(was|were|been) (told|sent|shared|posted)|automatically/i);
    }
  });
});

describe("the send sheet", () => {
  it("opens by itself with the message written, and says who sends it", () => {
    for (const [n, start] of [["ask-sheet", "Who wants to go to Mlima Rooftop"], ["ask-on-sheet", "It's on: Mlima Rooftop, Sat 5 Dec, 7pm. 3 are in."], ["ask-off-sheet", "It's off: Mlima Rooftop"]] as const) {
      expect(asks[n]).toContain(start);
      expect(asks[n]).toContain("Nothing is sent until you send it yourself.");
    }
    expect(draw("ask-on-sheet")).toMatch(/href="https:\/\/wa\.me\/\?text=It's%20on%3A|href="https:\/\/wa\.me\/\?text=It&#x27;s%20on%3A/);
    expect(asks["ask-off-sheet"]).toContain("Tell the venue too");
  });
  it("the first ask has the plan's link; every update has its own", () => {
    expect(sendText("abc123", makeAsk(), "ask")).toMatch(/\/p\/abc123$/);
    expect(sendText("abc123", makeAsk({ phase: "on" }), "on")).toMatch(/\/p\/abc123\/u\/4$/);
    expect(sendText("abc123", makeAsk({ changed: "time" }), "changed")).toMatch(/\/p\/abc123\/u\/4$/);
  });
  it("sent again later, it says how the plan stands then", () => {
    expect([makeAsk(), makeAsk({ changed: "place" }), makeAsk({ phase: "on", changed: "time" }), makeAsk({ phase: "off" })].map(sendNow)).toEqual(["ask", "changed", "on", "off"]);
  });
});

it("the list says Asking, not Voting", () => {
  expect(statusText({ status: "voting", iDecide: true })).toBe("Asking");
  expect(statusText({ status: "locked", iDecide: true })).toBe("It's on");
  expect(statusText({ status: "voting" })).toBe("Voting");
  expect(said("new-plan-ask-on")).toContain("Ask the group");
  expect(said("new-plan")).not.toContain("Ask the group");
});
