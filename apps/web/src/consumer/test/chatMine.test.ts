// Plan chat: whose line is it (plnight2 review 1, finding 5). Made-up people only.
import { describe, expect, it } from "vitest";
import { authorLabel, isMine } from "../plan/chatMine";

const ME = "00000000-0000-4000-8000-0000000000a1";
const FRIEND = "00000000-0000-4000-8000-0000000000b2";
const names = new Map([[ME, "Baraka"], [FRIEND, "Amina"]]);

describe("plan chat: whose line is it", () => {
  it("a message I wrote is mine", () => {
    expect(isMine({ authorId: ME, authorKind: "user" }, ME)).toBe(true);
    expect(authorLabel({ authorId: ME, authorKind: "user" }, ME, names)).toBe("You");
  });
  it("a friend's message is not mine, and shows their name", () => {
    expect(isMine({ authorId: FRIEND, authorKind: "user" }, ME)).toBe(false);
    expect(authorLabel({ authorId: FRIEND, authorKind: "user" }, ME, names)).toBe("Amina");
  });
  it("my own 'is home safe' system line is not styled as a message I wrote", () => {
    const line = { authorId: ME, authorKind: "system" };
    expect(isMine(line, ME)).toBe(false);
    expect(authorLabel(line, ME, names)).toBe("Tonightly");
  });
  it("a Tilly line that carries my id is not mine either", () => {
    const line = { authorId: ME, authorKind: "tilly" };
    expect(isMine(line, ME)).toBe(false);
    expect(authorLabel(line, ME, names)).toBe("Tilly");
  });
  it("a line with no author is never mine, even with an empty id for me", () => {
    expect(isMine({ authorId: null, authorKind: "user" }, "")).toBe(false);
    expect(isMine({ authorId: null, authorKind: "system" }, ME)).toBe(false);
    expect(authorLabel({ authorId: null, authorKind: "system" }, ME, names)).toBe("Tonightly");
  });
  it("someone who left the plan shows as Someone", () => {
    expect(authorLabel({ authorId: "00000000-0000-4000-8000-0000000000c3", authorKind: "user" }, ME, names)).toBe("Someone");
    expect(authorLabel({ authorId: null, authorKind: "user" }, ME, names)).toBe("Someone");
  });
});
