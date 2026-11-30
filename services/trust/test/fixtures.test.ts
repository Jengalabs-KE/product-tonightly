import { describe, expect, it } from "vitest";
// The shared made-up Nairobi (packages/fixtures, read-only for everyone but B33).
import { buildWorld } from "../../../packages/fixtures/src/index";
import { checkPatterns, findPhoneNumbers, isHalfStep, mentionsIncentive } from "../src";

const world = buildWorld();
const takes = world.tables.takes;

describe("the fixture world's Takes", () => {
  it("has Takes to check", () => {
    expect(takes.length).toBeGreaterThan(100);
  });

  it("are never flagged for a phone number or a reward they do not have", () => {
    expect(takes.filter((t) => findPhoneNumbers(t.text).length > 0).map((t) => t.text)).toEqual([]);
    expect(takes.filter((t) => mentionsIncentive(t.text)).map((t) => t.text)).toEqual([]);
  });

  it("score in half steps", () => {
    expect(takes.every((t) => isHalfStep(t.overall))).toBe(true);
  });

  it("are not called copies of each other when people use the same short lines", () => {
    // The fixture reuses a small set of review lines; most are under the 8-word floor, so the
    // copy check stays quiet on the short ones and flags only the long repeated ones.
    const flagged = takes.filter((t) =>
      checkPatterns({
        takeId: t.id, authorId: t.author_id, targetId: t.target_id, text: t.text, createdAt: new Date(t.posted_at),
        authorAgeDays: 400, deviceHash: null, networkHash: null, sameTarget: [],
        otherTexts: takes.filter((o) => o.id !== t.id).map((o) => ({ takeId: o.id, authorId: o.author_id, targetId: o.target_id, text: o.text })),
      }).some((f) => f.code === "duplicate_text"),
    );
    const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
    expect(flagged.every((t) => words(t.text) >= 8)).toBe(true);
  });
});
