// The worked example in README.md. If this test changes, update the README too.
import { expect, it } from "vitest";
import { answerTime, decide, plan as makePlan, timeOptions } from "./readme-helpers.js";

it("README worked example: Friday dinner for three", () => {
  const { input, plan, T0, H } = makePlan();
  const r = decide(input);
  expect(r.status).toBe("decided");
  expect(r.winner?.name).toBe("Kilimani Rooftop");
  expect(r.reasons).toEqual(["Most liked", "nobody said no"]);
  expect(r.summary).toBe(
    "Kilimani Rooftop won. 3 of 3 said yes, nobody said no, and everyone can get there in about 35 minutes, our estimate.",
  );
  expect(r.winner?.score).toBe(0.7718);
  expect(r.ranking.map((p) => [p.placeId, p.canWin, p.failures.map((f) => f.publicText)])).toEqual([
    ["rooftop", true, []],
    ["grill", false, ["no vegetarian options"]],
    ["sushi", false, ["over someone's budget"]],
  ]);

  const p = answerTime(plan, "brian", { kind: "custom", ranges: [{ start: T0 + 1.5 * H, end: T0 + 4 * H }] });
  const [best] = timeOptions(p);
  expect(best?.range).toEqual({ start: T0 + 1.5 * H, end: T0 + 3 * H });
  expect(best?.missing).toEqual([]);
});
