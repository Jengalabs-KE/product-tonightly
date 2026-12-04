import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import * as v2 from "../src/v2";
import {
  GOOD_FOR_MAX, GOOD_FOR_TAGS, GOOD_FOR_WHY_FOOTER, GoodForPicker, GoodForWhySheet, OnePillTag, PAGE_ONLY_CODES, TREND_LIST_STATES, TREND_PUBLIC_CODES, TREND_SAMPLE_ROWS, TREND_WHY_FOOTER,
  TrendLine, TrendList, TrendPill, TrendRow, TrendWhySheet, TrendWindowSwitch, cleanPicks, lineReasons, matchText, onePill, sheetReasons, spokenLine,
  togglePick, trendOnListText, trendStories, warnsOffReasons, wholeCount,
  type ExploreReason, type GoodForTagKey, type OnePillInput, type TrendWindow, type TrendWhyReason,
} from "../src/v2";
import { StoryFrame, type Story } from "../src/v2/stories";
import { NOT_TOKENS, THEMES, native, parseRules, pkg, propNames, px, read } from "./pui04Helpers";

// The stories have the same type as the kit's other stories (checked by the compiler).
const typed: Story[] = trendStories;
const show = (id: string, theme: "light" | "dark" = "light") => render(<StoryFrame story={typed.find((s) => s.id === id)!} theme={theme} />);

/* ---------------- the one-tag rule ---------------- */

const SELLING = { pill: "Selling fast", spoken: "Selling fast: Tickets (test) shows few tickets left." };
const TALKED = { pill: "120+ this week", spoken: "120 plus mentions this week." };

describe("the one-tag rule (onePill)", () => {
  it("returns the first that applies: warning, Selling fast, the good-for chip, the trend pill, the buzz pill", () => {
    const all: OnePillInput = { warning: "sold-out", buzz: SELLING, goodFor: { text: "Big groups" }, trend: "tonight" };
    expect(onePill(all)).toMatchObject({ source: "warning", text: "Sold out" });
    expect(onePill({ ...all, warning: undefined })).toMatchObject({ source: "selling-fast", text: "Selling fast" });
    expect(onePill({ ...all, warning: undefined, buzz: TALKED })).toMatchObject({ source: "good-for", text: "Big groups" });
    expect(onePill({ ...all, warning: undefined, buzz: TALKED, goodFor: null })).toMatchObject({ source: "trend", text: "Trending tonight" });
    expect(onePill({ ...all, warning: undefined, buzz: TALKED, goodFor: null, trend: null })).toMatchObject({ source: "buzz", text: "120+ this week" });
    expect(onePill({})).toBeNull();
  });

  it("never returns two pills: every mix of the five inputs gives one pill or none, and the right one", () => {
    const warnings = [undefined, "sold-out", "cancelled", "not-rechecked", "hours-stale", "something-new"] as const;
    const buzzes = [null, TALKED, SELLING];
    const chips = [null, { text: "Date night" }, { text: "   " }];
    const trends: Array<TrendWindow | null> = [null, "now", "tonight", "weekend"];
    let seen = 0;
    for (const warning of warnings) for (const unconfirmed of [false, true]) for (const buzz of buzzes) for (const goodFor of chips) for (const trend of trends) {
      const pill = onePill({ warning: warning as OnePillInput["warning"], unconfirmed, buzz, goodFor, trend });
      seen += 1;
      // A single object or null: the type has no list, and the source is one of five words.
      expect(pill === null || (typeof pill === "object" && !Array.isArray(pill))).toBe(true);
      if (warning || unconfirmed) {
        // A warning card shows no other pill, even a warning the kit has no words for.
        if (pill) expect(pill.source).toBe("warning");
        if (warning === "something-new" && !unconfirmed) expect(pill).toBeNull();
        continue;
      }
      const want = buzz === SELLING ? "selling-fast" : goodFor?.text.trim() ? "good-for" : trend ? "trend" : buzz ? "buzz" : null;
      expect(pill?.source ?? null).toBe(want);
    }
    expect(seen).toBe(6 * 2 * 3 * 3 * 4);
  });

  it("skips the trend pill on the Trending tab", () => {
    expect(onePill({ trend: "tonight" }, { skipTrend: true })).toBeNull();
    expect(onePill({ trend: "tonight", buzz: TALKED }, { skipTrend: true })).toMatchObject({ source: "buzz" });
  });

  it("reads Selling fast from its words, in any case and with padding", () => {
    expect(onePill({ buzz: { pill: "  SELLING FAST ", spoken: "" } })).toMatchObject({ source: "selling-fast", text: "SELLING FAST", spoken: "SELLING FAST" });
    expect(onePill({ buzz: { pill: "Selling fast tonight", spoken: "x" } })).toMatchObject({ source: "buzz" });
  });

  it("says the good-for chip in a sentence and keeps a spoken line it was given", () => {
    expect(onePill({ goodFor: { text: "Big groups" } })?.spoken).toBe("Good for big groups");
    expect(onePill({ goodFor: { text: "Big groups", spoken: "Good for groups of 8 or more" } })?.spoken).toBe("Good for groups of 8 or more");
  });

  it("a bad window, a blank pill or odd input gives no pill", () => {
    expect(onePill({ trend: "monday" as unknown as TrendWindow })).toBeNull();
    expect(onePill({ buzz: { pill: "   ", spoken: "x" } })).toBeNull();
    expect(onePill({ buzz: { pill: 5 as unknown as string, spoken: "x" } })).toBeNull();
    expect(onePill({ goodFor: { text: 5 as unknown as string } })).toBeNull();
  });
});

