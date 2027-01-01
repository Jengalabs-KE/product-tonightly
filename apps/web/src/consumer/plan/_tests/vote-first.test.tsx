// dsPlansy1 F2, F14, F19, F20, F21, F23, F25: the plan page while people vote, its one filled button, its steps,
// its words and its colours. Made-up data.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { countWaits, mainButton } from "../mainButton";
import { planSteps } from "../PlanHeader";
import { shortDeadline } from "../deadline";
import { closesText, type Plan } from "../words";
import { draw, inner, noted, text } from "./views";
import { makeData, makePlan, makeTotals, ME, member, NJERI, NOW, OTIENO, PLAN, WANJIRU } from "./world";

const at = (html: string, words: string) => { const i = text(html).indexOf(words); expect(i, words).toBeGreaterThan(-1); return i; };
const inOrder = (html: string, words: string[]) => { const i = words.map((w) => at(html, w)); expect(i).toEqual([...i].sort((a, b) => a - b)); };

describe("while people vote, the vote is first", () => {
  it("the organiser: vote, decide, time, private needs, invite, chat, settings", () => {
    inOrder(inner(draw("plan-voting")), ["Which works for you?", "Ready to decide?", "You said the time works", "Your private needs", "Invite your crew", "Plan chat", "Plan settings", "Call the plan off"]);
  });
  it("a friend: the same, without what is the organiser's", () => {
    const html = inner(draw("plan-voting-member"));
    inOrder(html, ["Which works for you?", "You said the time works", "Your private needs", "Invite your crew", "Plan chat"]);
    for (const w of ["Ready to decide?", "Plan settings"]) expect(text(html)).not.toContain(w);
  });
  it("alone: inviting comes straight after the places, and there is nobody to remind", () => {
    const html = inner(draw("plan-alone"));
    inOrder(html, ["Which works for you?", "Share on WhatsApp", "Ready to decide?"]);
    expect(text(html)).not.toContain("Remind them to vote");
    expect(text(inner(draw("plan-voting")))).toContain("Remind them to vote");
  });
  it("the note, most people, the time and hidden votes are in Plan settings, closed until asked for", () => {
    const fold = /<details class="plw-card plw-fold"[^>]*><summary aria-labelledby="settings-h"[\s\S]*$/.exec(inner(draw("plan-voting")))![0];
    expect(fold.slice(0, 80)).not.toMatch(/ open/);
    for (const w of ["Most people", "When voting closes"]) expect(text(fold)).toContain(w);
  });
});

describe("the one filled button while people vote", () => {
  const seat = { limit: 2, taken: 2, waiting: 1, line: null, you: { position: 1, offerUntil: "2026-12-04T14:00:00.000Z" } } as unknown as Plan["seats"];
  const none = { pitches: [], votes: new Map(), totals: null };
  it.each([
    ["organiser, votes in", makeData(), "lock"],
    ["organiser, no votes yet", makeData({ votes: new Map(), totals: null }), "share"],
    ["organiser, only their own vote so far", makeData({ totals: { ...makeTotals(), voters: 1 } }), "share"],
    ["organiser has not voted, so is told no count", makeData({ votes: new Map(), totals: { ...makeTotals(), voters: 0, pitches: [] } }), "share"],
    ["a friend's vote is in and the organiser's is not (a server that says so)", makeData({ votes: new Map(), totals: { ...makeTotals(), voters: 1 }, planOver: noted(null) }), "lock"],
    ["votes in, but fewer than half: the server would refuse", makeData({ planOver: { members: [ME, WANJIRU, OTIENO, NJERI, PLAN].map((id) => member(id)) } }), "share"],
    ["the same in the group loop, which has no such rule", makeData({ planOver: { ...noted(null), members: [ME, WANJIRU, OTIENO, NJERI, PLAN].map((id) => member(id)) } }), "lock"],
    ["organiser alone", makeData({ planOver: { members: [member(ME)] } }), "share"],
    ["organiser alone, the time is up", makeData({ planOver: { members: [member(ME)], extended: true, deadline: "2026-01-01T00:00:00.000Z" } }), "lock"],
    ["organiser, no votes, the link is off", makeData({ votes: new Map(), totals: null, planOver: { linkCode: null } }), "lock"],
    ["organiser, no place yet", makeData(none), "pitch"],
    ["organiser, no place and none left to add", makeData({ ...none, planOver: { pitchAllowance: { limit: 3, used: 3, left: 0 } } }), "share"],
    ["a friend", makeData({ as: WANJIRU }), null],
    ["a friend, no place yet", makeData({ ...none, as: WANJIRU }), "pitch"],
    ["a friend with a seat kept", makeData({ as: OTIENO, planOver: { seats: seat } }), "seat"],
    ["a friend with a seat kept, once decided", makeData({ as: OTIENO, planOver: { seats: seat, status: "locked" } }), "seat"],
    ["decided", makeData({ planOver: { status: "locked" } }), null],
    ["called off", makeData({ planOver: { status: "cancelled", seats: seat } }), null],
  ] as const)("%s", (_, data, want) => expect(mainButton(data)).toBe(want));
});

