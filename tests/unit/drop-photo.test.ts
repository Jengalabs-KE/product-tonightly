import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The drop's hero and ambient must both use the event's own photo key ("jazz"),
// the same key Today, Explore and "Live music, twice" use for Jazz on the Terrace.
const src = readFileSync(new URL("../../design/prototype-v2/screens-game.js", import.meta.url), "utf8");
const drop = src.slice(src.indexOf("screen('drop'"), src.indexOf("screen('drop'") + 2500);

describe("drop photo", () => {
  it("uses the jazz key for hero and ambient", () => {
    expect(drop).toContain("ph('jazz'");
    expect(drop).toContain("photoURL('jazz'");
    expect(drop).not.toContain("ph('sundowner'");
    expect(drop).not.toContain("photoURL('kanzi'");
  });
});
