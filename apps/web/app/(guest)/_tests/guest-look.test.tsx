// dsPlansy1 F16, F19, F21, F23, F25 on the invited guest's page. All data is made up.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Avatar, SimpleOptions, Thumb, VoteOptions } from "../_components/guest/Parts";
import { Message } from "../_components/guest/Message";
import type { GuestOption } from "../_lib/guest/contract";
import { deadlineAt } from "../_lib/format";

const css = readFileSync(resolve(import.meta.dirname, "../_styles/guest-v2.css"), "utf8");
const option = (over: Partial<GuestOption> = {}): GuestOption => ({ pitchId: "p1", name: "Made-up Garden", meta: "Food", photoUrl: null, counts: null, mine: null, picked: false, ...over }) as GuestOption;
const rule = (sel: string) => { const i = css.indexOf(`${sel} {`); expect(i, sel).toBeGreaterThan(-1); return css.slice(i, css.indexOf("}", i)); };

describe("the invited guest's page", () => {
  it("draws no box where there is no photo, and the photo where there is one", () => {
    expect(renderToStaticMarkup(<Thumb url={null} />)).toBe("");
    expect(renderToStaticMarkup(<Thumb url="http://example.test/a.jpg" />)).toBe("");
    expect(renderToStaticMarkup(<Thumb url="https://example.test/a.jpg" />)).toContain("pg-thumb");
    for (const list of [<SimpleOptions key="s" options={[option()]} onVote={() => undefined} />, <VoteOptions key="v" options={[option()]} onVote={() => undefined} />]) expect(renderToStaticMarkup(list)).not.toContain("pg-thumb");
  });
  it("a chosen In has a tick beside its colour", () => {
    const html = renderToStaticMarkup(<VoteOptions options={[option({ mine: "in" })]} onVote={() => undefined} />);
    expect(html).toMatch(/data-v="in" aria-pressed="true"[^>]*><svg[\s\S]*?<\/svg>In<\/button>/);
    expect(renderToStaticMarkup(<VoteOptions options={[option({ mine: "maybe" })]} onVote={() => undefined} />)).not.toContain("<svg");
  });
  it("the dark band is 180 at the least, with room for the logo", () => {
    expect(rule(".pg-hero")).toMatch(/min-height: 180px;[\s\S]*padding: 50px 16px 16px/);
  });
  it("the filled button is Cobalt with white, and In green with white, in light and dark", () => {
    expect(rule(".pg-btn")).toContain("background: var(--pg-btn); color: var(--pg-on-btn)");
    expect(rule('.pg-vote[aria-pressed="true"][data-v="in"]')).toContain("background: var(--pg-in); color: var(--pg-on-in)");
    // Said once, so the dark theme has no other.
    for (const [name, value] of [["--pg-btn", "#2457F5"], ["--pg-on-btn", "#FFFFFF"], ["--pg-in", "#1A7F46"], ["--pg-on-in", "#FFFFFF"]]) expect([...css.matchAll(new RegExp(`${name}: ([^;]+);`, "g"))].map((m) => m[1])).toEqual([value]);
  });
  it("no space between letters and no capitals by style", () => {
    expect([...css.matchAll(/letter-spacing: ([^;]+);/g)].map((m) => m[1]).filter((v) => v !== "0" && v !== "inherit")).toEqual([]);
    expect(css).not.toContain("uppercase");
    expect(renderToStaticMarkup(<Avatar name="wambui" />)).toContain(">W<");
  });
  it("letters follow the size a person has set", () => {
    expect(css.match(/font(?:-size)?:[^;]*\d(?:px|pt)/g) ?? []).toEqual([]);
  });
  it("a page that did not load says so, and what is safe", () => {
    expect(renderToStaticMarkup(<Message kind="unavailable" code="abc" />).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")).toContain("We couldn&#x27;t load this plan Your votes and plans are safe. Try again");
  });
  it("a time inside a sentence", () => {
    const now = new Date("2026-12-04T08:00:00Z");
    expect(deadlineAt("2026-12-04T15:00:00Z", now)).toBe("at 6pm");
    expect(deadlineAt("2026-12-05T09:00:00Z", now)).toBe("tomorrow at 12pm");
    expect(deadlineAt("2026-12-08T09:00:00Z", now)).toBe("Tue 8 Dec at 12pm");
  });
});