describe("the page says why it can't tell if anybody has voted", () => {
  const why = "You see if anyone else has voted once you've voted yourself.";
  it("to an organiser who has not voted, and to nobody else", () => {
    expect(text(inner(draw("plan-organiser-unvoted")))).toContain(why);
    for (const name of ["plan-voting", "plan-alone", "plan-voting-member", "plan-time-up"]) expect(text(inner(draw(name))), name).not.toContain(why);
    expect(countWaits(makeData({ votes: new Map(), totals: null }))).toBe(why);
  });
});

describe("a step is ticked only when it is so", () => {
  const show = (over: Partial<Plan>, pitches = 2, bookable = true) => planSteps(makePlan({ agreedWindow: null, ...over }), pitches, bookable).map((s) => `${s.label}:${s.state}`).join(" ");
  it("Time waits for an agreed time; one step is the current one", () => {
    expect(show({ status: "voting" })).toBe("Time:next Suggest:done Vote:now Decided:next Booked:next");
    expect(show({ status: "voting", agreedWindow: makePlan().proposedWindow })).toMatch(/^Time:done Suggest:done Vote:now/);
    expect(show({ status: "gathering" }, 0)).toBe("Time:now Suggest:next Vote:next Decided:next Booked:next");
  });
  it("Booked is ticked when booked, left out when it cannot be known, and nothing is left of a plan that is off", () => {
    // Nothing is booked, so "Booked" is not where the plan stands. Only while a table is asked for is it the current step.
    expect(show({ status: "locked" })).toBe("Time:done Suggest:done Vote:done Decided:done Booked:next");
    expect(show({ status: "booking" })).toBe("Time:done Suggest:done Vote:done Decided:done Booked:now");
    expect(show({ status: "booked" })).toMatch(/Decided:done Booked:done$/);
    expect(show({ status: "booked" }, 2, false)).toMatch(/Booked:done$/);
    expect(show({ status: "locked" }, 2, false)).toMatch(/Decided:done$/);
    expect(show({ status: "happened" })).toMatch(/Decided:done$/);
    for (const status of ["cancelled", "expired"] as const) expect(show({ status })).toBe("");
  });
});

