/**
 * When is a night on? One table of moments for the rule and for the night page's own words (`phaseOf`). The website
 * holds its rule to the same moments (`apps/web/src/consumer/plan/_tests/night-moments.test.tsx`); where its file is in
 * the repository, it is held to this table too.
 */
import { describe, expect, it } from "vitest";
import { phaseOf, type NightCard } from "../logic/card";
import { isPast, nightIsOn, nightStage, stillOut, type NightOf, type NightStage } from "../logic/stage";

/** Sat 5 Dec 2026, Nairobi. */
const at = (day: number, clock: string) => Date.parse(`2026-12-0${day}T${clock.length === 5 ? `${clock}:00` : clock}+03:00`);
const span = (from: [number, string], to: [number, string]) => ({ start: new Date(at(...from)).toISOString(), end: new Date(at(...to)).toISOString() });
const EVENING = span([5, "19:00"], [5, "22:00"]);
type Row = [name: string, day: number, clock: string, status: string, stage: NightStage | null, over?: Partial<NightOf>];
const TABLE: Row[] = [
  ["the day before", 4, "15:00", "locked", "before"],
  ["its day", 5, "15:00", "locked", "day"],
  ["half an hour before", 5, "18:30", "booked", "day"],
  ["somebody is there early", 5, "18:30", "happened", "on"],
  ["half an hour in", 5, "19:30", "locked", "on"],
  ["half an hour in, booked", 5, "19:30", "booked", "on"],
  ["half an hour in, people there", 5, "19:30", "happened", "on"],
  ["the planned end", 5, "22:00", "locked", "late"],
  ["1am", 6, "01:00", "locked", "late"],
  ["1am, people there", 6, "01:00", "happened", "late"],
  ["a minute to 6", 6, "05:59", "happened", "late"],
  ["6am", 6, "06:00", "locked", "over"],
  ["6am, people were there", 6, "06:00", "happened", "over"],
  ["6am, booked", 6, "06:00", "booked", "over"],
  ["the afternoon after", 6, "15:00", "happened", "over"],
  ["still voting", 5, "19:30", "voting", null],
  ["called off", 5, "19:30", "cancelled", null],
  ["ended with no decision", 5, "19:30", "expired", null],
  ["ends at 2am: a second to 6", 6, "05:59:59", "locked", "late", { agreedWindow: span([5, "23:00"], [6, "02:00"]) }],
  ["ends at 2am: 6am", 6, "06:00", "locked", "over", { agreedWindow: span([5, "23:00"], [6, "02:00"]) }],
  ["ends at 7am: 6:30", 6, "06:30", "locked", "on", { agreedWindow: span([5, "23:00"], [6, "07:00"]) }],
  ["an event at 9pm: 8pm", 5, "20:00", "locked", "day", { startsAt: new Date(at(5, "21:00")).toISOString() }],
  ["an event at 9pm: 9pm", 5, "21:00", "locked", "on", { startsAt: new Date(at(5, "21:00")).toISOString() }],
  ["only a date: the night before", 4, "23:59", "locked", "before", { agreedWindow: null }],
  ["only a date: its day", 5, "00:00", "locked", "day", { agreedWindow: null }],
  ["only a date: people there", 5, "20:00", "happened", "on", { agreedWindow: null }],
  ["only a date: midnight", 6, "00:00", "locked", "late", { agreedWindow: null }],
  ["only a date: a minute to 6", 6, "05:59", "locked", "late", { agreedWindow: null }],
  ["only a date: 6am", 6, "06:00", "locked", "over", { agreedWindow: null }],
  ["lunch, its day", 5, "11:00", "locked", "day", { agreedWindow: span([5, "12:30"], [5, "14:00"]) }],
  ["lunch, started", 5, "13:00", "locked", "on", { agreedWindow: span([5, "12:30"], [5, "14:00"]) }],
  ["lunch, one person there", 5, "13:59", "happened", "on", { agreedWindow: span([5, "12:30"], [5, "14:00"]) }],
  ["lunch, planned end", 5, "14:00", "locked", "ended", { agreedWindow: span([5, "12:30"], [5, "14:00"]) }],
  ["lunch, 3pm, one person was there", 5, "15:00", "happened", "ended", { agreedWindow: span([5, "12:30"], [5, "14:00"]) }],
  ["lunch, 7pm, with a table", 5, "19:00", "booked", "ended", { agreedWindow: span([5, "12:30"], [5, "14:00"]) }],
  ["lunch, 1am", 6, "01:00", "locked", "ended", { agreedWindow: span([5, "12:30"], [5, "14:00"]) }],
  ["lunch, 5:59", 6, "05:59", "happened", "ended", { agreedWindow: span([5, "12:30"], [5, "14:00"]) }],
  ["lunch, 6:00", 6, "06:00", "locked", "over", { agreedWindow: span([5, "12:30"], [5, "14:00"]) }],
  ["until 7am, planned end", 6, "07:00", "locked", "ended", { agreedWindow: span([5, "23:00"], [6, "07:00"]) }],
  ["until 7am, 8pm, one person was there", 6, "20:00", "happened", "ended", { agreedWindow: span([5, "23:00"], [6, "07:00"]) }],
  ["until 7am, 6:00 a day later", 7, "06:00", "happened", "over", { agreedWindow: span([5, "23:00"], [6, "07:00"]) }],
  ["ends at 5:59am", 5, "05:59", "locked", "late", { agreedWindow: span([5, "01:00"], [5, "05:59"]) }],
  ["ends at 6am", 5, "06:00", "locked", "ended", { agreedWindow: span([5, "01:00"], [5, "06:00"]) }],
  ["ends at 5:59pm", 5, "17:59", "locked", "ended", { agreedWindow: span([5, "12:30"], [5, "17:59"]) }],
  ["ends at 6pm", 5, "18:00", "locked", "late", { agreedWindow: span([5, "12:30"], [5, "18:00"]) }],
  ["an end that is only a guess, 1pm", 5, "13:00", "locked", "late", { agreedWindow: null, startsAt: new Date(at(5, "10:00")).toISOString() }],
  ["an end that is only a guess, 6am", 6, "06:00", "locked", "over", { agreedWindow: null, startsAt: new Date(at(5, "10:00")).toISOString() }],
];
const planOf = (status: string, over: Partial<NightOf> = {}): NightOf => ({ status, planDate: "2026-12-05", agreedWindow: EVENING, proposedWindow: null, startsAt: null, ...over });
const min = (iso: string) => Math.round((Date.parse(iso) - at(5, "00:00")) / 60_000);
function cardOf(p: NightOf): NightCard {
  const start = p.startsAt ?? p.agreedWindow?.start;
  const end = p.agreedWindow && start && Date.parse(p.agreedWindow.end) > Date.parse(start) ? min(p.agreedWindow.end) : null;
  return { status: p.status, planDate: p.planDate, tz: "Africa/Nairobi", startMin: start ? min(start) : null, endMin: end, endKnown: end !== null } as NightCard;
}
const SAYS: Record<NightStage, string[]> = { before: ["ahead"], day: ["today", "soon"], on: ["on"], late: ["after"], ended: ["ended"], over: ["morning", "past"] };

