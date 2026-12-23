// The plan page says only what the plan holds (screen claims U2, U17). Made-up people only.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlanTheme } from "../kit";
import { PlanHome } from "../PlanHome";
import { text } from "./views";
import { makeData, makePlace, makeResult, member, ME, OTIENO, PLAN, WANJIRU } from "./world";

type Data = ReturnType<typeof makeData>;
const draw = (data: Data, decided = false) =>
  text(renderToStaticMarkup(<PlanTheme><PlanHome planId={PLAN} initial={{ data, ...(decided ? { decided: { place: makePlace() } } : {}) }} /></PlanTheme>));
const withStatus = (data: Data, eventStatus: string): Data => ({ ...data, pitches: data.pitches.map((p, i) => (i === 0 && p.target ? { ...p, target: { ...p.target, eventStatus } } : p)) });

describe("who is coming (U17)", () => {
  const members = [member(ME), member(WANJIRU, { state: "maybe" }), member(OTIENO, { state: "invited" })];
  it("counts only In; maybe and invited are said apart", () => {
    expect(draw(makeData({ planOver: { members } }))).toContain("1 coming · 1 maybe · 1 invited");
  });
  it("asks for a table for the people who are in", () => {
    const out = draw(makeData({ planOver: { status: "locked", members }, result: makeResult() }), true);
    expect(out).toContain("a table for 1,");
    expect(out).not.toMatch(/a table for [23]/);
  });
});

describe("guests who are in (pf20-fix2)", () => {
  it("the table and the count take in guests; those without a name the person may see are a number only", () => {
    const out = draw(makeData({ planOver: { status: "locked", members: [member(ME), member(WANJIRU)], coming: { count: 5, maybe: 0, setByHand: false, names: [{ firstName: "Amani", guest: false }, { firstName: "Wanjiru", guest: false }] } }, result: makeResult() }), true);
    expect(out).toContain("5 coming");
    expect(out).toContain("a table for 5,");
    expect(out).toContain("and 3 more");
  });
});

describe("\"It's on\" does not stand over an event that is off (pf20-fix2)", () => {
  const locked = () => makeData({ planOver: { status: "locked" }, result: makeResult() });
  it.each([["cancelled", "This event was cancelled"], ["postponed", "This event was postponed"]])("%s", (status, headline) => {
    const out = draw(withStatus(locked(), status), true);
    expect(out).toContain(headline);
    expect(out).not.toContain("It's on");
  });
});

describe("the winning event's status (U2)", () => {
  const locked = () => makeData({ planOver: { status: "locked" }, result: makeResult() });
  it.each([["cancelled", "Cancelled"], ["postponed", "Postponed"], ["sold_out", "Sold out"]])("%s is said on the decided page", (status, word) => {
    expect(draw(withStatus(locked(), status), true)).toContain(`${word}. The event page says so now.`);
  });
  it("a scheduled event says nothing extra", () => {
    expect(draw(withStatus(locked(), "scheduled"), true)).not.toContain("The event page says so now.");
  });
});
