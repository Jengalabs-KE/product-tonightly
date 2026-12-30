// One rule for "is the night on, over, or the morning after": each page at each moment. A night is on until 6am.
// The server says "happened" from the first "We're here", so that word alone never means over. Made-up data.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildCard, phaseOf } from "../../../../app/(consumer)/night/_night/card";
import { NightView } from "../../../../app/(consumer)/night/_night/NightView";
import { GuestApp } from "../../../../app/(guest)/_components/guest/GuestApp";
import { IDecideView } from "../../../../app/(guest)/_components/guest/IDecideGuest";
import type { GuestCard } from "../../../../app/(guest)/_lib/guest/contract";
import { cardLine } from "../../activity/linkState";
import { nightStage } from "../../lib/night";
import { PlanHome } from "../PlanHome";
import { PlansList } from "../PlansList";
import { isLive, statusText, type Plan } from "../words";
import { askedData, tags, text } from "./views";
import { makeData, makePitches, makePlace, makePlan, makeResult, makeSummaries, ME, NOW, OTIENO, PLAN, WANJIRU, world } from "./world";

afterEach(() => { vi.setSystemTime(new Date(NOW)); world.me = ME; });

// Saturday 5 December 2026, 7pm to 10pm in Nairobi.
const MOMENTS = [
  ["before", "2026-12-04T15:00:00+03:00", "locked", "before"],
  ["the day, before the start", "2026-12-05T15:00:00+03:00", "locked", "day"],
  ["one person there, before the start", "2026-12-05T18:30:00+03:00", "happened", "on"],
  ["started", "2026-12-05T19:30:00+03:00", "locked", "on"],
  ["started, with a table", "2026-12-05T19:30:00+03:00", "booked", "on"],
  ["one person there", "2026-12-05T19:30:00+03:00", "happened", "on"],
  ["planned end passed", "2026-12-05T22:00:00+03:00", "locked", "late"],
  ["1am", "2026-12-06T01:00:00+03:00", "locked", "late"],
  ["1am, one person was there", "2026-12-06T01:00:00+03:00", "happened", "late"],
  ["5:59", "2026-12-06T05:59:00+03:00", "locked", "late"],
  ["5:59, one person was there", "2026-12-06T05:59:00+03:00", "happened", "late"],
  ["6:00", "2026-12-06T06:00:00+03:00", "locked", "over"],
  ["6:00, one person was there", "2026-12-06T06:00:00+03:00", "happened", "over"],
  ["6:00, with a table", "2026-12-06T06:00:00+03:00", "booked", "over"],
  ["next day", "2026-12-06T15:00:00+03:00", "locked", "over"],
  ["next day, one person was there", "2026-12-06T15:00:00+03:00", "happened", "over"],
] as const;
type Stage = (typeof MOMENTS)[number][3];
const isOn = (s: Stage) => s === "on" || s === "late";

const planOver = (status: Plan["status"]): Partial<Plan> => ({ status, deadline: null, agreedWindow: makePlan().proposedWindow });
const planPage = (as: string, over: Partial<Plan>) => {
  world.me = as;
  const data = makeData({ as, planOver: over, result: makeResult() });
  return renderToStaticMarkup(<PlanHome planId={PLAN} initial={{ data, decided: { place: makePlace() } }} />);
};
const filledPlan = (html: string) => [...html.matchAll(/<(a|button)\b[^>]*class="([^"]*)"[^>]*>(.*?)<\/\1>/g)]
  .filter((m) => { const c = m[2]!.split(/\s+/); return c.includes("btn") && !c.includes("tinted") && !c.includes("plain"); }).map((m) => text(m[3]!).replace("(opens in a new tab)", "").trim());