describe("words and counts", () => {
  it("the trend sentence is the exact words of reason code trend.on_list", () => {
    expect(trendOnListText("now")).toBe("Trending now");
    expect(trendOnListText("tonight")).toBe("Trending tonight");
    expect(trendOnListText("weekend")).toBe("Trending this weekend");
    expect(trendOnListText("today")).toBeNull();
    expect(trendOnListText(undefined)).toBeNull();
  });

  it("the ten tags are the ten of decision 20, in order", () => {
    expect(GOOD_FOR_TAGS.map((t) => t.label)).toEqual([
      "Date night", "Big groups", "Birthdays", "Work drinks", "Families", "Cheap eats", "Live music", "Late night", "Quiet talk", "Outdoor",
    ]);
    expect(GOOD_FOR_MAX).toBe(2);
  });

  it("cleanPicks keeps only the ten keys, once each, at most two", () => {
    expect(cleanPicks(["outdoor", "outdoor", "nope", "date_night", "families"])).toEqual(["outdoor", "date_night"]);
    expect(cleanPicks("outdoor")).toEqual([]);
    expect(cleanPicks(null)).toEqual([]);
  });

  it("togglePick takes a chosen tag off, adds a free one, and never goes past two", () => {
    expect(togglePick([], "outdoor")).toEqual(["outdoor"]);
    expect(togglePick(["outdoor"], "families")).toEqual(["outdoor", "families"]);
    expect(togglePick(["outdoor", "families"], "outdoor")).toEqual(["families"]);
    expect(togglePick(["outdoor", "families"], "date_night")).toEqual(["outdoor", "families"]);
    expect(togglePick(["outdoor"], "nope" as GoodForTagKey)).toEqual(["outdoor"]);
  });

  it("a count is printed only when it is a stored whole number", () => {
    expect(matchText(0)).toBe("0 matches");
    expect(matchText(1)).toBe("1 match");
    expect(matchText(12)).toBe("12 matches");
    expect(matchText(1240)).toBe("1,240 matches");
    expect(matchText(12.9)).toBe("12 matches");
    for (const bad of [null, undefined, -1, Number.NaN, Number.POSITIVE_INFINITY, "12"]) {
      expect(matchText(bad)).toBeNull();
      expect(wholeCount(bad)).toBeNull();
    }
  });

  it("spokenLine makes short sentences and turns a dot into a comma", () => {
    expect(spokenLine(["Number 1", "Lantern House", null, "Rooftop grill · Westlands", false, "Done."])).toBe("Number 1. Lantern House. Rooftop grill, Westlands. Done.");
  });
});

/* ---------------- the why-line ---------------- */

const R = (code: string, text: string, extra: Partial<ExploreReason> = {}): ExploreReason => ({ code, text, ...extra });
const disabledOf = (el: HTMLElement) => el.getAttribute("aria-disabled") === "true" || (el as HTMLButtonElement).disabled;

describe("the why-line and the sheets' reasons", () => {
  const list = [R("friends.going", "3 friends are going"), R("trend.booked", "6 crews booked here this week"), R("goodfor.tag", "Good for big groups"), R("trend.saved", "Saved by 60+ people this week")];

  it("holds at most two reasons, in the order given", () => {
    expect(lineReasons(list, { personalised: true, shared: false }).map((r) => r.text)).toEqual(["3 friends are going", "6 crews booked here this week"]);
  });

  it("drops a friends reason for a signed-out person, a shared screen and personalisation off", () => {
    const text = (o: Parameters<typeof lineReasons>[1]) => lineReasons(list, o).map((r) => r.text);
    expect(text({})).toEqual(["6 crews booked here this week", "Good for big groups"]);
    expect(text({ personalised: true })).toEqual(["6 crews booked here this week", "Good for big groups"]);
    expect(text({ shared: false })).toEqual(["6 crews booked here this week", "Good for big groups"]);
    expect(text({ personalised: true, shared: true })).toEqual(["6 crews booked here this week", "Good for big groups"]);
  });

  it("the trend and good-for codes are public; a flag of personal or sensitive takes the pass away", () => {
    expect([...TREND_PUBLIC_CODES].every((c) => c.startsWith("trend.") || c.startsWith("goodfor."))).toBe(true);
    expect(lineReasons([R("trend.booked", "x", { personal: true })], {})).toEqual([]);
    expect(lineReasons([R("trend.booked", "x", { sensitive: true })], { personalised: true, shared: false })).toEqual([]);
    expect(lineReasons([R(" trend.booked", "x")], {})).toEqual([]);
    expect(lineReasons([R("trend.unknown", "x")], {})).toEqual([]);
    expect(lineReasons([{ text: "no code" }], {})).toEqual([]);
    expect(lineReasons([R("trend.booked", "   ")], {})).toEqual([]);
  });

  it("never repeats the pill in the line", () => {
    const trend = onePill({ trend: "tonight" });
    expect(lineReasons([R("trend.on_list", "Trending tonight"), R("trend.booked", "6 crews booked here this week")], { pill: trend }).map((r) => r.code)).toEqual(["trend.booked"]);
    const chip = onePill({ goodFor: { text: "Big groups" } });
    expect(lineReasons([R("goodfor.tag", "Good for big groups"), R("goodfor.tag", "Good for live music")], { pill: chip }).map((r) => r.text)).toEqual(["Good for live music"]);
    const buzz = onePill({ buzz: TALKED });
    expect(lineReasons([R("buzz.label", "120+ this week"), R("trend.going", "40+ people are in on plans here this week")], { pill: buzz }).map((r) => r.code)).toEqual(["trend.going"]);
  });

  it("a warned card shows no trend, good-for or buzz reason", () => {
    const rs = [R("trend.booked", "6 crews booked here this week"), R("goodfor.tag", "Good for big groups"), R("buzz.label", "120+ this week"), R("new.this_week", "New this week")];
    expect(lineReasons(rs, { warned: true }).map((r) => r.code)).toEqual(["new.this_week"]);
    expect(lineReasons(rs, {}).map((r) => r.code)).toHaveLength(2);
  });

  it("only Sold out, Cancelled, Not re-checked yet and a warning with no words switch the reasons off; Hours may be out of date does not", () => {
    for (const w of ["sold-out", "cancelled", "not-rechecked", "something-new"]) expect(warnsOffReasons(w), w).toBe(true);
    for (const w of ["hours-stale", undefined, ""]) expect(warnsOffReasons(w), String(w)).toBe(false);
  });

  it("page-only reasons (May suit, The venue says) are never drawn on a card, a row or a sheet, whoever is looking", () => {
    const rs = [R("goodfor.may_suit", "May suit date night"), R("goodfor.venue_says", "The venue says: groups up to 20"), R(" GoodFor.May_Suit ", "May suit families"), R("trend.booked", "6 crews booked here this week")];
    for (const who of [{}, { personalised: true, shared: false }]) {
      expect(lineReasons(rs, who).map((r) => r.code)).toEqual(["trend.booked"]);
      expect(sheetReasons(rs, who).map((r) => r.code)).toEqual(["trend.booked"]);
    }
    expect([...PAGE_ONLY_CODES].sort()).toEqual(["goodfor.may_suit", "goodfor.venue_says"]);
    expect([...TREND_PUBLIC_CODES].some((c) => PAGE_ONLY_CODES.has(c))).toBe(false);
  });

  it("on the Trending tab the row does not use trend.on_list, but a card still may", () => {
    const rs = [R("trend.on_list", "Trending tonight"), R("trend.booked", "6 crews booked here this week")];
    expect(lineReasons(rs, { trendTab: true }).map((r) => r.code)).toEqual(["trend.booked"]);
    expect(lineReasons(rs, {}).map((r) => r.code)).toEqual(["trend.on_list", "trend.booked"]);
  });

  it("a sheet lists every allowed reason (no limit of two) and keeps the extra fields", () => {
    const rs: TrendWhyReason[] = [...list, R("trend.press", "In 3 city guides this week", {})].map((r) => ({ ...r, source: "S", href: "https://x.example.test" }));
    const out = sheetReasons(rs, {});
    expect(out.map((r) => r.code)).toEqual(["trend.booked", "goodfor.tag", "trend.saved", "trend.press"]);
    expect(out[0]).toMatchObject({ source: "S", href: "https://x.example.test" });
    expect(sheetReasons(rs, { personalised: true, shared: false })).toHaveLength(5);
    expect(sheetReasons(undefined)).toEqual([]);
  });
});

