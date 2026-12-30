// The Explore card (row pui03): one test per "Done when" line of the brief. Fixtures are made up.
// The card renders through react-native-web in jsdom, as the other kit tests do.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { Image } from "react-native";
import * as kit from "../src/v2";
import { ExploreCard, MAX_CARD_REASONS, ThemeProvider, cardReasons, cardTag, exploreCardStories, themeColors, tokens, type ExploreCardProps, type ExploreCardWarning, type ExploreReason } from "../src/v2";
import { StoryFrame } from "../src/v2/stories";
import { composite, contrast, parseHex } from "../src/a11y/contrast";

const pkg = resolve(import.meta.dirname, "..");
const read = (...p: string[]) => readFileSync(resolve(pkg, ...p), "utf8");
const THEMES = ["light", "dark"] as const;
const KINDS = ["place", "event", "thing"] as const;
const STATES = ["normal", "warning", "unconfirmed", "buzz", "no-photo", "hidden"] as const;

const WARNINGS: Record<ExploreCardWarning, string> = {
  "sold-out": "Sold out",
  cancelled: "Cancelled",
  "not-rechecked": "Not re-checked yet",
  "hours-stale": "Hours may be out of date",
};
const BUZZ = { pill: "Selling fast", spoken: "Selling fast: the ticket site shows few tickets left." };
const OWN = { shared: false, personalised: true } as const;
const OWN_LOC = { shared: false, personalised: true, locationOn: true } as const;
/** Every audience that must not see a personal line. */
const CLOSED: Array<[string, { shared?: boolean; personalised?: boolean }]> = [
  ["shared", { shared: true, personalised: true }],
  ["shared left out", { personalised: true }],
  ["personalisation off", { shared: false, personalised: false }],
  ["personalisation left out", { shared: false }],
  ["both left out", {}],
];
const base: ExploreCardProps = { kind: "place", title: "Lantern House", meta: "Rooftop grill · Westlands · KSh 1,800 a head", photo: "https://photos.example/lantern.jpg" };

const draw = (props: Partial<ExploreCardProps> = {}, theme: "light" | "dark" = "light") =>
  render(<ThemeProvider theme={theme}><ExploreCard {...base} onPress={() => undefined} {...props} /></ThemeProvider>);
