import { describe, expect, it } from "vitest";
import {
  clockIn, CreateIDecideBody, dayIn, GuestJoinBody, GuestSuggestBody, IDECIDE_WALLPAPERS, iDecideHeadline, iDecideMessage, iDecideOn, iDecidePath,
  IDecideTimeBody, iDecideWordsOn, ReportWordsBody, tidyWords, wallpaperFor, whenIn, WORDS_REPORT_REASONS, wordCount, type IDecideFacts,
} from "../src";

const NBO = "Africa/Nairobi";
const id = "00000000-0000-4000-8000-000000000000";
const facts: IDecideFacts = {
  phase: "asking", rev: 1, place: { name: "Mlima Rooftop", area: "Westlands", kind: "place" }, start: "2026-12-25T16:00:00.000Z", end: "2026-12-25T19:00:00.000Z",
  timeZone: NBO, timeFixed: false, wallpaper: "dusk-rooftop", inCount: 5, inBeforeChange: 0, changed: null,
};
const URL = "https://plansy.example/p/abc";

describe("I decide: the words that leave Plansy", () => {
  it("asks the question with the day and the time of the plan's city", () => {
    expect(iDecideHeadline(facts)).toBe("Who wants to go to Mlima Rooftop at 7pm?");
    expect(iDecideMessage(facts, URL, "ask")).toBe(`Who wants to go to Mlima Rooftop, Fri 25 Dec at 7pm? Say yes, no, or suggest something: ${URL}`);
    // The same instant is another day and hour in another city.
    expect(iDecideMessage({ ...facts, timeZone: "Asia/Tokyo" }, URL, "ask")).toContain("Sat 26 Dec at 1am");
  });
  it("says it's on with the count, and leaves out a count of only the organiser", () => {
    const on = { ...facts, phase: "on" as const };
    expect(iDecideHeadline(on)).toBe("It's on: Mlima Rooftop at 7pm");
    expect(iDecideMessage(on, URL, "on")).toBe(`It's on: Mlima Rooftop, Fri 25 Dec, 7pm. 5 are in. ${URL}`);
    expect(iDecideMessage({ ...on, inCount: 1 }, URL, "on")).toBe(`It's on: Mlima Rooftop, Fri 25 Dec, 7pm. ${URL}`);
  });
  it("says what changed, that it is off, and that it is back, each only as far as it is true", () => {
    expect(iDecideMessage({ ...facts, changed: "time" }, URL, "changed")).toBe(`New time: Mlima Rooftop, Fri 25 Dec, 7pm. Can you make it? ${URL}`);
    expect(iDecideMessage({ ...facts, changed: "place" }, URL, "changed")).toMatch(/^New place: /);
    expect(iDecideMessage({ ...facts, phase: "off" }, URL, "off")).toBe(`It's off: Mlima Rooftop, Fri 25 Dec, 7pm. ${URL}`);
    expect(iDecideMessage({ ...facts, phase: "on" }, URL, "back")).toMatch(/^It's back on: /);
    expect(iDecideMessage(facts, URL, "back")).toMatch(/^Asking again: .*Can you make it\?/);
  });
  it("still makes sense when the place is no longer listed", () => {
    const f = { ...facts, place: { ...facts.place, name: null } };
    expect(iDecideHeadline(f)).toBe("Who wants to go out at 7pm?");
    for (const phase of ["asking", "on", "off", "over"] as const) expect(iDecideHeadline({ ...f, phase })).not.toMatch(/null|undefined/);
    for (const how of ["ask", "on", "changed", "off", "back"] as const) expect(iDecideMessage(f, URL, how)).not.toMatch(/null|undefined/);
  });
  it("reads the clock as people say it", () => {
    expect(clockIn("2026-12-25T16:30:00.000Z", NBO)).toBe("7:30pm");
    expect(clockIn("2026-12-25T21:00:00.000Z", NBO)).toBe("12am");
    expect(clockIn("2026-12-25T09:00:00.000Z", NBO)).toBe("12pm");
    expect(dayIn("2026-09-25T09:00:00.000Z", NBO)).toBe("Fri 25 Sep");
    expect(whenIn("2026-12-25T21:00:00.000Z", NBO)).toEqual({ day: "2026-12-26", time: "00:00" });
  });
  it("gives an update its own address", () => {
    expect(iDecidePath("abc_1-Z")).toBe("/p/abc_1-Z");
    expect(iDecidePath("abc", 7)).toBe("/p/abc/u/7");
  });
});

describe("I decide: the wallpaper", () => {
  const pick = (category: string, hour: number, kind: "place" | "event" = "place", subcategory: string | null = null) => wallpaperFor({ kind, category, subcategory, hour });
  it("follows the kind of place and the time of day", () => {
    expect(pick("food", 8)).toBe("morning-coffee");
    expect(pick("food", 13)).toBe("daytime-food");
    expect(pick("food", 18)).toBe("dusk-rooftop");
    expect(pick("food", 20)).toBe("night-dinner");
    expect(pick("food", 20, "place", "Rooftop restaurant")).toBe("dusk-rooftop");
    expect(pick("nightlife", 22)).toBe("night-out");
    expect(pick("events", 14, "event")).toBe("outdoors");
    expect(pick("getaways", 10)).toBe("outdoors");
  });
  it("always has one, at every hour and for a category it has never seen", () => {
    const seen = new Set<string>();
    for (const c of ["food", "drinks", "nightlife", "events", "hospitality", "business", "family", "culture", "wellness", "getaways", "other", "new_thing"])
      for (let h = 0; h < 24; h++) seen.add(pick(c, h));
    expect([...seen].sort()).toEqual([...IDECIDE_WALLPAPERS].sort());
  });
});

describe("I decide: the switch", () => {
  it("is on for staging and off for production when nobody sets it", () => {
    expect(iDecideOn({ TONIGHTLY_ENV: "staging" })).toBe(true);
    expect(iDecideOn({ TONIGHTLY_ENV: "test" })).toBe(true);
    expect(iDecideOn({})).toBe(true);
    expect(iDecideOn({ TONIGHTLY_ENV: "production" })).toBe(false);
    // A built site that was never told where it runs is treated as production.
    expect(iDecideOn({ NODE_ENV: "production" })).toBe(false);
  });
  it("does as it is told, and a typo is off", () => {
    expect(iDecideOn({ TONIGHTLY_ENV: "production", I_DECIDE: "on" })).toBe(true);
    expect(iDecideOn({ TONIGHTLY_ENV: "staging", I_DECIDE: "off" })).toBe(false);
    expect(iDecideOn({ TONIGHTLY_ENV: "staging", I_DECIDE: "ture" })).toBe(false);
  });
});

describe("I decide: bodies", () => {
  const when = { day: "2026-12-25", time: "19:00" };
  it("takes one place with a time, or one event", () => {
    const ok = (b: unknown) => CreateIDecideBody.safeParse(b).success;
    expect(ok({ placeId: id, when, showName: true })).toBe(true);
    expect(ok({ eventId: id, showName: false })).toBe(true);
    expect(ok({ placeId: id, showName: true })).toBe(false);
    expect(ok({ placeId: id, eventId: id, when, showName: true })).toBe(false);
    expect(ok({ placeId: id, when })).toBe(false);
    expect(ok({ placeId: id, when: { day: "2026-12-25", time: "24:00" }, showName: true })).toBe(false);
  });
  it("a suggestion is a time or a listed place, never words", () => {
    const ok = (b: unknown) => GuestSuggestBody.safeParse(b).success;
    expect(ok({ when })).toBe(true);
    expect(ok({ placeId: id })).toBe(true);
    expect(ok({})).toBe(false);
    expect(ok({ when, placeId: id })).toBe(false);
    expect(ok({ text: "somewhere nicer" })).toBe(false);
  });
  it("a new time needs the version it was made on", () => {
    expect(IDecideTimeBody.safeParse({ when }).success).toBe(false);
    expect(IDecideTimeBody.safeParse({ rev: 0, when }).success).toBe(true);
    expect(GuestJoinBody.safeParse({ state: "maybe" }).success).toBe(false);
  });
});

describe("I decide: in your own words", () => {
  it("keeps one line, trimmed, with single spaces", () => {
    expect(tidyWords("  Let's go\r\n somewhere\t\tquiet \u2028 please  ")).toBe("Let's go somewhere quiet please");
  });
  it("takes out control, direction and other unseen characters", () => {
    expect(tidyWords("a\u202Eb\u2066c\u200Fd\u200Be\u0000f\u001Bg\uFEFFh\u{E0041}i\u00ADj")).toBe("abcdefghij");
  });
  it("is empty when nothing can be seen", () => {
    for (const s of ["", "   ", "\n\n", "\u200B\u200B", "\u3164", "\u2800\u2800", "\u202E", "\uFE0F", "\u0301"]) expect(tidyWords(s)).toBe("");
  });
  it("leaves markup, links and other scripts as the letters typed", () => {
    for (const s of ["<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "https://evil.example/?a=1", "+254 700 000 000", "[x](javascript:alert(1))", "Twende baadaye, sawa?", "\u0645\u0631\u062D\u0628\u0627", "🍕❤\uFE0F"])
      expect(tidyWords(s)).toBe(s);
  });
  it("counts characters as the database does, so an emoji is one", () => {
    expect(wordCount("🍕🍕")).toBe(2);
    expect(wordCount(tidyWords("e\u0301"))).toBe(1);
  });
  it("cuts marks piled on a letter, and tidying twice changes nothing", () => {
    const once = tidyWords("z" + "\u0335".repeat(60) + "!");
    expect(wordCount(once)).toBeLessThanOrEqual(6);
    for (const s of [once, tidyWords("a \u200B b"), tidyWords("\u1100\u200B\u1161")]) expect(tidyWords(s)).toBe(s);
  });
  it("has its own switch, which never works without the first", () => {
    const live = { NODE_ENV: "production", APP_ENV: "production" };
    expect(iDecideWordsOn({})).toBe(iDecideOn({}));
    expect(iDecideWordsOn({ I_DECIDE_WORDS: "off" })).toBe(false);
    expect(iDecideWordsOn({ I_DECIDE: "off", I_DECIDE_WORDS: "on" })).toBe(false);
    expect(iDecideWordsOn(live)).toBe(false);
    expect(iDecideWordsOn({ ...live, I_DECIDE: "on" })).toBe(false);
    expect(iDecideWordsOn({ ...live, I_DECIDE: "on", I_DECIDE_WORDS: "on" })).toBe(true);
  });
  it("takes only a listed reason", () => {
    for (const r of WORDS_REPORT_REASONS) expect(ReportWordsBody.safeParse({ reason: r.key }).success).toBe(true);
    expect(ReportWordsBody.safeParse({ reason: "boring" }).success).toBe(false);
  });
});
