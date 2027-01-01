// A tap on one of Tilly's own words asks again with that word. A long question gives way, never the word.
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { heldQuestion, holdQuestion, withWord } from "../src/consumer/lib/askHold";

afterEach(() => sessionStorage.clear());
const sent = (text: string, word: string) => heldQuestion(new URLSearchParams(holdQuestion(withWord(text, word)).split("?")[1]).get("h"))!.text;

describe("a question with one of Tilly's words", () => {
  it("has the word at its end", () => {
    expect(sent("dinner for 6", "Westlands")).toBe("dinner for 6, Westlands");
  });

  it("keeps the whole word near 200 letters, and loses only whole words of its own", () => {
    for (let n = 180; n <= 200; n++) {
      const text = `${"a quiet table ".repeat(20)}`.slice(0, n - 3).trimEnd() + " 12";
      const q = sent(text, "Westlands");
      expect(q.length).toBeLessThanOrEqual(200);
      expect(q.endsWith(", Westlands"), q).toBe(true);
      const kept = q.slice(0, -", Westlands".length);
      expect(text.startsWith(kept) && /^(\s|$)/.test(text.slice(kept.length)), q).toBe(true);
    }
  });

  it("does the same with one long word, and a tap more still changes the question", () => {
    const first = sent("x".repeat(200), "Westlands");
    expect([first.length, first.endsWith("x, Westlands")]).toEqual([200, true]);
    expect(sent(first, "Karen")).toMatch(/, Karen$/);
  });
});