/* ---------------- stories: one per part per state, light and dark ---------------- */

const ids = typed.map((s) => s.id);

describe("stories", () => {
  it("there is a story for every state of every part", () => {
    expect(ids).toEqual([
      "TrendPill-now", "TrendPill-tonight", "TrendPill-weekend", "TrendLine-default",
      "TrendWindowSwitch-now", "TrendWindowSwitch-tonight", "TrendWindowSwitch-weekend",
      "OnePill-warning", "OnePill-unconfirmed", "OnePill-selling-fast", "OnePill-good-for", "OnePill-trend", "OnePill-buzz", "OnePill-none",
      "TrendRow-signed-in", "TrendRow-signed-out", "TrendRow-buzz", "TrendRow-warning", "TrendRow-selling-fast", "TrendRow-no-pill",
      "TrendList-loading", "TrendList-full", "TrendList-signed-out", "TrendList-thin", "TrendList-empty", "TrendList-error", "TrendList-offline",
      "TrendWhySheet-ready", "TrendWhySheet-signed-out", "TrendWhySheet-loading", "TrendWhySheet-empty", "TrendWhySheet-error", "TrendWhySheet-offline",
      "GoodForPicker-none", "GoodForPicker-one", "GoodForPicker-two", "GoodForPicker-one-match", "GoodForPicker-include-likely", "GoodForPicker-counting", "GoodForPicker-no-match", "GoodForPicker-error",
      "GoodForWhySheet-strong", "GoodForWhySheet-fact", "GoodForWhySheet-likely", "GoodForWhySheet-reported", "GoodForWhySheet-send-failed", "GoodForWhySheet-loading", "GoodForWhySheet-empty", "GoodForWhySheet-error", "GoodForWhySheet-offline",
    ]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("the list has a story for each of its states", () => {
    for (const state of TREND_LIST_STATES) expect(ids).toContain(`TrendList-${state}`);
  });

  const text = (t: string) => screen.getByText(t);
  const none = (t: string) => expect(screen.queryByText(t)).toBeNull();
  const tab = (name: string) => screen.getByRole("tab", { name });
  const rows = () => screen.queryAllByTestId("trend-row");
  const pillOf = (row: HTMLElement) => within(row).queryByTestId("trend-row-pill");
  const dialog = (name: string) => screen.getByRole("dialog", { name });
  const button = (name: string) => screen.getByRole("button", { name }) as HTMLElement;
  const disabled = (el: HTMLElement) => el.getAttribute("aria-disabled") === "true" || (el as HTMLButtonElement).disabled;
  const ranks = () => rows().map((r) => r.querySelector(".tr-rank")?.textContent);

  /** What each story must show. */
  const EXPECT: Record<string, () => void> = {
    "TrendPill-now": () => text("Trending now"),
    "TrendPill-tonight": () => text("Trending tonight"),
    "TrendPill-weekend": () => text("Trending this weekend"),
    "TrendLine-default": () => {
      text("Trending tonight · 6 crews booked here this week");
      button("Trending tonight · 6 crews booked here this week Why it's trending");
    },
    "TrendWindowSwitch-now": () => expect(tab("Now").getAttribute("aria-selected")).toBe("true"),
    "TrendWindowSwitch-tonight": () => expect(tab("Tonight").getAttribute("aria-selected")).toBe("true"),
    "TrendWindowSwitch-weekend": () => expect(tab("Weekend").getAttribute("aria-selected")).toBe("true"),

    "OnePill-warning": () => { text("Sold out"); none("Selling fast"); none("Big groups"); none("Trending tonight"); },
    "OnePill-unconfirmed": () => { text("Unconfirmed"); none("Big groups"); none("Trending tonight"); },
    "OnePill-selling-fast": () => { text("Selling fast"); none("Big groups"); none("Trending tonight"); },
    "OnePill-good-for": () => { text("Big groups"); none("Trending tonight"); none("120+ this week"); },
    "OnePill-trend": () => { text("Trending tonight"); none("120+ this week"); },
    "OnePill-buzz": () => text("120+ this week"),
    "OnePill-none": () => { text("No pill"); none("Trending tonight"); },

    "TrendRow-signed-in": () => {
      text("3 friends are going · 6 crews booked here this week");
      expect(pillOf(rows()[0]!)?.textContent).toBe("Big groups");
      none("Trending tonight");
    },
    "TrendRow-signed-out": () => {
      // The good-for reason is the pill said again, so it is not in the line.
      text("6 crews booked here this week");
      none("Good for big groups");
      none("3 friends are going");
      expect(pillOf(rows()[0]!)?.textContent).toBe("Big groups");
    },
    "TrendRow-buzz": () => {
      expect(pillOf(rows()[0]!)?.textContent).toBe("120+ this week");
      text("40+ people are in on plans here this week · Saved by 60+ people this week");
    },
    "TrendRow-warning": () => {
      expect(pillOf(rows()[0]!)?.textContent).toBe("Sold out");
      none("9 crews booked here this week");
      none("Good for live music");
      expect(rows()[0]!.textContent).not.toContain("crews");
    },
    "TrendRow-selling-fast": () => {
      expect(pillOf(rows()[0]!)?.textContent).toBe("Selling fast");
      text("Sold out last Saturday. Get tickets early.");
    },
    "TrendRow-no-pill": () => {
      expect(pillOf(rows()[0]!)).toBeNull();
      text("In 3 city guides this week");
      text("Tamarind Yard");
    },

    "TrendList-loading": () => {
      expect(screen.getByRole("progressbar", { name: "Loading what's trending" })).toBeTruthy();
      expect(rows()).toHaveLength(0);
    },
    "TrendList-full": () => {
      expect(rows()).toHaveLength(5);
      expect(ranks()).toEqual(["1", "2", "3", "4", "5"]);
      text("3 friends are going · 6 crews booked here this week");
      none("That's all that's trending tonight.");
      expect(screen.getAllByRole("button", { name: /^Why is .* trending\?$/ })).toHaveLength(5);
    },
    "TrendList-signed-out": () => {
      expect(rows()).toHaveLength(5);
      none("3 friends are going · 6 crews booked here this week");
      text("6 crews booked here this week");
    },
    "TrendList-thin": () => {
      expect(rows()).toHaveLength(2);
      text("That's all that's trending tonight.");
      text("On tonight");
      text("Made-up list drawn by the screen.");
    },
    "TrendList-empty": () => {
      expect(rows()).toHaveLength(0);
      text("Nothing is trending in Testville yet");
      text("New this week");
      text("Made-up list drawn by the screen.");
    },
    "TrendList-error": () => {
      expect(rows()).toHaveLength(0);
      text("Couldn't load what's trending");
      button("Try again");
    },
    "TrendList-offline": () => {
      expect(screen.getByRole("status").textContent).toContain("You're offline. Showing the list saved at 6:12pm.");
      expect(rows()).toHaveLength(5);
    },

    "TrendWhySheet-ready": () => {
      dialog("Why it's trending");
      expect(screen.getAllByTestId("trend-why-reason")).toHaveLength(5);
      text("3 friends are going");
      text(TREND_WHY_FOOTER);
      text("Plansy bookings · checked 40 minutes ago");
      expect(screen.getAllByRole("link")).toHaveLength(2);
    },
    "TrendWhySheet-signed-out": () => {
      expect(screen.getAllByTestId("trend-why-reason")).toHaveLength(4);
      none("3 friends are going");
      text(TREND_WHY_FOOTER);
    },
    "TrendWhySheet-loading": () => {
      expect(screen.getByRole("progressbar", { name: "Loading Why it's trending" })).toBeTruthy();
      none(TREND_WHY_FOOTER);
    },
    "TrendWhySheet-empty": () => {
      text("No reasons to show yet.");
      text(TREND_WHY_FOOTER);
    },
    "TrendWhySheet-error": () => {
      text("Couldn't load the reasons");
      button("Try again");
    },
    "TrendWhySheet-offline": () => {
      expect(screen.getByRole("status").textContent).toContain("You're offline. Showing what was saved at 6:12pm.");
      expect(screen.getAllByTestId("trend-why-reason")).toHaveLength(4);
    },

    "GoodForPicker-none": () => {
      dialog("Good for");
      expect(screen.getAllByTestId(/^gf-tag-/)).toHaveLength(10);
      expect(screen.getAllByTestId(/^gf-tag-/).every((c) => c.getAttribute("aria-pressed") === "false")).toBe(true);
      text("212 matches right now.");
      button("Show 212 matches");
      expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
    },
    "GoodForPicker-one": () => {
      expect(button("Date night").getAttribute("aria-pressed")).toBe("true");
      text("38 matches right now.");
      button("Show 38 matches");
      button("Clear");
      expect(screen.getAllByTestId(/^gf-tag-/).some(disabled)).toBe(false);
      text("Pick up to 2.");
    },
    "GoodForPicker-two": () => {
      const chips = screen.getAllByTestId(/^gf-tag-/);
      expect(chips.filter((c) => c.getAttribute("aria-pressed") === "true").map((c) => c.textContent)).toEqual(["Date night", "Outdoor"]);
      expect(chips.filter(disabled)).toHaveLength(8);
      text("You've picked 2. Tap one to take it off.");
    },
    "GoodForPicker-one-match": () => {
      text("1 match right now.");
      button("Show 1 match");
    },
    "GoodForPicker-include-likely": () => {
      expect(screen.getByRole("switch", { name: "Include likely" }).getAttribute("aria-checked")).toBe("true");
      button("Show 54 matches");
    },
    "GoodForPicker-counting": () => {
      text("Counting matches…");
      expect(disabled(button("Counting…"))).toBe(true);
    },
    "GoodForPicker-no-match": () => {
      text("Nothing matches all of these yet.");
      button("Include likely");
      button("Ask Tilly");
      expect(disabled(button("No matches yet"))).toBe(true);
    },
    "GoodForPicker-error": () => {
      text("We couldn't count the matches.");
      button("Try again");
      expect(disabled(button("Show results"))).toBe(false);
    },

    "GoodForWhySheet-strong": () => {
      dialog("Why good for big groups?");
      expect(screen.getAllByTestId("gf-why-line")).toHaveLength(4);
      text(GOOD_FOR_WHY_FOOTER);
      expect(disabled(button("Not right"))).toBe(false);
      expect(screen.getAllByRole("link")).toHaveLength(2);
    },
    "GoodForWhySheet-fact": () => {
      dialog("Why good for late night?");
      expect(screen.getAllByTestId("gf-why-line")).toHaveLength(1);
      text("Takes groups of up to 20");
    },
    "GoodForWhySheet-likely": () => {
      dialog("Why it may suit date night?");
      text("May suit. We haven't confirmed this yet.");
    },
    "GoodForWhySheet-reported": () => {
      expect(disabled(button("Thanks. We'll check this."))).toBe(true);
      expect(screen.queryByRole("button", { name: "Not right" })).toBeNull();
    },
    "GoodForWhySheet-send-failed": () => {
      text("Couldn't send. Try again.");
      expect(disabled(button("Not right"))).toBe(false);
    },
    "GoodForWhySheet-loading": () => {
      expect(screen.getByRole("progressbar", { name: "Loading Why good for big groups?" })).toBeTruthy();
      none(GOOD_FOR_WHY_FOOTER);
    },
    "GoodForWhySheet-empty": () => {
      text("No evidence to show yet.");
      text(GOOD_FOR_WHY_FOOTER);
    },
    "GoodForWhySheet-error": () => {
      text("Couldn't load the evidence");
      button("Try again");
    },
    "GoodForWhySheet-offline": () => {
      expect(screen.getByRole("status").textContent).toContain("You're offline. Showing what was saved at 6:12pm.");
      expect(screen.getAllByTestId("gf-why-line")).toHaveLength(4);
    },
  };

  it("every story has a check", () => {
    expect(Object.keys(EXPECT).sort()).toEqual([...ids].sort());
  });

  for (const story of typed) {
    for (const theme of THEMES) {
      it(`${story.id} (${theme})`, () => {
        const { container, unmount } = show(story.id, theme);
        // The theme class is on the frame, so the same markup is drawn in light and in dark.
        expect(container.querySelector(theme === "dark" ? ".p2-dark" : ".p2")).toBeTruthy();
        EXPECT[story.id]!();
        unmount();
      });
    }
  }

  it("a pill is the kit tag: soft Cobalt (pri), amber for a warning, glass on a photo", () => {
    const tagOf = (pill: Parameters<typeof OnePillTag>[0]["pill"], onPhoto?: boolean) => {
      const { container, unmount } = render(<OnePillTag pill={pill} onPhoto={onPhoto} />);
      const cls = container.querySelector(".tag")?.className ?? "";
      unmount();
      return cls;
    };
    expect(tagOf(onePill({ trend: "tonight" }))).toContain("pri");
    expect(tagOf(onePill({ buzz: SELLING }))).toContain("pri");
    expect(tagOf(onePill({ goodFor: { text: "Big groups" } }))).toContain("pri");
    expect(tagOf(onePill({ warning: "sold-out" }))).toContain("warning");
    expect(tagOf(onePill({ trend: "tonight" }), true)).toContain("glass");
  });
});

/* ---------------- behaviour ---------------- */

describe("the parts", () => {
  it("the trend pill draws nothing for a window it does not know", () => {
    const { container } = render(<><TrendPill window={undefined} /><TrendPill window={"monday" as unknown as TrendWindow} /><OnePillTag pill={null} /><TrendLine text="  " onOpen={() => undefined} /></>);
    expect(container.innerHTML).toBe("");
  });

  it("a pill says its full sentence to a screen reader and its short words on screen", () => {
    render(<OnePillTag pill={onePill({ goodFor: { text: "Big groups" } })} />);
    expect(screen.getByRole("img", { name: "Good for big groups" }).textContent).toBe("Big groups");
  });

  it("the trend line opens the sheet with one tap", () => {
    const onOpen = vi.fn();
    render(<TrendLine text="Trending now" onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button"));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("the window switch reports the new window once and nothing when the chosen one is tapped", () => {
    const onChange = vi.fn();
    render(<TrendWindowSwitch value="now" onChange={onChange} />);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Now", "Tonight", "Weekend"]);
    fireEvent.click(screen.getByRole("tab", { name: "Now" }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("tab", { name: "Weekend" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("weekend");
  });

  it("the window switch moves with the arrow keys", () => {
    const onChange = vi.fn();
    render(<TrendWindowSwitch value="now" onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("tonight");
  });

  it("a row opens on a tap and its Why button opens the sheet, each once, and neither calls the other", () => {
    const onPress = vi.fn();
    const onWhy = vi.fn();
    render(<TrendRow rank={2} title="Lantern House" onPress={onPress} onWhy={onWhy} />);
    fireEvent.click(screen.getByRole("button", { name: "Number 2. Lantern House." }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onWhy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Why is Lantern House trending?" }));
    expect(onWhy).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("a row reads out its place, name, pill and reasons as sentences", () => {
    render(<TrendRow rank={1} title="Lantern House" meta="Rooftop grill · Westlands" goodFor={{ text: "Big groups" }} reasons={[R("trend.booked", "6 crews booked here this week")]} onPress={() => undefined} />);
    expect(screen.getByRole("button", { name: "Number 1. Lantern House. Rooftop grill, Westlands. Good for big groups. 6 crews booked here this week." })).toBeTruthy();
  });

  it("a row with a bad rank draws no number and still works", () => {
    render(<TrendRow rank={0} title="Lantern House" />);
    expect(screen.getByRole("group").getAttribute("aria-label")).toBe("Lantern House.");
    expect(document.querySelector(".tr-rank")?.textContent).toBe("");
  });

  it("a row never shows the trend pill or the trend.on_list reason: the list already says it", () => {
    render(<TrendRow rank={1} title="A" reasons={[R("trend.on_list", "Trending tonight")]} />);
    expect(screen.getByRole("group").getAttribute("aria-label")).toBe("Number 1. A.");
    expect(screen.queryByTestId("trend-row-pill")).toBeNull();
  });

  it("a row with Hours may be out of date shows that pill and keeps its trend reasons; Sold out drops them", () => {
    const reasons = [R("trend.booked", "6 crews booked here this week")];
    const { rerender } = render(<TrendRow rank={1} title="A" warning="hours-stale" reasons={reasons} />);
    expect(screen.getByTestId("trend-row-pill").textContent).toBe("Hours may be out of date");
    expect(screen.getByText("6 crews booked here this week")).toBeTruthy();
    rerender(<TrendRow rank={1} title="A" warning="sold-out" reasons={reasons} />);
    expect(screen.getByTestId("trend-row-pill").textContent).toBe("Sold out");
    expect(screen.queryByText("6 crews booked here this week")).toBeNull();
  });

  it("the list is told its state; it does not guess it from the number of rows", () => {
    const { rerender } = render(<TrendList state="full" window="now" items={TREND_SAMPLE_ROWS.slice(0, 1)} />);
    expect(screen.queryByText(/That's all that's trending/)).toBeNull();
    rerender(<TrendList state="thin" window="weekend" items={TREND_SAMPLE_ROWS.slice(0, 1)} />);
    expect(screen.getByText("That's all that's trending this weekend.")).toBeTruthy();
  });

  it("the empty list names the city it was given and no other", () => {
    render(<TrendList state="empty" window="now" />);
    expect(screen.getByText("Nothing is trending yet")).toBeTruthy();
  });

  it("Try again on an error list calls onRetry once", () => {
    const onRetry = vi.fn();
    render(<TrendList state="error" window="now" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("row taps and Why taps tell the screen which row", () => {
    const onOpen = vi.fn();
    const onWhy = vi.fn();
    render(<TrendList state="full" window="tonight" items={TREND_SAMPLE_ROWS} onOpen={onOpen} onWhy={onWhy} />);
    fireEvent.click(screen.getByRole("button", { name: /^Number 2\. Moonrise Terrace/ }));
    expect(onOpen).toHaveBeenCalledWith("moonrise");
    fireEvent.click(screen.getByRole("button", { name: "Why is Soko Night Market trending?" }));
    expect(onWhy).toHaveBeenCalledWith("soko");
  });
});

/** A picker that keeps its own choice, as a screen would, and reports every call. */
function PickerHost({ start = [], count = 12, onApply, onAskTilly, onChange }: { start?: GoodForTagKey[]; count?: number | null; onApply?: (k: GoodForTagKey[], l: boolean) => void; onAskTilly?: () => void; onChange?: (k: GoodForTagKey[]) => void }) {
  const [keys, setKeys] = useState<GoodForTagKey[]>(start);
  const [likely, setLikely] = useState(false);
  return (
    <GoodForPicker open inline value={keys} onChange={(k) => { onChange?.(k); setKeys(k); }} includeLikely={likely} onIncludeLikely={setLikely}
      matchCount={count} onApply={onApply ?? (() => undefined)} onAskTilly={onAskTilly} onClose={() => undefined} />
  );
}

describe("the good-for picker", () => {
  const chip = (label: string) => screen.getByRole("button", { name: label });

  it("a tap picks a tag and a second tap takes it off", () => {
    const onChange = vi.fn();
    render(<PickerHost onChange={onChange} />);
    fireEvent.click(chip("Late night"));
    expect(onChange).toHaveBeenLastCalledWith(["late_night"]);
    expect(chip("Late night").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(chip("Late night"));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("allows 2 and no more: a third tap changes nothing and says nothing", () => {
    const onChange = vi.fn();
    render(<PickerHost onChange={onChange} start={["date_night", "outdoor"]} />);
    fireEvent.click(chip("Families"));
    expect(onChange).not.toHaveBeenCalled();
    expect(chip("Families").getAttribute("aria-pressed")).toBe("false");
    // A tag that is on can still come off, and then another can go on.
    fireEvent.click(chip("Outdoor"));
    expect(onChange).toHaveBeenLastCalledWith(["date_night"]);
    fireEvent.click(chip("Families"));
    expect(onChange).toHaveBeenLastCalledWith(["date_night", "families"]);
  });

  it("cleans a list it is given: unknown keys, repeats and more than 2 are not drawn as chosen", () => {
    render(<PickerHost start={["outdoor", "outdoor", "nope", "families", "cheap_eats"] as GoodForTagKey[]} />);
    const on = screen.getAllByTestId(/^gf-tag-/).filter((c) => c.getAttribute("aria-pressed") === "true").map((c) => c.textContent);
    // The first two good keys, drawn in the picker's own order.
    expect(on).toEqual(["Families", "Outdoor"]);
  });

  it("the Include likely switch reports its new value", () => {
    render(<PickerHost />);
    const sw = screen.getByRole("switch", { name: "Include likely" });
    expect(sw.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(sw);
    expect(screen.getByRole("switch", { name: "Include likely" }).getAttribute("aria-checked")).toBe("true");
  });

  it("shows the match count on the button before the sheet closes, and applies with the choice", () => {
    const onApply = vi.fn();
    render(<PickerHost start={["big_groups"]} count={7} onApply={onApply} />);
    expect(screen.getByText("7 matches right now.")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Include likely" }));
    fireEvent.click(chip("Show 7 matches"));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply).toHaveBeenCalledWith(["big_groups"], true);
  });

  it("with no match it says so and offers Include likely and Ask Tilly; each does its one thing", () => {
    const onAskTilly = vi.fn();
    render(<PickerHost start={["quiet_talk"]} count={0} onAskTilly={onAskTilly} />);
    expect(screen.getByText("Nothing matches this yet.")).toBeTruthy();
    fireEvent.click(chip("Ask Tilly"));
    expect(onAskTilly).toHaveBeenCalledTimes(1);
    fireEvent.click(chip("Include likely"));
    expect(screen.getByRole("switch", { name: "Include likely" }).getAttribute("aria-checked")).toBe("true");
    // Once Include likely is on, the button is not offered again.
    expect(screen.queryByRole("button", { name: "Include likely" })).toBeNull();
  });

  it("the apply button does nothing while counting or at zero", () => {
    const onApply = vi.fn();
    const { rerender } = render(<GoodForPicker open inline value={[]} onChange={() => undefined} includeLikely={false} onIncludeLikely={() => undefined} matchCount={null} onApply={onApply} onClose={() => undefined} />);
    fireEvent.click(chip("Counting…"));
    rerender(<GoodForPicker open inline value={[]} onChange={() => undefined} includeLikely={false} onIncludeLikely={() => undefined} matchCount={0} onApply={onApply} onClose={() => undefined} />);
    fireEvent.click(chip("No matches yet"));
    expect(onApply).not.toHaveBeenCalled();
  });

  it("a count that is not a whole number is not printed", () => {
    render(<GoodForPicker open inline value={[]} onChange={() => undefined} includeLikely={false} onIncludeLikely={() => undefined} matchCount={-3} onApply={() => undefined} onClose={() => undefined} />);
    expect(screen.getByText("Counting matches…")).toBeTruthy();
    expect(screen.queryByText(/-3/)).toBeNull();
  });

  it("Clear takes every tag off in one call", () => {
    const onChange = vi.fn();
    render(<PickerHost start={["date_night", "outdoor"]} onChange={onChange} />);
    fireEvent.click(chip("Clear"));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("Try again after a failed count asks the app to count again", () => {
    const onRetryCount = vi.fn();
    render(<GoodForPicker open inline value={["outdoor"]} onChange={() => undefined} includeLikely={false} onIncludeLikely={() => undefined} countError onRetryCount={onRetryCount} onApply={() => undefined} onClose={() => undefined} />);
    fireEvent.click(chip("Try again"));
    expect(onRetryCount).toHaveBeenCalledTimes(1);
  });

  it("closed, it draws nothing", () => {
    const { container } = render(<GoodForPicker open={false} value={[]} onChange={() => undefined} includeLikely={false} onIncludeLikely={() => undefined} matchCount={3} onApply={() => undefined} onClose={() => undefined} />);
    expect(container.innerHTML).toBe("");
  });

  it("Esc closes the sheet", () => {
    const onClose = vi.fn();
    render(<GoodForPicker open inline value={[]} onChange={() => undefined} includeLikely={false} onIncludeLikely={() => undefined} matchCount={3} onApply={() => undefined} onClose={onClose} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("the two why sheets", () => {
  it("a link opens only when it is a web link, in a new tab, without sending the page address on", () => {
    const reasons: TrendWhyReason[] = [
      { code: "trend.booked", text: "A", source: "S1", href: "https://ok.example.test/a" },
      { code: "trend.saved", text: "B", source: "S2", href: "javascript:alert(1)" },
      { code: "trend.going", text: "C", source: "S3", href: "data:text/html,x" },
      { code: "trend.press", text: "D", source: "S4", href: "/relative" },
      { code: "trend.rising", text: "E", source: "S5", href: "https://a.example.test/has space" },
    ];
    render(<TrendWhySheet open inline reasons={reasons} onClose={() => undefined} />);
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]!.getAttribute("href")).toBe("https://ok.example.test/a");
    expect(links[0]!.getAttribute("target")).toBe("_blank");
    expect(links[0]!.getAttribute("rel")).toContain("noopener");
    expect(links[0]!.textContent).toContain("Open source: S1 (opens in a new tab)");
    expect(screen.getByText("S2")).toBeTruthy();
  });

  it("a reason with no source draws only its sentence", () => {
    render(<TrendWhySheet open inline reasons={[{ code: "trend.booked", text: "6 crews booked here this week" }]} onClose={() => undefined} />);
    expect(screen.getAllByTestId("trend-why-reason")).toHaveLength(1);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("the footers are the exact words of the plan", () => {
    expect(TREND_WHY_FOOTER).toBe("Counted from real saves, plans, bookings and public posts in the last 7 days. Venues cannot pay for this.");
    expect(GOOD_FOR_WHY_FOOTER).toBe("Counted from Takes, plans and public facts. Venues cannot pay for this.");
  });

  it("the sheet keeps the order it was given", () => {
    render(<TrendWhySheet open inline reasons={[{ code: "trend.saved", text: "Second in the plan" }, { code: "trend.booked", text: "First in the plan" }]} onClose={() => undefined} />);
    expect(screen.getAllByTestId("trend-why-reason").map((r) => r.firstElementChild?.textContent)).toEqual(["Second in the plan", "First in the plan"]);
  });

  it("Done closes the sheet", () => {
    const onClose = vi.fn();
    render(<TrendWhySheet open inline reasons={[]} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Not right sends once, however many times it is tapped, and then greys out", () => {
    const onNotRight = vi.fn();
    render(<GoodForWhySheet open inline tag="big_groups" lines={[{ text: "14 Takes say so" }]} onNotRight={onNotRight} onClose={() => undefined} />);
    const btn = screen.getByRole("button", { name: "Not right" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    fireEvent.click(screen.getByRole("button", { name: "Thanks. We'll check this." }));
    expect(onNotRight).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Not right" })).toBeNull();
  });

  it("a failed send leaves Not right usable, says so, and a second tap sends exactly once", () => {
    const onNotRight = vi.fn();
    const sheet = (reportState: "idle" | "sending" | "sent" | "failed") => (
      <GoodForWhySheet open inline tag="big_groups" lines={[{ text: "14 Takes say so" }]} reportState={reportState} onNotRight={onNotRight} onClose={() => undefined} />
    );
    const { rerender } = render(sheet("idle"));
    fireEvent.click(screen.getByRole("button", { name: "Not right" }));
    expect(onNotRight).toHaveBeenCalledTimes(1);
    rerender(sheet("sending"));
    fireEvent.click(screen.getByRole("button", { name: "Sending…" }));
    expect(onNotRight).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Thanks. We'll check this.")).toBeNull();
    rerender(sheet("failed"));
    expect(screen.getByText("Couldn't send. Try again.")).toBeTruthy();
    const again = screen.getByRole("button", { name: "Not right" });
    expect(disabledOf(again)).toBe(false);
    fireEvent.click(again);
    fireEvent.click(again);
    expect(onNotRight).toHaveBeenCalledTimes(2);
    rerender(sheet("sent"));
    expect(screen.getByRole("button", { name: "Thanks. We'll check this." })).toBeTruthy();
    expect(screen.queryByText("Couldn't send. Try again.")).toBeNull();
  });

  it("a Likely sheet is titled \"Why it may suit {tag}?\" and never says good for", () => {
    const { container } = render(<GoodForWhySheet open inline tag="quiet_talk" level="likely" lines={[{ text: "A line" }]} onNotRight={() => undefined} onClose={() => undefined} />);
    expect(screen.getByRole("dialog", { name: "Why it may suit quiet talk?" })).toBeTruthy();
    expect((container.textContent ?? "").toLowerCase()).not.toContain("good for");
  });

  it("doc 21 worked example T1 (signed out, Tonight): one reason per group gives the booked-out line, then the hours", () => {
    const rs = [
      R("trend.booked_out", "Booked out last Saturday. Book ahead."),
      R("trend.booked", "6 crews booked here this week"),
      R("trend.going", "20+ people are in on plans here this week"),
      R("friends.going", "2 friends are going"),
      R("time.open_till", "Open till 03:00"),
    ];
    const out = (o: Parameters<typeof lineReasons>[1]) => lineReasons(rs, { trendTab: true, ...o }).map((r) => r.text);
    expect(out({})).toEqual(["Booked out last Saturday. Book ahead.", "Open till 03:00"]);
    expect(out({ personalised: true, shared: false })).toEqual(["Booked out last Saturday. Book ahead.", "2 friends are going"]);
    // An unknown code is its own group; with no other group, a second reason of one group may fill the line.
    expect(lineReasons([R("trend.booked", "a"), R("trend.going", "b")], {}).map((r) => r.text)).toEqual(["a", "b"]);
  });

  it("Not right is greyed from the start when this person has already reported", () => {
    const onNotRight = vi.fn();
    render(<GoodForWhySheet open inline tag="outdoor" reported onNotRight={onNotRight} onClose={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: "Thanks. We'll check this." }));
    expect(onNotRight).not.toHaveBeenCalled();
  });

  it("with no onNotRight there is no button, and an unknown tag draws nothing", () => {
    const { container, rerender } = render(<GoodForWhySheet open inline tag="outdoor" lines={[{ text: "x" }]} onClose={() => undefined} />);
    expect(screen.queryByRole("button", { name: "Not right" })).toBeNull();
    rerender(<GoodForWhySheet open inline tag={"nope" as GoodForTagKey} onNotRight={() => undefined} onClose={() => undefined} />);
    expect(container.innerHTML).toBe("");
  });

  it("a blank evidence line is not drawn", () => {
    render(<GoodForWhySheet open inline tag="outdoor" lines={[{ text: "  " }, { text: "6 groups of 8 or more went" }]} onClose={() => undefined} />);
    expect(screen.getAllByTestId("gf-why-line")).toHaveLength(1);
  });
});

/* ---------------- tap size, tokens, and the two kits ---------------- */

const css = read(pkg, "src/v2/v2.css");
const BLOCK_MARK = "/* ---------- trending and good-for parts";
const blockStart = css.indexOf(BLOCK_MARK);
const block = css.slice(blockStart, css.indexOf("\n/* ----------", blockStart + BLOCK_MARK.length));
const blockRules = parseRules(block);
const rule = (selector: string) => Object.assign({}, ...blockRules.filter((r) => r.selectors.includes(selector)).map((r) => r.decl)) as Record<string, string>;

describe("tap size", () => {
  it("the row's main button, its Why button, the trend line and the source link are at least 44 by 44", () => {
    for (const sel of [".tr-main", ".tr-why", ".tr-line", ".gp-link"]) {
      const d = rule(sel);
      expect(px(d["min-height"]), `${sel} min-height`).toBeGreaterThanOrEqual(44);
      expect(px(d["min-width"]), `${sel} min-width`).toBeGreaterThanOrEqual(44);
    }
    for (const sel of [".tr-why"]) {
      expect(px(rule(sel).width)).toBeGreaterThanOrEqual(44);
      expect(px(rule(sel).height)).toBeGreaterThanOrEqual(44);
    }
  });

  it("every control in every story is one of the kit's own sized controls or one of these four", () => {
    const known = [".tr-main", ".tr-why", ".tr-line", ".gp-link", ".chip", ".btn", ".sw-row", ".offline .retry", ".scrim-btn", ".gb", ".tl-prompt"];
    // The segmented control's buttons are tabs inside .seg.
    for (const story of typed) {
      const { container, unmount } = show(story.id);
      for (const el of container.querySelectorAll<HTMLElement>("button, a[href]")) {
        const ok = known.some((sel) => el.matches(sel)) || el.closest(".seg") !== null;
        expect(ok, `${story.id}: ${el.className || el.tagName} "${el.getAttribute("aria-label") ?? el.textContent}"`).toBe(true);
      }
      unmount();
    }
  });
});

describe("the kit's own rules", () => {
  const files = ["trend.tsx", "goodForSheets.tsx", "trendRules.ts", "trendStories.tsx"];

  it("no part file or style types a colour, a font size or a radius number: everything comes from the tokens", () => {
    for (const f of files) expect(NOT_TOKENS.test(read(pkg, "src/v2", f)), f).toBe(false);
    expect(blockStart).toBeGreaterThan(0);
    expect(NOT_TOKENS.test(block)).toBe(false);
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });

  it("every class in the style block starts .tr- or .gp-, and nothing else in v2.css uses them", () => {
    expect(blockRules.length).toBeGreaterThan(15);
    for (const r of blockRules) {
      for (const sel of r.selectors) expect(/\.(tr|gp)-[a-z-]+/.test(sel), sel).toBe(true);
    }
    expect(css.slice(0, blockStart)).not.toMatch(/\.(tr|gp)-/);
    expect(css.slice(blockStart + block.length)).not.toMatch(/\.(tr|gp)-/);
  });

  it("no part file names a city", () => {
    for (const f of files) expect(read(pkg, "src/v2", f), f).not.toMatch(/nairobi/i);
  });

  it("the rules file is the same, byte for byte, in both kits", () => {
    expect(read(pkg, "src/v2/trendRules.ts")).toBe(read(native, "src/v2/trendRules.ts"));
  });

  it("both kits export the same names from the same four files", () => {
    const names = (src: string) => [...src.matchAll(/^export \{([^}]*)\} from "\.\/(trendRules|trend|goodForSheets|trendStories)";/gms)].flatMap((m) => m[1]!.split(",").map((n) => n.trim().replace(/^type /, "")).filter(Boolean)).sort();
    expect(names(read(pkg, "src/v2/index.ts"))).toEqual(names(read(native, "src/v2/index.ts")));
    expect(names(read(pkg, "src/v2/index.ts")).length).toBeGreaterThan(40);
  });

  it("the parts take the same props in both kits", () => {
    for (const [file, types] of [
      ["trend.tsx", ["OnePillTagProps", "TrendPillProps", "TrendLineProps", "TrendWindowSwitchProps", "TrendRowProps", "TrendListProps"]],
      ["goodForSheets.tsx", ["GoodForPickerProps", "TrendWhySheetProps", "GoodForWhySheetProps"]],
    ] as const) {
      for (const type of types) {
        expect(propNames(read(pkg, "src/v2", file), type), type).toEqual(propNames(read(native, "src/v2", file), type));
      }
    }
  });

  it("the stories are the same in both kits", () => {
    const storyIds = (src: string) => [...src.matchAll(/^\s*s\("([A-Za-z]+)", "([a-z-]+)"/gm)].map((m) => `${m[1]}-${m[2]}`);
    expect(storyIds(read(pkg, "src/v2/trendStories.tsx"))).toEqual(storyIds(read(native, "src/v2/trendStories.tsx")));
    expect(storyIds(read(pkg, "src/v2/trendStories.tsx"))).toEqual(ids);
  });

  it("the new parts are all exported from the v2 index", () => {
    for (const name of ["TrendPill", "TrendLine", "TrendWindowSwitch", "TrendRow", "TrendList", "OnePillTag", "GoodForPicker", "TrendWhySheet", "GoodForWhySheet", "onePill", "trendStories"]) {
      expect((v2 as Record<string, unknown>)[name], name).toBeTruthy();
    }
  });
});
