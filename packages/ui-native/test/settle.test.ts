// Where a dragged thing goes when the finger lets go (M6-01, M7-01, M7-03). Plain maths, no screen.
import { describe, expect, it } from "vitest";
import { rowOnRelease, sheetRest, voteOnRelease, voteSide } from "../src/v2/settle";

describe("sheet", () => {
  const rests = [48, 400];
  it("goes to the nearest rest when let go still", () => {
    expect(sheetRest(80, 0, rests, 800)).toBe(48);
    expect(sheetRest(420, 0, rests, 800)).toBe(400);
  });
  it("closes past half way down, or on a flick down from its rest", () => {
    expect(sheetRest(620, 0, rests, 800)).toBe(800);
    expect(sheetRest(410, 1600, rests, 800)).toBe(800);
  });
  it("a flick up from the short rest makes it tall", () => expect(sheetRest(380, -1500, rests, 800)).toBe(48));
  it("a flick back up from nearly shut keeps it open", () => expect(sheetRest(700, -1500, [400], 800)).toBe(400));
});

describe("vote card", () => {
  it("the line is 30% of the width, each way", () => {
    expect([voteSide(91, 300), voteSide(89, 300), voteSide(-91, 300)]).toEqual([1, 0, -1]);
  });
  it("votes past the line, each way", () => {
    expect(voteOnRelease(120, 0, 300)).toBe(1);
    expect(voteOnRelease(-120, 0, 300)).toBe(-1);
    expect(voteOnRelease(120, 900, 300)).toBe(1);
  });
  it("a flick short of the line is no vote", () => {
    expect(voteOnRelease(40, 900, 300)).toBe(0);
    expect(voteOnRelease(-40, -900, 300)).toBe(0);
    expect(voteOnRelease(89, 5000, 300)).toBe(0);
  });
  it("does not vote on a small move, a tap, or a throw back to the middle", () => {
    expect(voteOnRelease(40, 100, 300)).toBe(0);
    expect(voteOnRelease(0, 0, 300)).toBe(0);
    expect(voteOnRelease(10, 900, 300)).toBe(0);
    expect(voteOnRelease(120, -900, 300)).toBe(0);
  });
});

describe("swipe row", () => {
  it("shuts, opens on its buttons, or runs the first action", () => {
    expect(rowOnRelease(20, 0, 152, 240)).toBe(0);
    expect(rowOnRelease(90, 0, 152, 240)).toBe(1);
    expect(rowOnRelease(20, 900, 152, 240)).toBe(1);
    expect(rowOnRelease(250, 0, 152, 240)).toBe(2);
  });
  it("a fast move back never runs the action, and with no full swipe it only opens", () => {
    expect(rowOnRelease(250, -900, 152, 240)).not.toBe(2);
    expect(rowOnRelease(400, 0, 152, Infinity)).toBe(1);
  });
});
