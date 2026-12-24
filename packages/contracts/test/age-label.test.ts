import { describe, expect, it } from "vitest";
import { ageLabel } from "../src/index";

describe("the age limit in words", () => {
  it.each([[18, "18+, bring ID"], [21, "21+, bring ID"], [16, "16+"], [0, null], [null, null], [undefined, null]])("%s reads %s", (limit, words) => {
    expect(ageLabel(limit)).toBe(words);
  });
});
