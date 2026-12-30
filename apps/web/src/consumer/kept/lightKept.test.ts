// lightKept.ts holds copies of the kept-plan rules of @tonightly/contracts, so that Plans and Activity do not carry
// the schemas in their first load. Each copy is held to its original here: above all, what the schema refuses is
// still refused. All data is made up.
import * as contracts from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import * as light from "./lightKept";

const A = "1f0c2a34-5b6d-4e7f-8a90-b1c2d3e4f506";
const T = "2026-12-26T17:00:00.000Z";
const good = {
  id: "k-1111", title: "Made-up Friday", targetName: "Rooftop A", occasion: "dinner", mode: "open", tillyPicks: false,
  planDate: "2026-12-26", window: { start: T, end: "2026-12-26T20:00:00.000Z" }, cards: [{ placeId: A }], savedAt: T, sentAt: T,
};

const junk = [undefined, null, true, false, 0, 1, NaN, "", " ", "x", [], {}, [1], () => 1];
const texts = ["  spaced  ", "\u00a0\ufeffspaced\u2003", "a\u0000b", "é".repeat(80), "😀".repeat(40), "😀".repeat(41), "😀".repeat(80), "😀".repeat(81), "\ud83d".repeat(80), "\ud83d".repeat(81), "x".repeat(80), "x".repeat(81), ` ${"x".repeat(80)} `, "\n\t"];
const ids = ["abc", "abcd", "a".repeat(40), "a".repeat(41), "a_bcd", "ab cd", "abcd\n", "ÀBCD"];
const times = [
  T, "2026-12-26T17:00:00Z", "2026-12-26T17:00:00.1Z", "2026-12-26T17:00:00.123456789Z", "2026-12-26T17:00:00+03:00", "2026-12-26T17:00:00-23:59",
  "2026-12-26T17:00:00+24:00", "2026-12-26T17:00:00+0300", "2026-12-26T17:00:00+03", "2026-12-26T17:00:00", "2026-12-26T17:00Z", "2026-12-26T17:00+03:00",
  "2026-12-26T24:00:00Z", "2026-12-26T23:60:00Z", "2026-12-26T23:59:60Z", "2026-12-26T17:00:00.Z", "2026-12-26t17:00:00z", "2026-12-26 17:00:00Z",
  "2026-12-26T17:00:00Z\n", " 2026-12-26T17:00:00Z", "2026-02-29T10:00:00Z", "2028-02-29T10:00:00Z", "+002026-12-26T17:00:00Z", "26 Dec 2026",
];
const uuids = [
  A, A.toUpperCase(), "00000000-0000-0000-0000-000000000000", "ffffffff-ffff-ffff-ffff-ffffffffffff", "FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF",
  "Ffffffff-ffff-ffff-ffff-ffffffffffff", "00000000-0000-0000-0000-000000000001", ...[..."0123456789abcdef"].flatMap((c) => [`1f0c2a34-5b6d-${c}e7f-8a90-b1c2d3e4f506`, `1f0c2a34-5b6d-4e7f-${c}a90-b1c2d3e4f506`]),
  A.replaceAll("-", ""), `{${A}}`, `${A}\n`, `${A}0`, A.replace("1", "g"),
];
/** Every day there could be in years that are and are not leap years. */
const days = ["2026", "2028", "1900", "2000", "2100", "0000", "2004", "2096"].flatMap((y) =>
  Array.from({ length: 14 }, (_, m) => Array.from({ length: 33 }, (_, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`)).flat(),
);

const put = (path: (string | number)[], value: unknown) => {
  const copy = structuredClone(good) as Record<string | number, unknown>;
  let at = copy;
  for (const k of path.slice(0, -1)) at = at[k] as typeof at;
  at[path.at(-1)!] = value;
  return copy;
};
const without = (k: string) => Object.fromEntries(Object.entries(good).filter(([n]) => n !== k));
const all = (paths: (string | number)[][], values: unknown[]) => paths.flatMap((p) => values.map((v) => put(p, v)));

const tries: unknown[] = [
  good, ...junk,
  ...Object.keys(good).map(without),
  ...all(Object.keys(good).map((k) => [k]), junk),
  ...all([["window", "start"], ["window", "end"], ["cards", 0], ["cards", 0, "placeId"], ["cards", 0, "eventId"], ["extra"], ["window", "extra"], ["cards", 0, "extra"], ["cards", 0, "reason"]], junk),
  ...all([["title"], ["targetName"]], texts),
  ...all([["id"]], ids),
  ...all([["savedAt"], ["sentAt"], ["window", "start"], ["window", "end"]], times),
  ...all([["cards", 0, "placeId"]], uuids),
  ...uuids.map((u) => put(["cards"], [{ activityId: u }])),
  ...all([["planDate"]], [...days, "2026-1-01", "26-12-2026", `${good.planDate}\n`, T]),
  ...all([["window"]], [{ start: T, end: T }, { start: T, end: "2026-12-26T16:59:59Z" }, { start: T, end: "2026-12-26T19:00:00+03:00" }, { start: T, end: "2026-12-26T20:00:01+03:00" }, { start: T }, { end: T }]),
  ...all([["cards"]], [[], [{ placeId: A }, { eventId: A }], [{ placeId: A }, { eventId: A }, { activityId: A }], Array(4).fill({ placeId: A }), [{}], [{ placeId: A, eventId: A }], [{ placeId: A, eventId: undefined }], [{ placeId: A }, null], [{ placeId: A }, { placeId: "x" }]]),
  ...all([["occasion"]], [...contracts.Occasion.options, "Dinner", "dinner ", "gala", "toString"]),
  ...all([["mode"]], [...contracts.PlanMode.options, "Open", "closed"]),
  // As they come out of the browser's storage.
  JSON.parse(JSON.stringify(good).replace("{", '{"__proto__":{"a":1},')),
  JSON.parse(JSON.stringify(good).replace("{", '{"constructor":1,')),
];

describe("the light copies of the kept-plan rules", () => {
  it("knows the same occasions, ways to decide and limit", () => {
    expect([...light.OCCASIONS]).toEqual(contracts.Occasion.options);
    expect([...light.MODES]).toEqual(contracts.PlanMode.options);
    expect(light.KEPT_PLANS_MAX).toBe(contracts.KEPT_PLANS_MAX);
  });

  it("refuses every plan the schema refuses, and reads the others the same", () => {
    let taken = 0;
    for (const x of tries) {
      const original = contracts.parseKeptPlan(x);
      expect(light.parseKeptPlan(x), `${JSON.stringify(x)}`).toEqual(original);
      if (original) taken++;
    }
    // Both answers are there in number, so neither side of the rule goes unlooked at.
    expect(taken).toBeGreaterThan(2000);
    expect(tries.length - taken).toBeGreaterThan(900);
  });

  it("names a plan and tells one that has passed the same way", () => {
    for (const p of [{ title: "Made up", targetName: "Rooftop A" }, { targetName: "Rooftop A" }, { targetName: "" }, {}])
      expect(light.keptPlanTitle(p, "Dinner")).toBe(contracts.keptPlanTitle(p, "Dinner"));
    for (const ms of [-1, 0, 1]) {
      const now = new Date(Date.parse(T) + ms);
      expect(light.keptPlanPassed(good, now)).toBe(contracts.keptPlanPassed(good, now));
    }
  });
});
