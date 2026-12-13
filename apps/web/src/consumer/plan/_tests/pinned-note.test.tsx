// T37: the organiser's pinned note. Everyone in the plan reads it; only the organiser changes it.
import { describe, expect, it } from "vitest";
import { toldText } from "../PinnedNote";
import { draw, text } from "./views";

describe("the pinned note", () => {
  it("a friend reads it, with no way to change it", () => {
    const t = text(draw("plan-note-member"));
    expect(t).toContain("Note from the organiser");
    expect(t).toContain("Budget around 1,500 each.");
    expect(t).not.toContain("Change the note");
    expect(t).not.toContain("Pin a note");
  });

  it("the organiser can change or remove it, and hears who was told", () => {
    const t = text(draw("plan-note-organiser"));
    expect(t).toContain("Your note to the group");
    expect(t).toContain("Change the note");
    expect(t).toContain("Remove it");
    expect(t).toContain("2 people who are Going or Maybe were told.");
  });

  it("with no note, the organiser is offered one and a friend sees nothing", () => {
    expect(text(draw("plan-note-empty"))).toContain("Pin a note");
    expect(draw("plan-voting-member")).not.toContain('data-testid="pinned-note"');
  });

  it("the editor keeps to 280 characters and says the words stay in the plan", () => {
    const html = draw("plan-note-editing");
    expect(html).toContain('maxLength="280"');
    expect(text(html)).toContain("The people Going and Maybe are told there is a note; it shows here.");
  });

  it("plain words after a save", () => {
    expect(toldText(0, false)).toBe("Note pinned. Nobody is Going or Maybe yet, so nobody was told.");
    expect(toldText(1, false)).toBe("Note pinned. 1 person who is Going or Maybe was told.");
    expect(toldText(3, false)).toBe("Note pinned. 3 people who are Going or Maybe were told.");
    expect(toldText(0, true)).toBe("Note removed.");
  });
});