const part = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-testid="xc-${name}"]`);
const card = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-testid="xc"]')!;
const tags = (c: HTMLElement) => [...c.querySelectorAll('[data-testid="xc-tag"]')];
/** The card's main part: its button, or the labelled group when the card cannot be opened. */
const main = (c: HTMLElement) => card(c).firstElementChild as HTMLElement;
const label = (c: HTMLElement) => main(c).getAttribute("aria-label") ?? "";
/** The action row's buttons, by name (everything but the card's own button). */
const actionNames = (c: HTMLElement) => [...card(c).querySelectorAll('[role="button"]')].filter((b) => b !== main(c)).map((b) => b.getAttribute("aria-label"));
const openMenu = () => fireEvent.click(screen.getByRole("button", { name: "More" }));
const rowNames = () => [...screen.getByRole("dialog").querySelectorAll('[role="listitem"] [role="button"]')].map((r) => r.textContent);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("stories", () => {
  it("there is a story for each kind in each state, plus loading and the open menu", () => {
    const want = [...KINDS.flatMap((k) => STATES.map((s) => `ExploreCard-${k}-${s}`)), "ExploreCard-place-loading", "ExploreCard-place-menu"];
    expect(want).toHaveLength(20);
    expect(exploreCardStories.map((s) => s.id)).toEqual(want);
  });

  for (const story of exploreCardStories) {
    for (const theme of THEMES) {
      it(`${story.id} (${theme})`, () => {
        const { container } = render(<StoryFrame story={story} theme={theme} />);
        expect(card(container)).toBeTruthy();
        expect(tags(container).length).toBeLessThanOrEqual(1);
        expect(container.innerHTML).toMatchSnapshot();
      });
    }
  }
});

describe("one tag", () => {
  const cases: Array<{ warning?: ExploreCardWarning; unconfirmed: boolean; buzz: boolean; isNew: boolean }> = [];
  for (const unconfirmed of [false, true]) for (const buzz of [false, true]) for (const isNew of [false, true]) {
    cases.push({ unconfirmed, buzz, isNew });
    for (const warning of Object.keys(WARNINGS) as ExploreCardWarning[]) cases.push({ warning, unconfirmed, buzz, isNew });
  }

  it("covers all 16 on/off mixes, and each of the four warnings", () => {
    expect(cases).toHaveLength(8 + 8 * 4);
  });

  for (const c of cases) {
    const want = c.warning ? WARNINGS[c.warning] : c.unconfirmed ? "Unconfirmed" : c.buzz ? BUZZ.pill : c.isNew ? "New this week" : null;
    it(`warning ${c.warning ?? "off"}, unconfirmed ${c.unconfirmed}, buzz ${c.buzz}, new ${c.isNew}: ${want ?? "no tag"}`, () => {
      const props = { warning: c.warning, unconfirmed: c.unconfirmed, buzz: c.buzz ? BUZZ : null, isNew: c.isNew };
      const tag = cardTag(props);
      expect(tag?.text ?? null).toBe(want);
      const { container } = draw(props);
      expect(tags(container).map((t) => t.textContent)).toEqual(want ? [want] : []);
    });
  }

  it("names the kind of tag, and speaks the buzz with its own sentence", () => {
    expect(cardTag({ warning: "cancelled", buzz: BUZZ })).toEqual({ kind: "warning", text: "Cancelled", spoken: "Cancelled" });
    expect(cardTag({ unconfirmed: true, isNew: true })?.kind).toBe("unconfirmed");
    expect(cardTag({ buzz: BUZZ, isNew: true })).toEqual({ kind: "buzz", text: BUZZ.pill, spoken: BUZZ.spoken });
    expect(cardTag({ isNew: true })?.kind).toBe("new");
    expect(cardTag({})).toBeNull();
    expect(cardTag({ buzz: { pill: "  ", spoken: "" }, isNew: true })?.kind).toBe("new");
  });

  it("a warning this build has no words for still hides the buzz", () => {
    for (const odd of ["closed-down", "constructor", "toString"]) {
      expect(cardTag({ warning: odd as ExploreCardWarning, buzz: BUZZ })?.kind).toBe("warning");
      expect(cardTag({ warning: odd as ExploreCardWarning, buzz: BUZZ, unconfirmed: true })?.text).not.toBe(BUZZ.pill);
    }
  });
});

describe("warning hides buzz", () => {
  for (const warning of Object.keys(WARNINGS) as ExploreCardWarning[]) {
    for (const theme of THEMES) {
      it(`${warning} (${theme}): the buzz words are nowhere in the card or its label`, () => {
        const { container } = draw({ warning, buzz: BUZZ, isNew: true, onWhy: () => undefined }, theme);
        expect(container.innerHTML).not.toContain("Selling fast");
        expect(container.innerHTML).not.toContain("ticket site");
        expect(label(container)).toContain(`${WARNINGS[warning]}.`);
        expect(tags(container).map((t) => t.textContent)).toEqual([WARNINGS[warning]]);
      });
    }
  }
});

describe("two reasons", () => {
  const five: ExploreReason[] = ["Open till 23:00", "Has a rooftop", "Live music tonight", "Takes cards", "Step-free"].map((text, i) => ({ code: ["time.open_till", "fresh.venue", "time.on_now", "time.takes", "kids.ok"][i]!, text }));
  for (const [given, drawn] of [[0, 0], [1, 1], [2, 2], [5, 2]] as const) {
    it(`with ${given} reasons the card draws ${drawn}`, () => {
      const reasons = five.slice(0, given);
      expect(cardReasons(reasons, OWN)).toHaveLength(drawn);
      const { container } = draw({ reasons });
      const line = part(container, "reasons");
      expect(line ? line.textContent!.split(" · ") : []).toEqual(five.slice(0, drawn).map((r) => r.text));
      const all = container.innerHTML + label(container);
      for (const [i, r] of five.entries()) expect(all.includes(r.text)).toBe(i < drawn);
    });
  }

  it("the limit is the model's MAX_CARD_REASONS", () => {
    expect(MAX_CARD_REASONS).toBe(2);
  });
});

describe("reasons fail closed", () => {
  const personal: ExploreReason[] = [
    { code: "friends.going", text: "2 friends are going" },
    { code: "taste.matches", text: "Matches your taste for grills" },
    { code: "distance.minutes", text: "12 minutes from you" },
    { text: "Wanjiru went last week" },
    { code: "  ", text: "Near your office" },
    { code: "Friends.Going", text: "Kamau is going" },
    { code: "fact.friendly", text: "You saved this", personal: true },
  ];
  const open: ExploreReason = { code: "time.open_till", text: "Open till 23:00" };
  const sensitive: ExploreReason[] = [
    { code: "fact.halal", text: "Halal kitchen", sensitive: true },
    { code: "taste.diet", text: "Fits your diet", sensitive: true, personal: true },
  ];

  for (const [name, audience] of CLOSED) {
    it(`${name}: no personal reason is drawn, flagged or not`, () => {
      for (const r of personal) {
        expect(cardReasons([r, open], audience)).toEqual([open]);
        const { container, unmount } = draw({ reasons: [r, open], ...audience });
        expect(container.innerHTML).not.toContain(r.text);
        expect(label(container)).not.toContain(r.text);
        expect(part(container, "reasons")?.textContent).toBe(open.text);
        unmount();
      }
    });
  }

  it("your own screen with personalisation on shows them (still at most two)", () => {
    expect(cardReasons(personal, OWN).map((r) => r.text)).toEqual(["2 friends are going", "Matches your taste for grills"]);
    const { container } = draw({ reasons: [personal[0]!, open], ...OWN });
    expect(part(container, "reasons")?.textContent).toBe("2 friends are going · Open till 23:00");
  });

  it("a sensitive reason is never drawn, on any screen", () => {
    for (const audience of [OWN, ...CLOSED.map(([, a]) => a)]) {
      expect(cardReasons([...sensitive, open], audience)).toEqual([open]);
      const { container, unmount } = draw({ reasons: [...sensitive, open], ...audience });
      for (const r of sensitive) expect(container.innerHTML + label(container)).not.toContain(r.text);
      unmount();
    }
  });

  it("leaves the given reasons untouched, and skips empty ones", () => {
    const given = [{ code: "friends.going", text: "2 friends are going" }, { code: "fact.x", text: "  " }];
    const copy = JSON.parse(JSON.stringify(given));
    expect(cardReasons(given, OWN)).toHaveLength(1);
    expect(given).toEqual(copy);
    expect(cardReasons(undefined)).toEqual([]);
  });
});

describe("distance reason follows location, not personalisation", () => {
  const dist: ExploreReason = { code: "distance.minutes", text: "12 minutes from you" };
  const open: ExploreReason = { code: "time.open_till", text: "Open till 23:00" };
  const drawn = (audience: Partial<ExploreCardProps>) => {
    const { container, unmount } = draw({ reasons: [dist, open], ...audience });
    const all = container.innerHTML + label(container);
    unmount();
    return all.includes(dist.text);
  };

  it("shows with not shared and location on, also with personalisation off or left out", () => {
    for (const personalised of [false, true, undefined]) {
      const audience = { shared: false, personalised, locationOn: true };
      expect(cardReasons([dist, open], audience)).toEqual([dist, open]);
      expect(drawn(audience)).toBe(true);
    }
  });

  it("is hidden with location off or left out, even with personalisation on", () => {
    for (const audience of [{ shared: false, personalised: true, locationOn: false }, { shared: false, personalised: true }, { shared: false }, {}]) {
      expect(cardReasons([dist, open], audience)).toEqual([open]);
      expect(drawn(audience)).toBe(false);
    }
  });

  it("is hidden on a shared screen, with location on", () => {
    for (const audience of [{ shared: true, personalised: true, locationOn: true }, { personalised: true, locationOn: true }, { locationOn: true }]) {
      expect(cardReasons([dist, open], audience)).toEqual([open]);
      expect(drawn(audience)).toBe(false);
    }
  });

  it("odd-case and padded distance codes are hidden with location off, shown only as the location rule allows", () => {
    for (const code of ["Distance.Minutes", " distance.minutes ", "DISTANCE.MINUTES", "\tdistance.minutes\n"]) {
      const r = { code, text: "12 minutes from you" };
      for (const audience of [{ shared: false, personalised: true, locationOn: false }, { shared: false, personalised: true }, { shared: true, personalised: true, locationOn: true }]) {
        expect(cardReasons([r, open], audience), code).toEqual([open]);
      }
      expect(cardReasons([r, open], { shared: false, personalised: false, locationOn: true }), code).toEqual([r, open]);
    }
  });
});

describe("social line", () => {
  const friends = { people: [{ name: "Kamau" }, { name: "Nia" }], text: "Kamau and Nia going", personal: true };
  const rating = { rating: 4.6, source: "Plansy", count: 58 };

  for (const [name, audience] of CLOSED) {
    it(`${name}: the personal line and its faces are not drawn; a rating is`, () => {
      const a = draw({ social: friends, ...audience });
      expect(part(a.container, "social")).toBeNull();
      expect(a.container.innerHTML + label(a.container)).not.toMatch(/Kamau|Nia/);
      a.unmount();
      // Faces with the flag left out count as personal too.
      const b = draw({ social: { people: friends.people, text: friends.text }, ...audience });
      expect(b.container.innerHTML).not.toMatch(/Kamau|Nia/);
      b.unmount();
      const c = draw({ social: rating, ...audience });
      expect(part(c.container, "social")?.textContent).toBe("4.6 Plansy (58)");
    });
  }

  it("your own screen with personalisation on shows the faces and the line", () => {
    const { container } = draw({ social: friends, ...OWN });
    const line = part(container, "social")!;
    expect(line.textContent).toContain("Kamau and Nia going");
    expect(line.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe("Kamau, Nia");
    expect(label(container)).toContain("Kamau and Nia going.");
  });

  it("a line about nobody shows on a shared screen", () => {
    const { container } = draw({ social: { publicText: "Hosted by the venue" }, shared: true });
    expect(part(container, "social")?.textContent).toBe("Hosted by the venue");
  });

  it("a rating reads star, 4.6 Plansy (58), with tabular numbers", () => {
    const { container } = draw({ social: rating });
    const line = part(container, "social")!;
    expect(line.querySelector("svg")).toBeTruthy();
    expect(line.textContent).toBe("4.6 Plansy (58)");
    expect(line.innerHTML).toContain("tabular-nums");
    expect(label(container)).toContain("Rated 4.6 out of 5 on Plansy, 58 ratings.");
  });

  it("counts are rounded down and never zero; a broken rating is not drawn", () => {
    const text = (social: ExploreCardProps["social"]) => {
      const { container, unmount } = draw({ social });
      const t = part(container, "social")?.textContent ?? null;
      unmount();
      return t;
    };
    expect(text({ rating: 4.5, source: "Google", count: 860 })).toBe("4.5 Google (860)");
    expect(text({ rating: 4.5, source: "Google", count: 1290 })).toBe("4.5 Google (1.2k)");
    expect(text({ rating: 5, source: "Google", count: 0 })).toBeNull();
    expect(text({ rating: Number.NaN, source: "Google", count: 3 })).toBeNull();
    expect(text({ rating: 7, source: "Google", count: 3 })).toBeNull();
    expect(text({ rating: 4, source: " ", count: 3 })).toBeNull();
  });
});

describe("actions", () => {
  const own = { place: "Book", event: "Get tickets", thing: "Directions" } as const;
  for (const kind of KINDS) {
    it(`${kind}: ${own[kind]}, Plan this and Save, and no other kind's action`, () => {
      const calls = { onPress: vi.fn(), onBook: vi.fn(), onTickets: vi.fn(), onDirections: vi.fn(), onPlanThis: vi.fn(), onSave: vi.fn() };
      const { container } = draw({ kind, ...calls });
      expect(actionNames(container)).toEqual([own[kind], "Plan this", "Save"]);
      const mine = kind === "place" ? calls.onBook : kind === "event" ? calls.onTickets : calls.onDirections;
      for (const [name, fn] of [[own[kind], mine], ["Plan this", calls.onPlanThis], ["Save", calls.onSave]] as const) {
        fireEvent.click(screen.getByRole("button", { name }));
        expect(fn).toHaveBeenCalledTimes(1);
      }
      for (const fn of [calls.onBook, calls.onTickets, calls.onDirections]) expect(fn).toHaveBeenCalledTimes(fn === mine ? 1 : 0);
      expect(calls.onPress).not.toHaveBeenCalled();
      fireEvent.click(main(container));
      expect(calls.onPress).toHaveBeenCalledTimes(1);
    });

    it(`${kind}: a missing callback draws no button`, () => {
      const { container } = draw({ kind, onSave: () => undefined });
      expect(actionNames(container)).toEqual(["Save"]);
    });
  }

  it("with no action and no menu callback there is no action row", () => {
    const { container } = draw();
    expect(card(container).children).toHaveLength(1);
    expect(container.querySelectorAll('[role="button"]')).toHaveLength(1);
  });

  it("Save says whether the item is saved", () => {
    const a = draw({ onSave: () => undefined, saved: true, onBook: () => undefined });
    expect(screen.getByRole("button", { name: "Save" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("button", { name: "Book" }).hasAttribute("aria-selected")).toBe(false);
    a.unmount();
    draw({ onSave: () => undefined });
    expect(screen.getByRole("button", { name: "Save" }).getAttribute("aria-selected")).toBe("false");
  });

  it("a card with no onPress is a labelled group, not a button", () => {
    const { container } = draw({ onPress: undefined, onSave: () => undefined });
    expect(main(container).getAttribute("role")).toBe("group");
    expect(label(container)).toContain("Lantern House.");
  });
});

