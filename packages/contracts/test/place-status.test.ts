import { describe, expect, it } from "vitest";
import { placeShutHeadline, placeShutNotice, placeShutWord } from "../src/place-status.js";

describe("the words for a place that has shut (walk 4, M5)", () => {
  it("says nothing for a place that is open, not checked or not known", () => {
    for (const status of ["open", "unverified", "", null, undefined]) {
      expect(placeShutWord(status)).toBeNull();
      expect(placeShutHeadline(status)).toBeNull();
      expect(placeShutNotice("Acacia Coffee Room", status)).toBeNull();
    }
  });

  it("names each way of being shut", () => {
    expect(placeShutHeadline("closed_permanently")).toBe("This place is closed for good");
    expect(placeShutHeadline("closed_temporarily")).toBe("This place is closed for now");
    expect(placeShutHeadline("opening_soon")).toBe("This place is not open yet");
  });

  it("tells a friend who to check with, and the organiser to tell the friends", () => {
    expect(placeShutNotice("Acacia Coffee Room", "closed_permanently", "Asha"))
      .toBe("We have Acacia Coffee Room as closed for good. Check with Asha before you go.");
    expect(placeShutNotice("Acacia Coffee Room", "closed_temporarily"))
      .toBe("We have Acacia Coffee Room as closed for now. Check with them, then tell your friends.");
  });
});