const nightPage = (as: string, over: Partial<Plan>, at: number) => {
  const card = buildCard({ plan: makePlan(over, as), winner: makePitches()[0]!, place: makePlace(), myId: as });
  return renderToStaticMarkup(<NightView card={card} now={at} phase={phaseOf(card, at)} travelMin={null} onTravel={() => undefined} marks={null} marksError={null}
    onRetryMarks={() => undefined} onHere={() => undefined} hereBusy={false} onHomeSafe={() => undefined} homeSafeBusy={false} tapError={null} onAskCrew={() => undefined} savedNote={null} />);
};
const guestCard = (status: GuestCard["status"], over: Partial<GuestCard> = {}): GuestCard => ({
  planId: PLAN, status, mode: "simple", shape: "pick_place", title: "Dinner", area: "Westlands", date: "2026-12-05", window: makePlan().proposedWindow, cutoff: null, organiser: "Amani", inCount: 3,
  options: [], winner: { pitchId: "a", name: "Saffron Yard", meta: null, photoUrl: null, why: null }, you: { firstName: "Baraka", state: "in" }, names: ["Amani", "Baraka"], plusGuests: 0, ...over,
});

describe.each(MOMENTS)("%s", (_name, iso, status, stage) => {
  const at = Date.parse(iso);

  it("the rule", () => expect(nightStage(makePlan(planOver(status)), at)).toBe(stage));

  it.each([["the organiser", ME], ["a friend", WANJIRU], ["a friend who said maybe", OTIENO]])("the plan page, %s", (_who, as) => {
    vi.setSystemTime(at);
    const html = planPage(as, planOver(status));
    const t = text(html);
    const over = stage === "over";
    const kicker = /class="plw-itson-kicker[^"]*">([^<]*)</.exec(html)![1];
    expect(kicker).toBe(over ? "It was on" : "It&#x27;s on");
    expect(t.split("Saturday dinner")[0]).toMatch(over ? /Done\s*$/ : status === "booked" ? /Booked\s*$/ : /It's on\s*$/);
    expect(t.includes("2 coming")).toBe(!over);
    // No step is the current one: nothing is being asked for.
    expect(tags(html, "li").filter((x) => x.includes('aria-current="step"'))).toEqual([]);
    if (stage === "late" && status === "locked") expect(t).not.toContain("Not yet: Booked");
    // While it is on there is one filled button for everybody, and "Square up" only from 6am.
    const before = stage === "day" ? "Open the night" : "Directions";
    expect(filledPlan(html)).toEqual([isOn(stage) ? "Open the night" : over ? "Square up" : as === ME ? "Book the table" : before]);
  });

  it.each([["the organiser", ME], ["a friend", WANJIRU]])("the night page, %s", (_who, as) => {
    vi.setSystemTime(at);
    const t = text(nightPage(as, planOver(status), at));
    expect(t.includes("That's a wrap.")).toBe(stage === "over");
    expect(t.includes("Who was in")).toBe(stage === "over");
    expect(t.includes("Going home")).toBe(isOn(stage));
    expect(t.includes("I'm home safe")).toBe(isOn(stage) || stage === "over");
  });

  it("the list of plans", () => {
    vi.setSystemTime(at);
    const html = renderToStaticMarkup(<PlansList initial={{ plans: [{ ...makeSummaries()[0]!, status, deadline: null }] }} />);
    const t = text(html);
    expect(t.includes("Past plans")).toBe(stage === "over");
    expect(/plw-row-title">Saturday dinner<\/span><span[^>]*><span[^>]*>([^<]*)</.exec(html)![1]).toBe(stage === "over" ? "Done" : status === "booked" ? "Booked" : "It&#x27;s on");
    expect(html).toContain(isOn(stage) || stage === "day" ? `href="/night/${PLAN}"` : `href="/plans/${PLAN}"`);
  });

  it("the guest's page, and its line in Activity", () => {
    vi.setSystemTime(at);
    const t = text(renderToStaticMarkup(<GuestApp code="ABC" initial={guestCard(status)} />));
    expect(t.includes("That was the night.")).toBe(stage === "over");
    expect(t.includes("It's on.")).toBe(stage !== "over");
    expect(t.includes("has happened")).toBe(false);
    const asked = text(renderToStaticMarkup(<GuestApp code="ABC" initial={guestCard(status, { you: null, names: null })} />));
    expect(asked.includes("Are you coming?")).toBe(status !== "happened" && stage !== "late" && stage !== "over");
    expect(t).toContain(stage !== "over" ? "Who's coming" : status === "happened" ? "Who came" : "Who was in");
    expect(cardLine(guestCard(status), at)).toBe(stage === "over" ? "Done · Saffron Yard" : "It's on · Saffron Yard");
  });
});

describe("an \"I decide\" plan: the server's own phase is \"over\" from the planned end or the first \"We're here\"", () => {
  const facts = askedData().plan.loop!.iDecide!;
  it.each([["one person there", "2026-12-05T19:30:00+03:00", "happened", true], ["1am", "2026-12-06T01:00:00+03:00", "locked", true], ["6:00", "2026-12-06T06:00:00+03:00", "locked", false]] as const)("%s", (_n, iso, status, on) => {
    vi.setSystemTime(new Date(iso));
    const page = (as: string) => {
      world.me = as;
      return renderToStaticMarkup(<PlanHome planId={PLAN} initial={{ data: askedData({ phase: "over", ...(as === ME ? {} : { people: null, suggestions: null }) }, planOver(status), as) }} />);
    };
    for (const as of [ME, WANJIRU]) {
      const html = page(as);
      expect(text(html).includes("This one is over")).toBe(!on);
      expect(text(html).includes("this one is over")).toBe(!on);
      expect(filledPlan(html)).toEqual(on ? ["Open the night"] : []);
      expect(text(html)).toContain("No more answers can come in.");
    }
    const guest = text(renderToStaticMarkup(<IDecideView code="ABC" card={{ ...guestCard(status === "happened" ? "locked" : status), iDecide: { ...facts, phase: "over", askAgain: false, full: false, mySuggestion: null } as never }} busy={false} error={null} notice={null} name=""
      form={{ open: "no", day: "", time: "", query: "", spots: null, text: "" }} onCard={() => undefined} onAnswer={() => undefined} onForm={() => undefined} onFind={() => undefined} onSuggest={() => undefined} onWords={() => undefined} onDeleteWords={() => undefined} onName={() => undefined} onSaveName={() => undefined} />));
    expect(/this one is over/i.test(guest)).toBe(!on);
  });
});

// Copied by the phone (.handover/pxU1-fix2.md). A plan that ends from 6am on and before 6pm is a daytime plan: on until its
// planned end, then past in words, with every way home until 6am.
const LUNCH = { start: "2026-12-05T12:30:00+03:00", end: "2026-12-05T14:00:00+03:00" };
const ALL_NIGHT = { start: "2026-12-05T23:00:00+03:00", end: "2026-12-06T07:00:00+03:00" };
const DAY_MOMENTS = [
  ["lunch, its day", LUNCH, "2026-12-05T11:00:00+03:00", "locked", "day"],
  ["lunch, started", LUNCH, "2026-12-05T13:00:00+03:00", "locked", "on"],
  ["lunch, one person there", LUNCH, "2026-12-05T13:59:00+03:00", "happened", "on"],
  ["lunch, planned end", LUNCH, "2026-12-05T14:00:00+03:00", "locked", "ended"],
  ["lunch, 3pm, one person was there", LUNCH, "2026-12-05T15:00:00+03:00", "happened", "ended"],
  ["lunch, 7pm, with a table", LUNCH, "2026-12-05T19:00:00+03:00", "booked", "ended"],
  ["lunch, 1am", LUNCH, "2026-12-06T01:00:00+03:00", "locked", "ended"],
  ["lunch, 5:59", LUNCH, "2026-12-06T05:59:00+03:00", "happened", "ended"],
  ["lunch, 6:00", LUNCH, "2026-12-06T06:00:00+03:00", "locked", "over"],
  ["until 7am, 6:30", ALL_NIGHT, "2026-12-06T06:30:00+03:00", "locked", "on"],
  ["until 7am, planned end", ALL_NIGHT, "2026-12-06T07:00:00+03:00", "locked", "ended"],
  ["until 7am, 8pm, one person was there", ALL_NIGHT, "2026-12-06T20:00:00+03:00", "happened", "ended"],
  ["until 7am, 6:00 a day later", ALL_NIGHT, "2026-12-07T06:00:00+03:00", "happened", "over"],
] as const;
/** What no page may say once a daytime plan has reached its planned end. */
const NOT_PAST = /tonight|\bon now\b|is on\b|It's on|Who's coming|\d coming|\d going/i;

describe.each(DAY_MOMENTS)("a plan that ends in the day: %s", (_name, w, iso, status, stage) => {
  const at = Date.parse(iso);
  const over = { ...planOver(status), planDate: w.start.slice(0, 10), agreedWindow: w, proposedWindow: w };
  const [on, ended, past] = [stage === "on", stage === "ended", stage === "ended" || stage === "over"];
  const page = (html: string) => { if (past) { expect(text(html)).not.toMatch(NOT_PAST); expect(decodeURIComponent(html)).not.toMatch(/tonight/i); } return text(html); };

  it("the rule", () => expect(nightStage(makePlan(over), at)).toBe(stage));

  it.each([["the organiser", ME], ["a friend", WANJIRU]])("the plan page and the night page, %s", (_who, as) => {
    vi.setSystemTime(at);
    const html = planPage(as, over);
    const t = page(html);
    expect(t.includes("It was on")).toBe(past);
    expect(/Done\s*$/.test(t.split("Saturday dinner")[0]!)).toBe(past);
    if (on || ended) expect(filledPlan(html)).toEqual(["Open the night"]);
    if (stage === "over") expect(filledPlan(html)).toEqual(["Square up"]);

    const night = nightPage(as, over, at);
    const n = page(night);
    expect(n.includes("The planned end has passed. Get home safe.")).toBe(ended);
    expect(n.includes("Who was in")).toBe(past);
    // Until 6am the ways home are there, as for every plan.
    if (on || ended) for (const way of ["I'm home safe", "Call the venue", "Share my trip"]) expect(n, way).toContain(way);
    if (ended) expect([...night.matchAll(/<(?:a|button)\b[^>]*class="([^"]*)"[^>]*>(.*?)<\/(?:a|button)>/g)].filter((m) => /\btn-btn\b/.test(m[1]!) && !/tn-btn-secondary/.test(m[1]!)).map((m) => text(m[2]!).trim())).toEqual(["I'm home safe"]);
  });

  it("the guest's page, and its line in Activity", () => {
    vi.setSystemTime(at);
    const card = guestCard(status, { date: over.planDate, window: w });
    const t = page(renderToStaticMarkup(<GuestApp code="ABC" initial={card} />));
    expect(t.includes("It was on.")).toBe(past);
    expect(t.includes("The planned end has passed.")).toBe(ended);
    expect(t).not.toContain("That was the night");
    if (past) expect(t).toContain("Answers are closed.");
    expect(cardLine(card, at)).toBe(past ? "Done · Saffron Yard" : "It's on · Saffron Yard");
  });

  it("an \"I decide\" plan: the organiser, a friend and a guest", () => {
    vi.setSystemTime(at);
    const phase = past || status === "happened" ? "over" as const : "on" as const;
    const facts = { ...askedData().plan.loop!.iDecide!, start: w.start, end: w.end, phase };
    for (const as of [ME, WANJIRU]) {
      world.me = as;
      const data = askedData({ start: w.start, end: w.end, phase, ...(as === ME ? {} : { people: null, suggestions: null }) }, over, as);
      const html = renderToStaticMarkup(<PlanHome planId={PLAN} initial={{ data, ask: { place: makePlace() } }} />);
      const t = page(html);
      expect(t.includes("The planned end has passed. No more answers can come in.")).toBe(ended);
      expect(t.includes("It's on now. No more")).toBe(on && phase === "over");
      if (on || ended) expect(filledPlan(html)).toContain("Open the night");
      if (ended && as === ME) expect(t).toContain("Call the venue");
    }
    const guest = page(renderToStaticMarkup(<IDecideView code="ABC" card={{ ...guestCard(status, { window: w }), iDecide: { ...facts, askAgain: false, full: false, mySuggestion: null } as never }} busy={false} error={null} notice={null} name=""
      form={{ open: "no", day: "", time: "", query: "", spots: null, text: "" }} onCard={() => undefined} onAnswer={() => undefined} onForm={() => undefined} onFind={() => undefined} onSuggest={() => undefined} onWords={() => undefined} onDeleteWords={() => undefined} onName={() => undefined} onSaveName={() => undefined} />));
    if (ended) expect(guest).toContain("The planned end has passed. Answers are closed.");
  });
});

describe("an evening plan whose planned end has passed is on, and nobody says \"now\"", () => {
  it("the guest's page and an \"I decide\" plan", () => {
    vi.setSystemTime(Date.parse("2026-12-05T23:00:00+03:00"));
    const guest = text(renderToStaticMarkup(<GuestApp code="ABC" initial={guestCard("locked")} />));
    expect(guest).toContain("It's on. The planned end has passed.");
    const html = renderToStaticMarkup(<PlanHome planId={PLAN} initial={{ data: askedData({ phase: "over" }, planOver("locked"), ME) }} />);
    expect(text(html)).toContain("The planned end has passed. No more answers can come in.");
  });
});

describe("the rule at its edges", () => {
  const stageAt = (p: Parameters<typeof nightStage>[0], iso: string) => nightStage(p, Date.parse(iso));
  it("nothing decided, or off: no night", () => {
    for (const status of ["draft", "gathering", "voting", "cancelled", "expired"]) expect(stageAt({ status, planDate: "2026-12-05" }, "2026-12-05T20:00:00+03:00")).toBeNull();
  });
  it("a night that ends after midnight is over at 6am that same morning; one that ends after 6am, the next", () => {
    const w = (end: string) => ({ status: "locked", agreedWindow: { start: "2026-12-05T23:00:00+03:00", end } });
    expect(stageAt(w("2026-12-06T02:00:00+03:00"), "2026-12-06T05:59:59+03:00")).toBe("late");
    expect(stageAt(w("2026-12-06T02:00:00+03:00"), "2026-12-06T06:00:00+03:00")).toBe("over");
    expect(stageAt(w("2026-12-06T07:00:00+03:00"), "2026-12-06T06:30:00+03:00")).toBe("on");
  });
  it("in the day is from 6am on and before 6pm, by the clock in the city", () => {
    const at = (end: string) => stageAt({ status: "locked", agreedWindow: { start: "2026-12-05T01:00:00+03:00", end } }, end);
    expect(["05:59", "06:00", "17:59", "18:00"].map((t) => at(`2026-12-05T${t}:00+03:00`))).toEqual(["late", "ended", "ended", "late"]);
  });
  it("an end that is only a guess never makes a plan past before 6am, and the night page reads it the same", () => {
    const p = { status: "locked", startsAt: "2026-12-05T10:00:00+03:00" };
    expect(["2026-12-05T13:00:00+03:00", "2026-12-06T05:59:00+03:00", "2026-12-06T06:00:00+03:00"].map((x) => stageAt(p, x))).toEqual(["late", "late", "over"]);
    const start = Date.parse(p.startsAt);
    expect(phaseOf({ status: "locked", tz: "Africa/Nairobi", startMs: start, endMs: start + 3 * 3600_000, endKnown: false }, start + 4 * 3600_000)).toBe("after");
  });
  it("an event starts when the event says", () => {
    const p = { status: "locked", planDate: "2026-12-05", agreedWindow: makePlan().proposedWindow, startsAt: "2026-12-05T21:00:00+03:00" };
    expect(stageAt(p, "2026-12-05T20:00:00+03:00")).toBe("day");
    expect(stageAt(p, "2026-12-05T21:00:00+03:00")).toBe("on");
  });
  it("with only a date (the list): its day, then until 6am", () => {
    const p = { status: "locked" as const, planDate: "2026-12-05" };
    expect(["2026-12-04T23:59:00+03:00", "2026-12-05T00:00:00+03:00", "2026-12-06T00:00:00+03:00", "2026-12-06T05:59:00+03:00", "2026-12-06T06:00:00+03:00"].map((x) => stageAt(p, x))).toEqual(["before", "day", "late", "late", "over"]);
    expect(isLive(p, Date.parse("2026-12-06T05:59:00+03:00"))).toBe(true);
    expect(statusText({ ...p, status: "booking" }, Date.parse("2026-12-06T05:59:00+03:00"))).toBe("Booking");
  });
  it("a guest's card with no day at all: words that are true during the night and after it", () => {
    const t = text(renderToStaticMarkup(<GuestApp code="ABC" initial={guestCard("happened", { date: null, window: null })} />));
    expect(t).toContain("The night has started.");
    expect(t).not.toMatch(/That was the night|has happened|It's on\.|Who came|Who's coming/);
  });
});