describe("menu", () => {
  const all = () => ({ onWhy: vi.fn(), onNotForMe: vi.fn(), onShare: vi.fn(), onReport: vi.fn(), onPress: vi.fn() });

  it("opens from More and lists Why this?, Not for me, Share, Report a problem", () => {
    const calls = all();
    draw(calls);
    expect(screen.queryByRole("dialog")).toBeNull();
    openMenu();
    expect(screen.getByRole("dialog", { name: "Lantern House" })).toBeTruthy();
    expect(rowNames()).toEqual(["Why this?", "Not for me", "Share", "Report a problem"]);
    expect(calls.onPress).not.toHaveBeenCalled();
  });

  it("a long press opens the menu, with or without onPress (plmn17 fix1 #10)", () => {
    for (const onPress of [vi.fn(), undefined]) {
      vi.useFakeTimers();
      try {
        const { container, unmount } = draw({ onWhy: vi.fn(), onPress, menuInline: false });
        const target = main(container);
        expect(screen.queryByRole("dialog")).toBeNull();
        act(() => {
          fireEvent.mouseDown(target);
          fireEvent.pointerDown(target);
          vi.advanceTimersByTime(1000);
        });
        expect(screen.queryByRole("dialog")).not.toBeNull();
        unmount();
      } finally {
        vi.useRealTimers();
      }
    }
  });

  it("Why this? only calls onWhy, once, and closes the menu", () => {
    const calls = all();
    draw({ ...calls, menuInline: false });
    openMenu();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Why this?" }));
    expect(calls.onWhy).toHaveBeenCalledTimes(1);
    for (const fn of [calls.onNotForMe, calls.onShare, calls.onReport, calls.onPress]) expect(fn).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Share and Report a problem call their callbacks once", () => {
    const calls = all();
    draw(calls);
    for (const [name, fn] of [["Share", calls.onShare], ["Report a problem", calls.onReport]] as const) {
      openMenu();
      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name }));
      expect(fn).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("dialog")).toBeNull();
    }
  });

  it("a row with no callback is not drawn; with none there is no More button", () => {
    const a = draw({ onWhy: () => undefined, onReport: () => undefined });
    openMenu();
    expect(rowNames()).toEqual(["Why this?", "Report a problem"]);
    a.unmount();
    draw({ onSave: () => undefined });
    expect(screen.queryByRole("button", { name: "More" })).toBeNull();
  });

  it("the open-menu story draws the sheet in place", () => {
    const story = exploreCardStories.find((s) => s.id === "ExploreCard-place-menu")!;
    const { container } = render(<StoryFrame story={story} theme="light" />);
    expect(within(container).getByRole("dialog", { name: "Lantern House" })).toBeTruthy();
    expect(rowNames()).toEqual(["Why this?", "Not for me", "Share", "Report a problem"]);
  });
});