describe("the night is on from its start until 6am", () => {
  it.each(TABLE)("%s", (_name, day, clock, status, stage, over) => {
    const p = planOf(status, over);
    const now = at(day, clock);
    expect(nightStage(p, now)).toBe(stage);
    expect(nightIsOn(nightStage(p, now))).toBe(stage === "on" || stage === "late");
    expect(stillOut(nightStage(p, now))).toBe(stage === "on" || stage === "late" || stage === "ended");
    expect(isPast(nightStage(p, now))).toBe(stage === "ended" || stage === "over");
    const phase = phaseOf(cardOf(p), now);
    if (stage === null) expect(["not_decided", "called_off"]).toContain(phase);
    else expect(SAYS[stage]).toContain(phase);
  });
  it("a table booked for later than the plan's start: on from the plan's start", () => {
    const card = { ...cardOf(planOf("booked")), startMin: 20 * 60, openMin: 19 * 60 };
    expect(phaseOf(card, at(5, "18:59"))).toBe("soon");
    expect(phaseOf(card, at(5, "19:00"))).toBe("on");
  });
});

type WebRule = { nightStage: (p: never, now: number) => NightStage | null };
/** The test runner's own way to read a file that may not be there. */
const web = Object.values((import.meta as unknown as { glob: (path: string, o: { eager: true }) => Record<string, WebRule> }).glob("../../../../../web/src/consumer/lib/night.ts", { eager: true }))[0];
describe.skipIf(!web)("the website's rule, by the same table", () => {
  it.each(TABLE)("%s", (_name, day, clock, status, stage, over) => {
    const p = planOf(status, over);
    const { startsAt, ...plan } = p;
    // The website reads the winning event from the plan's result.
    expect(web!.nightStage((startsAt ? { ...plan, startsAt } : plan) as never, at(day, clock))).toBe(stage);
  });
});
