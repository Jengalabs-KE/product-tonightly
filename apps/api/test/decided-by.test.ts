/**
 * Every line of the engine that holds the name of a person who decided loses it for a reader across a block,
 * and no other line changes. The lines come from the engine itself, so a changed sentence turns this red.
 */
import { v2 } from "@tonightly/huddle-engine";
import { describe, expect, it } from "vitest";
import { withoutNames } from "../src/modules/plans/decided-by";

const T0 = Date.parse("2030-01-04T12:00:00Z");
const option = (placeId: string, name: string, fit = 1) => ({ placeId, name, fit, travelMinutes: 10, bookable: true }) as unknown as v2.Option;
const person = (id: string, name: string) => ({ id, kind: "member", name, in: true, reachable: true, joinedAt: T0 }) as v2.Person;
const hidden = (line: string, code: string, name: string) => withoutNames(line, code, [name], () => true);

describe.each(["Amina", "J. Amina", "Mary (Jo)"])("the engine's lines, decided by %s", (name) => {
  const people = [person("o", name), person("x", "Baraka")];
  const options = [option("a", "St. Test"), option("b", "Hand picked Cafe")];
  const votes = (rows: [string, string][]) => rows.map(([personId, placeId]) => ({ personId, placeId, kind: "pick", value: "in", at: T0 }) as unknown as v2.Vote);
  const simple = (rows: [string, string][]) => v2.decideSimple({ planId: "p", organiserId: "o", people, options, votes: votes(rows) }).why;

  it("Simple mode", () => {
    const tie = simple([["o", "a"], ["x", "b"]]);
    expect(tie.line).toContain(name);
    expect(hidden(tie.line, tie.code, name)).toBe("A tie, 1 each. The organiser's pick, St. Test, stands.");
    const none = simple([]);
    expect(none.line).toContain(name);
    expect(hidden(none.line, none.code, name)).toBe("Nobody has picked yet, so the first option, St. Test, stands. The organiser is asked to confirm.");
    const won = simple([["o", "b"], ["x", "b"]]);
    expect(hidden(won.line, won.code, name)).toBe(won.line);
  });

  it("the concierge's pick", () => {
    const why = v2.conciergePickWhy(options[0]!, name);
    expect(why.line).toContain(name);
    expect(hidden(why.line, why.code, name)).toBe("Plansy's pick, confirmed by the organiser.");
  });

  it.each([
    ["organiser_pick", `${name} picked this. The vote had St. Test ahead, 2 to 0.`, "The organiser picked this. The vote had St. Test ahead, 2 to 0."],
    ["organiser_pick", `${name} picked Hand picked Cafe.`, "The organiser picked Hand picked Cafe."],
    ["no_votes", `Nobody voted, so this is Plansy's best fit for the group. ${name} confirmed it. 19:00 won. 1 of 2 said it works.`,
      "Nobody voted, so this is Plansy's best fit for the group. The organiser confirmed it. 19:00 won. 1 of 2 said it works."],
    ["organiser_tiebreak", `A full tie between St. Test and Hand picked Cafe. ${name} picks.`, "A full tie between St. Test and Hand picked Cafe. The organiser picks."],
    ["organiser_tiebreak", `A full tie between St. Test and Hand picked Cafe. ${name} locked it on St. Test.`, "A full tie between St. Test and Hand picked Cafe. The organiser locked it on St. Test."],
    ["coin_flip", `A full tie and no pick from ${name}, so Plansy flipped a coin: St. Test.`, "A full tie and no pick from the organiser, so Plansy flipped a coin: St. Test."],
    ["most_in", `St. Test won. 2 of 3 said In, nobody passed. ${name} kept this place although 1 person said they can't.`,
      "St. Test won. 2 of 3 said In, nobody passed. The organiser kept this place although 1 person said they can't."],
    ["outside", "Decided in the group chat.", "Decided in the group chat."],
  ])("%s", (code, line, without) => {
    expect(hidden(line, code, name)).toBe(without);
    expect(withoutNames(line, code, [name], () => false)).toBe(line);
  });

  it("each name for itself: the one who locked, and the organiser who kept the place", () => {
    const line = `A full tie between A and B. Baraka locked it on A. ${name} kept this place although 2 people said they can't.`;
    expect(withoutNames(line, "organiser_tiebreak", [name, "Baraka"], (n) => n === "Baraka"))
      .toBe(`A full tie between A and B. The organiser locked it on A. ${name} kept this place although 2 people said they can't.`);
    expect(withoutNames(line, "organiser_tiebreak", [name, "Baraka"], (n) => n === name))
      .toBe("A full tie between A and B. Baraka locked it on A. The organiser kept this place although 2 people said they can't.");
  });
});
