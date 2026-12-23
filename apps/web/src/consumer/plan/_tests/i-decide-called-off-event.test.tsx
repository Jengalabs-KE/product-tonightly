// An "I decide" plan whose event was called off, for the organiser, and on the ask screen.
import { describe, expect, it } from "vitest";
import { draw, text } from "./views";

describe("the organiser", () => {
  it.each(["ask-event-called-off", "ask-event-called-off-on"])("is told on %s, with no It's on", (name) => {
    const t = text(draw(name));
    expect(t).toContain("This event was called off");
    expect(t).not.toMatch(/It's on|Who wants to go|Your call|I'm in|Ask for a table/);
    expect(t).toContain("Call it off");
  });
  it("is not offered a called-off event to ask about", () => {
    const t = text(draw("ask-pick-called-off"));
    expect(t).toContain("This event was called off");
    expect(t).not.toContain("Make the link");
  });
});