describe("not for me", () => {
  const hide = (props: Partial<ExploreCardProps>) => {
    vi.useFakeTimers();
    const view = draw({ onBook: () => undefined, ...props });
    openMenu();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Not for me" }));
    return view;
  };

  it("collapses the card in place to one row: Hidden. Undo", () => {
    const onNotForMe = vi.fn();
    const { container } = hide({ onNotForMe });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(card(container).textContent).toBe("Hidden.Undo");
    expect(card(container).getAttribute("role")).toBe("status");
    expect(container.querySelectorAll('[role="button"]')).toHaveLength(1);
    expect(onNotForMe).not.toHaveBeenCalled();
  });

  it("Undo within 5 seconds restores the card, calls onUndo and never calls onNotForMe", () => {
    const onNotForMe = vi.fn(), onUndo = vi.fn();
    const { container, unmount } = hide({ onNotForMe, onUndo });
    act(() => { vi.advanceTimersByTime(4999); });
    expect(onNotForMe).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Undo/ }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(label(container)).toContain("Lantern House.");
    expect(screen.getByRole("button", { name: "Book" })).toBeTruthy();
    expect(container.textContent).not.toContain("Hidden.");
    act(() => { vi.advanceTimersByTime(60_000); });
    unmount();
    expect(onNotForMe).not.toHaveBeenCalled();
  });

  it("with no Undo, onNotForMe is called once when the 5 seconds end", () => {
    const onNotForMe = vi.fn(), onUndo = vi.fn();
    const { container, unmount } = hide({ onNotForMe, onUndo });
    act(() => { vi.advanceTimersByTime(4999); });
    expect(onNotForMe).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onNotForMe).toHaveBeenCalledTimes(1);
    // The row stays, without Undo, until the screen drops the card.
    expect(card(container).textContent).toBe("Hidden.");
    expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull();
    act(() => { vi.advanceTimersByTime(60_000); });
    unmount();
    expect(onNotForMe).toHaveBeenCalledTimes(1);
    expect(onUndo).not.toHaveBeenCalled();
  });

  it("a card can be hidden again after Undo, and the second time counts its own 5 seconds", () => {
    const onNotForMe = vi.fn();
    hide({ onNotForMe });
    act(() => { vi.advanceTimersByTime(3000); });
    fireEvent.click(screen.getByRole("button", { name: /^Undo/ }));
    openMenu();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Not for me" }));
    act(() => { vi.advanceTimersByTime(4999); });
    expect(onNotForMe).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onNotForMe).toHaveBeenCalledTimes(1);
  });

  it("if the card leaves the screen during the 5 seconds, the choice stands: onNotForMe is called once", () => {
    const onNotForMe = vi.fn();
    const { unmount } = hide({ onNotForMe });
    act(() => { vi.advanceTimersByTime(1000); });
    unmount();
    expect(onNotForMe).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(onNotForMe).toHaveBeenCalledTimes(1);
  });

  it("the latest callbacks are the ones called", () => {
    const first = vi.fn(), second = vi.fn();
    const view = hide({ onNotForMe: first });
    view.rerender(<ThemeProvider theme="light"><ExploreCard {...base} onNotForMe={second} /></ThemeProvider>);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("hidden draws the collapsed row; its Undo calls onUndo", () => {
    const onUndo = vi.fn(), onNotForMe = vi.fn();
    const { container } = draw({ hidden: true, onUndo, onNotForMe });
    expect(card(container).textContent).toBe("Hidden.Undo");
    fireEvent.click(screen.getByRole("button", { name: "Undo, show Lantern House again" }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onNotForMe).not.toHaveBeenCalled();
  });
});

describe("photo and loading", () => {
  it("no photo draws the No photo yet tile", () => {
    const { container } = draw({ photo: null });
    expect(within(main(container)).getByText("No photo yet")).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();
  });

  it("a photo that fails to load falls back to the same tile, and a new photo gets its own try", () => {
    const { container, rerender } = draw();
    fireEvent.error(container.querySelector("img")!);
    expect(screen.getByText("No photo yet")).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();
    rerender(<ThemeProvider theme="light"><ExploreCard {...base} photo="https://example.com/other.jpg" /></ThemeProvider>);
    expect(container.querySelector("img")!.getAttribute("src")).toBe("https://example.com/other.jpg");
  });

  it("the photo is fetched once, by the photo itself: no second fetch to see whether it is broken", () => {
    const prefetch = vi.spyOn(Image, "prefetch");
    draw();
    expect(prefetch).not.toHaveBeenCalled();
    prefetch.mockRestore();
  });

  it("a photo that loads stays", () => {
    const { container } = draw();
    fireEvent.load(container.querySelector("img")!);
    expect(screen.queryByText("No photo yet")).toBeNull();
    expect(container.innerHTML).toContain(base.photo);
  });

  it("the photo is 4:3 with the kit's 16 radius", () => {
    expect(tokens.radius.lg).toBe(16);
    const { container } = draw();
    const photo = main(container).firstElementChild as HTMLElement;
    expect(photo.style.aspectRatio.replace(/\s/g, "")).toMatch(/^(4\/3|1\.3333)/);
    expect(photo.style.borderRadius).toBe("16px");
    expect(photo.style.height).toBe("auto");
  });

  it("loading draws the skeleton and no text", () => {
    const { container } = draw({ loading: true, reasons: [{ code: "time.open_till", text: "Open till 23:00" }], onBook: () => undefined, onWhy: () => undefined, isNew: true });
    const c = card(container);
    expect(c.getAttribute("aria-busy")).toBe("true");
    expect(c.getAttribute("role")).toBe("progressbar");
    expect(c.textContent).toBe("");
    expect(c.querySelectorAll('[aria-hidden="true"]').length).toBeGreaterThanOrEqual(4);
    expect(container.querySelectorAll('[role="button"], img, [data-testid="xc-tag"]')).toHaveLength(0);
  });
});

describe("verified", () => {
  it("is a seal after the title, not a tag: with a warning set there is the seal and exactly one tag", () => {
    const { container } = draw({ verified: true, warning: "cancelled", buzz: BUZZ, isNew: true });
    const seal = part(container, "seal")!;
    const row = seal.parentElement!;
    expect(row.children).toHaveLength(2);
    expect(row.children[0]!.textContent).toBe("Lantern House");
    expect(row.children[1]).toBe(seal);
    expect(seal.querySelector("svg")).toBeTruthy();
    expect(container.querySelectorAll('[data-testid="xc-seal"]')).toHaveLength(1);
    expect(tags(container).map((t) => t.textContent)).toEqual(["Cancelled"]);
    expect(container.textContent).not.toContain("Verified");
    expect(label(container)).toBe("Lantern House. Verified. Rooftop grill, Westlands, KSh 1,800 a head. Cancelled.");
  });

  it("without verified there is no seal and the label does not say it", () => {
    const { container } = draw();
    expect(part(container, "seal")).toBeNull();
    expect(label(container)).not.toContain("Verified");
  });
});

describe("a11y", () => {
  it("the card's label holds the title, the meta line, each shown reason, the social line and the tag in words", () => {
    const { container } = draw({
      verified: true,
      reasons: [{ code: "time.open_till", text: "Open till 23:00" }, { code: "distance.minutes", text: "12 minutes from you" }, { code: "fresh.venue", text: "Has a rooftop" }],
      social: { rating: 4.6, source: "Plansy", count: 58 },
      buzz: BUZZ,
      ...OWN_LOC,
    });
    expect(main(container).getAttribute("role")).toBe("button");
    expect(label(container)).toBe(
      "Lantern House. Verified. Rooftop grill, Westlands, KSh 1,800 a head. Open till 23:00. 12 minutes from you. Rated 4.6 out of 5 on Plansy, 58 ratings. Selling fast: the ticket site shows few tickets left.",
    );
    expect(screen.getByRole("button", { name: /^Lantern House\. Verified\./ })).toBe(main(container));
  });

  it("every button, image and dialog in every story has a name", () => {
    for (const story of exploreCardStories) {
      const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
      for (const el of container.querySelectorAll("[role=button], [role=img], [role=progressbar], [role=dialog], [role=group]")) {
        const name = (el.getAttribute("aria-label") ?? "").trim();
        expect({ story: story.id, el: el.outerHTML.slice(0, 80), named: name.length > 0 }).toMatchObject({ named: true });
      }
      unmount();
    }
  });

  it("every button of the card is at least 44 by 44", () => {
    const px = (v: string) => (v.endsWith("px") ? Number.parseFloat(v) : 0);
    let seen = 0;
    for (const story of exploreCardStories) {
      const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
      // The sheet's own two Close buttons are the kit's, not the card's.
      for (const b of card(container).querySelectorAll<HTMLElement>('[role="button"]:not([aria-label="Close"])')) {
        const w = Math.max(px(b.style.width), px(b.style.minWidth));
        const h = Math.max(px(b.style.height), px(b.style.minHeight));
        expect({ story: story.id, name: b.getAttribute("aria-label"), w, h, ok: w >= 44 && h >= 44 }).toMatchObject({ ok: true });
        seen += 1;
      }
      unmount();
    }
    // 15 cards with a card button, three actions and More (the sold out event has one action fewer);
    // 3 collapsed rows with Undo; the menu's four rows.
    expect(seen).toBe(15 * 5 - 1 + 3 + 4 + 5);
  });
});

/** "r,g,b,a" for a hex colour, as the test compares colours however the page spells them. */
const key = (hex: string) => {
  const c = parseHex(hex);
  return `${c.r},${c.g},${c.b},${Math.round(c.a * 100) / 100}`;
};
/** Every colour in a piece of rendered HTML: rgb(), rgba() and hex attributes. */
function coloursIn(html: string): Set<string> {
  const found = new Set<string>();
  for (const m of html.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)/g)) found.add(`${m[1]},${m[2]},${m[3]},${Math.round(Number(m[4] ?? 1) * 100) / 100}`);
  for (const m of html.matchAll(/#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b/g)) found.add(key(m[0]));
  return found;
}

describe("no accent", () => {
  it("nothing the card draws uses an accent (Jacaranda) role, in light or dark", () => {
    for (const theme of THEMES) {
      const c = themeColors[theme];
      const accent = new Set([c.accent, c["accent-soft"], c["accent-text"]].map(key));
      for (const story of exploreCardStories) {
        const { container, unmount } = render(<StoryFrame story={story} theme={theme} />);
        const used = coloursIn(container.innerHTML);
        expect(used.size).toBeGreaterThan(0);
        expect({ story: story.id, theme, accent: [...used].filter((u) => accent.has(u)) }).toMatchObject({ accent: [] });
        unmount();
      }
    }
    expect(read("src/v2/exploreCard.tsx")).not.toMatch(/accent|tilly|jacaranda/i);
  });

  it("the colour scan sees the kit's Jacaranda when it is there", () => {
    const { container } = render(<ThemeProvider theme="light"><kit.Tag kind="tilly">Tilly's pick</kit.Tag></ThemeProvider>);
    expect(coloursIn(container.innerHTML).has(key(themeColors.light["accent-text"]))).toBe(true);
  });

  it("buzz is drawn in the neutral glass look, never red", () => {
    for (const theme of THEMES) {
      const c = themeColors[theme];
      const { container, unmount } = draw({ buzz: BUZZ }, theme);
      const used = coloursIn(tags(container)[0]!.outerHTML);
      expect([...used].sort()).toEqual([key(c["photo-glass"]), key(c["on-photo"])].sort());
      for (const hot of [c.error, c.warning]) expect(coloursIn(container.innerHTML).has(key(hot))).toBe(false);
      unmount();
    }
  });
});

describe("contrast", () => {
  for (const theme of THEMES) {
    const c = themeColors[theme];
    // The card sits on the page or on a white surface. The collapsed row and a pressed button add the fill.
    const page = [c.bg, c.surface];
    const filled = page.map((bg) => composite(c.fill, bg));

    it(`${theme}: every text pair is at least 4.5:1 and every control edge at least 3:1`, () => {
      const text: Array<[string, string, string]> = [];
      for (const bg of page) text.push(["title and reasons", c.text, bg], ["meta", c["text-2"], bg], ["social line", c["text-muted"], bg]);
      for (const bg of filled) text.push(["Hidden.", c["text-2"], bg], ["Undo", c["primary-text"], bg]);
      // The tag: white on the kit's glass tag over the card's own glass plate, on the palest photo there can be
      // (white) and on the "No photo yet" tile.
      for (const under of [tokens.color.neutral.white, c["surface-2"]]) text.push(["tag", c["on-photo"], composite(c["photo-glass"], composite(c["photo-glass"], under))]);
      text.push(["No photo yet", c["text-muted"], c["surface-2"]], ["menu row", c.text, c["sheet-row"]], ["menu row, pressed", c.text, composite(c.fill, c["sheet-row"])]);
      for (const [name, fg, bg] of text) expect({ name, bg, ratio: contrast(fg, bg) >= 4.5 }).toMatchObject({ ratio: true });

      const edges: Array<[string, string, string]> = [];
      for (const bg of [...page, ...filled]) edges.push(["action icon", c["text-2"], bg], ["saved icon", c["primary-text"], bg]);
      for (const bg of page) edges.push(["seal", c["primary-text"], bg], ["rating star", c.text, bg]);
      edges.push(["menu icon", c["text-2"], c["sheet-row"]]);
      for (const [name, fg, bg] of edges) expect({ name, bg, ratio: contrast(fg, bg) >= 3 }).toMatchObject({ ratio: true });
    });

    it(`${theme}: the card draws only the colour roles checked above`, () => {
      // What the card itself draws with, plus the neutral backs of the kit's photo, faces and skeleton.
      const roles = ["text", "text-2", "text-muted", "primary-text", "fill", "photo-glass", "on-photo", "surface-2", "bg"] as const;
      const allowed = new Set<string>([...roles.map((r) => key(c[r])), "0,0,0,0"]);
      for (const story of exploreCardStories.filter((s) => s.id !== "ExploreCard-place-menu")) {
        const { container, unmount } = render(<ThemeProvider theme={theme}><>{story.render()}</></ThemeProvider>);
        const extra = [...coloursIn(container.innerHTML)].filter((u) => !allowed.has(u));
        expect({ story: story.id, extra }).toMatchObject({ extra: [] });
        unmount();
      }
    });
  }
});

describe("parity", () => {
  const web = (...p: string[]) => readFileSync(resolve(pkg, "../ui-web", ...p), "utf8");
  const newExports = (index: string) => index.slice(index.indexOf("export {\n  ExploreCard"));
  const propNames = (src: string) => {
    const body = src.slice(src.indexOf("export type ExploreCardProps = {"));
    return [...body.slice(0, body.indexOf("\n};")).matchAll(/^ {2}(\w+)\??:/gm)].map((m) => m[1]!);
  };
  const rules = (src: string) => src.slice(src.indexOf("/* ---- rules: the same text in both kits (start) ---- */"), src.indexOf("/* ---- rules: the same text in both kits (end) ---- */"));

  it("both v2 index files export the same new names", () => {
    const mine = newExports(read("src/v2/index.ts"));
    expect(mine).toBe(newExports(web("src/v2/index.ts")));
    for (const name of ["ExploreCard", "cardTag", "cardReasons", "exploreCardStories", "ExploreCardProps", "MAX_CARD_REASONS", "shownReasons", "ExploreReason"]) expect(mine).toContain(name);
    for (const name of ["ExploreCard", "cardTag", "cardReasons", "exploreCardStories", "MAX_CARD_REASONS", "shownReasons"]) expect(kit).toHaveProperty(name);
  });

  it("the props list the same names, but for onPress here and onClick on the web", () => {
    const mine = propNames(read("src/v2/exploreCard.tsx"));
    expect(mine).toContain("onPress");
    // The 27 props of the brief (26 named below and onPress), menuInline for the open-menu story, and itemId.
    expect(mine).toHaveLength(30);
    expect(mine.map((p) => (p === "onPress" ? "onClick" : p))).toEqual(propNames(web("src/v2/exploreCard.tsx")));
    for (const p of ["kind", "title", "verified", "photo", "meta", "reasons", "shared", "personalised", "locationOn", "social", "warning", "unconfirmed", "buzz", "isNew", "loading", "onBook", "onTickets", "onDirections", "onPlanThis", "onSave", "saved", "onWhy", "onNotForMe", "onUndo", "onShare", "onReport", "hidden"]) expect(mine).toContain(p);
  });

  it("the rules (one tag, reasons, social line, actions, Not for me) are the same text in both kits", () => {
    const mine = rules(read("src/v2/exploreCard.tsx"));
    expect(mine.length).toBeGreaterThan(3000);
    expect(mine).toBe(rules(web("src/v2/exploreCard.tsx")));
  });

  it("the two explore/model.ts files are byte-identical, and so are the stories but for onPress / onClick", () => {
    expect(readFileSync(resolve(pkg, "src/explore/model.ts")).equals(readFileSync(resolve(pkg, "../ui-web/src/explore/model.ts")))).toBe(true);
    expect(read("src/v2/exploreCardStories.tsx")).toBe(web("src/v2/exploreCardStories.tsx").replace("onClick: noop", "onPress: noop"));
  });
});

describe("kit tokens only", () => {
  const BANNED: Array<[string, RegExp]> = [
    ["hex colour", /#[0-9a-fA-F]{3,8}\b/g],
    ["raw palette token", /tokens\.color\.|--color-(neutral|status|brand|vote|gradient)/g],
    ["px font size", /font-size\s*:\s*[\d.]+px|fontSize\s*:\s*[\d.]+|font\s*:[^;]*\d+px/g],
    ["px radius", /border-radius\s*:\s*[\d.]+(px)?[\s;]|border(\w*)Radius\s*:\s*[\d.]+|radius=\{\d/g],
  ];

  it("no hex colour, raw palette token, px font size or px radius typed in exploreCard.tsx", () => {
    const text = read("src/v2/exploreCard.tsx");
    for (const [what, re] of BANNED) expect({ what, found: text.match(re) ?? [] }).toMatchObject({ found: [] });
  });
});