describe("small words", () => {
  it("the closed row of private needs says when something is saved, and only then", () => {
    expect(text(inner(draw("plan-organiser-unvoted")))).toContain("Your private needs Saved. Only you see these");
    expect(text(inner(draw("plan-voting")))).toContain("Your private needs Only you see these");
  });
  const now = Date.parse("2026-12-04T15:00:00+03:00");
  it("when voting closes reads as a sentence", () => {
    expect(closesText("2026-12-05T12:00:00+03:00", now)).toBe("Closes tomorrow at 12pm");
    expect(closesText("2026-12-04T21:30:00+03:00", now)).toBe("Closes today at 9:30pm");
    expect(closesText("2026-12-04T15:44:00+03:00", now)).toBe("Closes in 44 min");
    expect(closesText("2026-12-07T12:00:00+03:00", now)).toMatch(/^Closes Mon 7 Dec at 12pm$/);
    expect(closesText("2026-12-04T15:00:00+03:00", now)).toBe("Closed");
  });
  it("a tag in the list has room for one part", () => {
    expect(shortDeadline("2026-12-05T18:20:00+03:00", now)).toBe("Closes in 1d");
    expect(shortDeadline("2026-12-04T18:20:00+03:00", now)).toBe("Closes in 3h");
    expect(shortDeadline("2026-12-04T15:20:00+03:00", now)).toBe("Closes in 20m");
    expect(shortDeadline("2026-12-04T14:20:00+03:00", now)).toBeNull();
  });
  it("an error says what could not be loaded and what is safe", () => {
    vi.setSystemTime(new Date(NOW));
    expect(text(inner(draw("plans-failed")))).toContain("We couldn't load your plans Your votes and plans are safe. Try again");
    expect(text(inner(draw("plan-error")))).toContain("You're offline");
  });
});

describe("the votes' colours, and letters", () => {
  const css = readFileSync(resolve(import.meta.dirname, "../plan.css"), "utf8");
  const rule = (sel: string) => { const i = css.indexOf(`${sel} {`); expect(i, sel).toBeGreaterThan(-1); return css.slice(i, css.indexOf("}", i)); };
  it("In is green with white, Maybe purple, Pass grey", () => {
    for (const s of ['.p2 .tn-hud-in[aria-checked="true"]', '.p2 .plw-chip[data-vote="in"][aria-pressed="true"]']) {
      expect(rule(s)).toContain("background: var(--color-vote-in)");
      expect(rule(s)).toContain("color: var(--color-neutral-white)");
    }
    for (const s of ['.p2 .tn-hud-maybe[aria-checked="true"]', '.p2 .plw-chip[data-vote="maybe"][aria-pressed="true"]']) expect(rule(s)).toContain("background: var(--plw-maybe-soft)");
    for (const s of ['.p2 .tn-hud-opt[aria-checked="true"]', '.p2 .plw-chip[data-vote="pass"][aria-pressed="true"]']) expect(rule(s)).toContain("background: var(--fill-2)");
    expect(css.match(/--plw-maybe-soft:/g)).toHaveLength(4); // light and dark, chosen here or by the device
  });
  it("a chosen Maybe reads at 4.5 to 1 or better on every dark surface", () => {
    const kit = readFileSync(resolve(import.meta.dirname, "../../../../../../packages/tokens/src/tokens.css"), "utf8");
    const rgb = (name: string) => { const hex = new RegExp(`--color-${name}:\\s*#([0-9A-Fa-f]{6})`).exec(kit)![1]!; return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)); };
    const light = (c: number[]) => c.map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i]!, 0);
    const words = rgb("brand-jacaranda-300");
    const fills = [...css.matchAll(/--plw-maybe-soft: color-mix\(in srgb, var\(--color-brand-jacaranda-300\) (\d+)%, transparent\)/g)].map((m) => Number(m[1]) / 100);
    expect(fills).toHaveLength(2);
    for (const part of fills) for (const under of ["neutral-grey-950", "neutral-grey-900", "neutral-grey-800"]) {
      const fill = rgb(under).map((x, i) => words[i]! * part + x * (1 - part));
      expect((light(words) + 0.05) / (light(fill) + 0.05), under).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("no capitals and no space between letters, but in the spoken code", () => {
    expect(css).not.toMatch(/text-transform:\s*uppercase/);
    for (const m of css.matchAll(/([^{}]+)\{[^{}]*letter-spacing:\s*(-?[\d.]+)(?:em|px)?/g)) if (Number(m[2]) !== 0) expect(m[1]).toContain("keycode");
  });
});
