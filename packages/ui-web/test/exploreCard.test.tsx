// The Explore card (row pui03): one test per "Done when" line of the brief. Fixtures are made up.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import * as kit from "../src/v2";
import { ExploreCard, MAX_CARD_REASONS, ThemeProvider, cardReasons, cardTag, exploreCardStories, tokens, type ExploreCardProps, type ExploreCardWarning, type ExploreReason } from "../src/v2";
import { StoryFrame } from "../src/v2/stories";
import { composite, contrast } from "../src/a11y/contrast";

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
  render(<ThemeProvider theme={theme}><ExploreCard {...base} onClick={() => undefined} {...props} /></ThemeProvider>);
const tags = (c: HTMLElement) => [...c.querySelectorAll(".xc-tag")];
/** The card's own spoken label (on its main button, or on the group when the card cannot be opened). */
const label = (c: HTMLElement) => c.querySelector(".xc-main")?.getAttribute("aria-label") ?? "";
const openMenu = () => fireEvent.click(screen.getByRole("button", { name: "More" }));

afterEach(() => {
  vi.useRealTimers();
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
        expect(container.querySelector(`.p2-${theme} .xc-card`)).toBeTruthy();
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
      const line = container.querySelector(".xc-reasons");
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
        expect(container.querySelector(".xc-reasons")?.textContent).toBe(open.text);
        unmount();
      }
    });
  }

  it("your own screen with personalisation on shows them (still at most two)", () => {
    expect(cardReasons(personal, OWN).map((r) => r.text)).toEqual(["2 friends are going", "Matches your taste for grills"]);
    const { container } = draw({ reasons: [personal[0]!, open], ...OWN });
    expect(container.querySelector(".xc-reasons")?.textContent).toBe("2 friends are going · Open till 23:00");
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
      expect(a.container.querySelector(".xc-social")).toBeNull();
      expect(a.container.innerHTML + label(a.container)).not.toMatch(/Kamau|Nia/);
      a.unmount();
      // Faces with the flag left out count as personal too.
      const b = draw({ social: { people: friends.people, text: friends.text }, ...audience });
      expect(b.container.innerHTML).not.toMatch(/Kamau|Nia/);
      b.unmount();
      const c = draw({ social: rating, ...audience });
      expect(c.container.querySelector(".xc-social")?.textContent).toBe("4.6 Plansy (58)");
    });
  }

  it("your own screen with personalisation on shows the faces and the line", () => {
    const { container } = draw({ social: friends, ...OWN });
    const line = container.querySelector(".xc-social")!;
    expect(line.textContent).toContain("Kamau and Nia going");
    expect(line.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe("Kamau, Nia");
    expect(label(container)).toContain("Kamau and Nia going.");
  });

  it("a line about nobody shows on a shared screen", () => {
    const { container } = draw({ social: { publicText: "Hosted by the venue" }, shared: true });
    expect(container.querySelector(".xc-social")?.textContent).toBe("Hosted by the venue");
  });

  it("a rating reads star, 4.6 Plansy (58), with tabular numbers", () => {
    const { container } = draw({ social: rating });
    const line = container.querySelector(".xc-social")!;
    expect(line.querySelector(".xc-star svg")).toBeTruthy();
    expect(line.querySelector(".tnum")?.textContent).toBe("4.6 Plansy (58)");
    expect(read("src/v2/v2.css")).toMatch(/\.p2 \.tnum \{ font-variant-numeric: tabular-nums; \}/);
    expect(label(container)).toContain("Rated 4.6 out of 5 on Plansy, 58 ratings.");
  });

  it("counts are rounded down and never zero; a broken rating is not drawn", () => {
    const text = (social: ExploreCardProps["social"]) => {
      const { container, unmount } = draw({ social });
      const t = container.querySelector(".xc-social")?.textContent ?? null;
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
      const calls = { onClick: vi.fn(), onBook: vi.fn(), onTickets: vi.fn(), onDirections: vi.fn(), onPlanThis: vi.fn(), onSave: vi.fn() };
      const { container } = draw({ kind, ...calls });
      const names = [...container.querySelectorAll(".xc-acts button")].map((b) => b.getAttribute("aria-label"));
      expect(names).toEqual([own[kind], "Plan this", "Save"]);
      const mine = kind === "place" ? calls.onBook : kind === "event" ? calls.onTickets : calls.onDirections;
      for (const [name, fn] of [[own[kind], mine], ["Plan this", calls.onPlanThis], ["Save", calls.onSave]] as const) {
        fireEvent.click(screen.getByRole("button", { name }));
        expect(fn).toHaveBeenCalledTimes(1);
      }
      for (const fn of [calls.onBook, calls.onTickets, calls.onDirections]) expect(fn).toHaveBeenCalledTimes(fn === mine ? 1 : 0);
      expect(calls.onClick).not.toHaveBeenCalled();
      fireEvent.click(container.querySelector(".xc-main")!);
      expect(calls.onClick).toHaveBeenCalledTimes(1);
    });

    it(`${kind}: a missing callback draws no button`, () => {
      const { container } = draw({ kind, onSave: () => undefined });
      expect([...container.querySelectorAll(".xc-acts button")].map((b) => b.getAttribute("aria-label"))).toEqual(["Save"]);
    });
  }

  it("with no action and no menu callback there is no action row", () => {
    const { container } = draw();
    expect(container.querySelector(".xc-acts")).toBeNull();
    expect(container.querySelectorAll("button")).toHaveLength(1);
  });

  it("Save says whether the item is saved; no button on the card is filled", () => {
    const a = draw({ onSave: () => undefined, saved: true, onBook: () => undefined });
    expect(screen.getByRole("button", { name: "Save" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Book" }).hasAttribute("aria-pressed")).toBe(false);
    expect(a.container.querySelector(".btn")).toBeNull();
    a.unmount();
    draw({ onSave: () => undefined });
    expect(screen.getByRole("button", { name: "Save" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("a card with no onClick is a labelled group, not a button", () => {
    const { container } = draw({ onClick: undefined, onSave: () => undefined });
    const main = container.querySelector(".xc-main")!;
    expect(main.tagName).toBe("DIV");
    expect(main.getAttribute("role")).toBe("group");
    expect(main.getAttribute("aria-label")).toContain("Lantern House.");
  });
});

describe("menu", () => {
  const all = () => ({ onWhy: vi.fn(), onNotForMe: vi.fn(), onShare: vi.fn(), onReport: vi.fn(), onClick: vi.fn() });

  it("opens from More and lists Why this?, Not for me, Share, Report a problem", () => {
    const calls = all();
    draw(calls);
    expect(screen.queryByRole("dialog")).toBeNull();
    openMenu();
    const sheet = screen.getByRole("dialog", { name: "Lantern House" });
    expect([...sheet.querySelectorAll(".xc-row")].map((r) => r.textContent)).toEqual(["Why this?", "Not for me", "Share", "Report a problem"]);
    expect(screen.getByRole("button", { name: "More" }).getAttribute("aria-expanded")).toBe("true");
    expect(calls.onClick).not.toHaveBeenCalled();
  });

  it("Why this? only calls onWhy, once, and closes the menu", () => {
    const calls = all();
    draw(calls);
    openMenu();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Why this?" }));
    expect(calls.onWhy).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    for (const fn of [calls.onNotForMe, calls.onShare, calls.onReport, calls.onClick]) expect(fn).not.toHaveBeenCalled();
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
    expect([...screen.getByRole("dialog").querySelectorAll(".xc-row")].map((r) => r.textContent)).toEqual(["Why this?", "Report a problem"]);
    a.unmount();
    draw({ onSave: () => undefined });
    expect(screen.queryByRole("button", { name: "More" })).toBeNull();
  });

  it("a long touch and a right click open it too, and that touch does not open the card", () => {
    vi.useFakeTimers();
    const calls = all();
    const { container } = draw(calls);
    const main = container.querySelector(".xc-main")!;
    fireEvent.pointerDown(main, { pointerType: "touch" });
    act(() => { vi.advanceTimersByTime(499); });
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.pointerUp(main, { pointerType: "touch" });
    fireEvent.click(main);
    expect(calls.onClick).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    // A short touch is a plain tap.
    fireEvent.pointerDown(main, { pointerType: "touch" });
    act(() => { vi.advanceTimersByTime(200); });
    fireEvent.pointerUp(main, { pointerType: "touch" });
    act(() => { vi.advanceTimersByTime(1000); });
    fireEvent.click(main);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls.onClick).toHaveBeenCalledTimes(1);
    fireEvent.contextMenu(main);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("long press edge cases", () => {
  it("a long press with no click after it does not swallow the next click", () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    const { container } = draw({ onClick, onWhy: () => undefined });
    const main = container.querySelector(".xc-main")!;
    fireEvent.pointerDown(main, { pointerType: "touch" });
    act(() => { vi.advanceTimersByTime(500); });
    fireEvent.pointerLeave(main, { pointerType: "touch" });
    act(() => { vi.advanceTimersByTime(1000); });
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(main);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("a card with a menu but no onClick opens the menu on a long press and on right click", () => {
    vi.useFakeTimers();
    const { container } = draw({ onClick: undefined, onWhy: () => undefined });
    const main = container.querySelector(".xc-main")!;
    expect(main.tagName).toBe("DIV");
    fireEvent.pointerDown(main, { pointerType: "touch" });
    act(() => { vi.advanceTimersByTime(500); });
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.contextMenu(main);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("menu keyboard", () => {
  it("More is a real button; Esc closes the sheet and focus returns to More", () => {
    draw({ onWhy: () => undefined, onNotForMe: () => undefined });
    const more = screen.getByRole("button", { name: "More" });
    expect(more.tagName).toBe("BUTTON");
    more.focus();
    fireEvent.click(more);
    expect(document.activeElement).toBe(screen.getByRole("dialog"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(more);
    expect(more.getAttribute("aria-expanded")).toBe("false");
  });

  it("focus returns to More when the menu was opened another way, and after a row is chosen", () => {
    const { container } = draw({ onWhy: () => undefined, onShare: () => undefined });
    fireEvent.contextMenu(container.querySelector(".xc-main")!);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "More" }));
    openMenu();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Share" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "More" }));
  });

  it("after Not for me focus is on Undo, and after Undo it is back on More", () => {
    draw({ onNotForMe: () => undefined });
    openMenu();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Not for me" }));
    const undo = screen.getByRole("button", { name: /^Undo/ });
    expect(document.activeElement).toBe(undo);
    fireEvent.click(undo);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "More" }));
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
    expect(container.querySelector(".xc-card")?.textContent).toBe("Hidden.Undo");
    expect(container.querySelector(".xc-card")?.getAttribute("role")).toBe("status");
    expect(container.querySelector(".xc-main")).toBeNull();
    expect(container.querySelectorAll("button")).toHaveLength(1);
    expect(onNotForMe).not.toHaveBeenCalled();
  });

  it("Undo within 5 seconds restores the card, calls onUndo and never calls onNotForMe", () => {
    const onNotForMe = vi.fn(), onUndo = vi.fn();
    const { container, unmount } = hide({ onNotForMe, onUndo });
    act(() => { vi.advanceTimersByTime(4999); });
    expect(onNotForMe).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Undo/ }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(container.querySelector(".xc-main")).toBeTruthy();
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
    expect(container.querySelector(".xc-card")?.textContent).toBe("Hidden.");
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

  it("when the time ends with focus on Undo, focus moves to the Hidden row", () => {
    hide({ onNotForMe: () => undefined });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /^Undo/ }));
    act(() => { vi.advanceTimersByTime(5000); });
    expect(document.activeElement).toBe(screen.getByRole("status"));
  });

  it("the Hidden row takes focus without scrolling the page (preventScroll: true)", () => {
    const spy = vi.spyOn(HTMLElement.prototype, "focus");
    try {
      hide({ onNotForMe: () => undefined });
      spy.mockClear();
      act(() => { vi.advanceTimersByTime(5000); });
      const row = screen.getByRole("status");
      const calls = spy.mock.calls.filter((_, i) => spy.mock.contexts[i] === row);
      expect(calls).toEqual([[{ preventScroll: true }]]);
    } finally {
      spy.mockRestore();
    }
  });

  it("focus on another control stays there when the time ends", () => {
    vi.useFakeTimers();
    render(<ThemeProvider theme="light"><button type="button">Elsewhere</button><ExploreCard {...base} onBook={() => undefined} onNotForMe={() => undefined} /></ThemeProvider>);
    openMenu();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Not for me" }));
    const other = screen.getByRole("button", { name: "Elsewhere" });
    other.focus();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(document.activeElement).toBe(other);
  });

  it("if focus left Undo for the page before the time ends, the row does not take it", () => {
    hide({ onNotForMe: () => undefined });
    (document.activeElement as HTMLElement).blur();
    expect(document.activeElement).toBe(document.body);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(document.activeElement).toBe(document.body);
    expect(document.activeElement).not.toBe(screen.getByRole("status"));
  });

  it("hidden draws the collapsed row; its Undo calls onUndo", () => {
    const onUndo = vi.fn(), onNotForMe = vi.fn();
    const { container } = draw({ hidden: true, onUndo, onNotForMe });
    expect(container.querySelector(".xc-card")?.textContent).toBe("Hidden.Undo");
    fireEvent.click(screen.getByRole("button", { name: "Undo, show Lantern House again" }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onNotForMe).not.toHaveBeenCalled();
  });
});

describe("photo and loading", () => {
  it("no photo draws the No photo yet tile", () => {
    const { container } = draw({ photo: null });
    expect(within(container.querySelector(".xc-pho") as HTMLElement).getByText("No photo yet")).toBeTruthy();
    expect(container.querySelector(".xc-pho img")).toBeNull();
  });

  it("a photo that fails to load falls back to the same tile", () => {
    const { container } = draw();
    const img = container.querySelector(".xc-pho img")!;
    expect(img.getAttribute("src")).toBe(base.photo);
    expect(screen.queryByText("No photo yet")).toBeNull();
    fireEvent.error(img);
    expect(screen.getByText("No photo yet")).toBeTruthy();
    expect(container.querySelector(".xc-pho img")).toBeNull();
  });

  it("the photo is 4:3 with the kit's 16 radius", () => {
    const css = read("src/v2/v2.css");
    expect(css).toMatch(/\.p2 \.xc-pho \{ aspect-ratio: 4 \/ 3; \}/);
    expect(css).toMatch(/\.p2 \.pho \{[^}]*border-radius: var\(--radius-lg\)/);
    expect(read("src/v2/tokens.css")).toContain("--radius-lg: 16px;");
    const { container } = draw();
    const pho = container.querySelector(".xc-pho") as HTMLElement;
    expect(pho.classList.contains("pho")).toBe(true);
    expect(pho.style.height).toBe("auto");
    expect(pho.style.borderRadius).toBe("");
  });

  it("loading draws the skeleton and no text", () => {
    const { container } = draw({ loading: true, reasons: [{ code: "time.open_till", text: "Open till 23:00" }], onBook: () => undefined, onWhy: () => undefined, isNew: true });
    const card = container.querySelector(".xc-card")!;
    expect(card.getAttribute("aria-busy")).toBe("true");
    expect(card.getAttribute("role")).toBe("progressbar");
    expect(card.textContent).toBe("");
    expect(card.querySelectorAll(".skel").length).toBeGreaterThanOrEqual(4);
    expect(card.querySelector(".xc-skel")).toBeTruthy();
    expect(container.querySelectorAll("button, img, .xc-tag")).toHaveLength(0);
  });
});

describe("verified", () => {
  it("is a seal after the title, not a tag: with a warning set there is the seal and exactly one tag", () => {
    const { container } = draw({ verified: true, warning: "cancelled", buzz: BUZZ, isNew: true });
    const title = container.querySelector(".xc-title")!;
    expect(title.children).toHaveLength(2);
    expect(title.children[0]!.textContent).toBe("Lantern House");
    expect(title.children[1]!.className).toBe("xc-seal");
    expect(title.querySelector(".xc-seal svg")).toBeTruthy();
    expect(container.querySelectorAll(".xc-seal")).toHaveLength(1);
    expect(tags(container).map((t) => t.textContent)).toEqual(["Cancelled"]);
    expect(container.textContent).not.toContain("Verified");
    expect(label(container)).toBe("Lantern House. Verified. Rooftop grill, Westlands, KSh 1,800 a head. Cancelled.");
  });

  it("without verified there is no seal and the label does not say it", () => {
    const { container } = draw();
    expect(container.querySelector(".xc-seal")).toBeNull();
    expect(label(container)).not.toContain("Verified");
  });
});

/** The .xc- block of v2.css, as [selector, declarations] pairs. */
function xcRules(): Array<[string, string]> {
  const css = read("src/v2/v2.css");
  const start = css.indexOf("/* ---------- Explore card");
  expect(start).toBeGreaterThan(0);
  // Nothing of the card is styled before its block.
  expect(css.slice(0, start)).not.toContain(".xc-");
  const block = css.slice(start).replace(/\/\*[\s\S]*?\*\//g, "");
  return [...block.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((m) => [m[1]!.trim(), m[2]!.trim()]);
}
const decl = (selector: string) => {
  const found = xcRules().filter(([s]) => s.split(",").map((x) => x.trim()).includes(selector));
  return found.map(([, d]) => d).join(" ");
};

describe("a11y", () => {
  it("the card's label holds the title, the meta line, each shown reason, the social line and the tag in words", () => {
    const { container } = draw({
      verified: true,
      reasons: [{ code: "time.open_till", text: "Open till 23:00" }, { code: "distance.minutes", text: "12 minutes from you" }, { code: "fresh.venue", text: "Has a rooftop" }],
      social: { rating: 4.6, source: "Plansy", count: 58 },
      buzz: BUZZ,
      ...OWN_LOC,
    });
    const main = container.querySelector("button.xc-main")!;
    expect(main.getAttribute("aria-label")).toBe(
      "Lantern House. Verified. Rooftop grill, Westlands, KSh 1,800 a head. Open till 23:00. 12 minutes from you. Rated 4.6 out of 5 on Plansy, 58 ratings. Selling fast: the ticket site shows few tickets left.",
    );
    expect(screen.getByRole("button", { name: /^Lantern House\. Verified\./ })).toBe(main);
    expect(container.querySelector("article")?.getAttribute("aria-label")).toBe("Lantern House");
  });

  it("every button, image and dialog in every story has a name", () => {
    for (const story of exploreCardStories) {
      const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
      for (const el of container.querySelectorAll("button, [role=img], [role=progressbar], [role=dialog], [role=group]")) {
        const name = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim();
        expect({ story: story.id, el: el.outerHTML.slice(0, 80), named: name.length > 0 }).toMatchObject({ named: true });
      }
      for (const b of container.querySelectorAll(".xc-act")) expect(b.getAttribute("aria-label")).toBeTruthy();
      for (const img of container.querySelectorAll("img")) expect(img.hasAttribute("alt")).toBe(true);
      for (const svg of container.querySelectorAll("svg")) expect(svg.closest("[aria-hidden=true]") ?? svg.getAttribute("aria-hidden")).toBeTruthy();
      unmount();
    }
  });

  it("every button of the card is at least 44 by 44 and shows a focus ring", () => {
    expect(read("src/v2/tokens.css")).toContain("--space-cell-min: 44px;");
    for (const cls of ["xc-main", "xc-act", "xc-row", "xc-undo"]) {
      expect({ cls, d: decl(`.p2 .${cls}`) }).toMatchObject({ d: expect.stringMatching(/min-width: var\(--space-cell-min\);.*min-height: var\(--space-cell-min\);/) });
      expect({ cls, d: decl(`.p2 .${cls}:focus-visible`) }).toMatchObject({ d: expect.stringContaining("outline: 2.5px solid var(--primary)") });
    }
    // Every button the card draws carries one of those classes (the sheet's own Close buttons are the kit's).
    for (const story of exploreCardStories) {
      const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
      for (const b of container.querySelectorAll(".xc-card button:not(.scrim-btn):not(.gb)")) {
        expect({ story: story.id, cls: b.className, ok: /\bxc-(main|act|row|undo)\b/.test(b.className) }).toMatchObject({ ok: true });
        expect(b.getAttribute("type")).toBe("button");
      }
      unmount();
    }
  });
});

describe("no accent", () => {
  it("no class or style of the card uses an accent (Jacaranda) role, in light or dark", () => {
    for (const theme of THEMES) {
      for (const story of exploreCardStories) {
        const { container, unmount } = render(<StoryFrame story={story} theme={theme} />);
        const card = container.querySelector(".xc-card")!;
        for (const el of [card, ...card.querySelectorAll("*")]) {
          const cls = el.getAttribute("class") ?? "";
          expect({ story: story.id, cls, ok: !/tilly|accent|c-at\b/.test(cls) }).toMatchObject({ ok: true });
          expect(el.getAttribute("style") ?? "").not.toMatch(/accent/);
        }
        unmount();
      }
    }
    expect(xcRules().map(([s, d]) => s + d).join("\n")).not.toMatch(/accent|tilly|jacaranda/i);
    expect(read("src/v2/exploreCard.tsx")).not.toMatch(/accent|tilly|jacaranda/i);
  });

  it("buzz is drawn in the neutral glass look, never red", () => {
    const { container } = draw({ buzz: BUZZ });
    expect(container.querySelector(".xc-tag .tag")?.className).toBe("tag glass");
    expect(xcRules().map(([, d]) => d).join("\n")).not.toMatch(/--(error|warning|success)/);
  });
});

describe("contrast", () => {
  const withAlpha = (hex: string, alpha: number) => `${hex.slice(0, 7)}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`;

  for (const theme of THEMES) {
    it(`${theme}: every text pair is at least 4.5:1 and every control edge at least 3:1`, () => {
      const t = tokens.theme[theme];
      const n = tokens.color.neutral;
      // The two see-through colours, as the stylesheets give them: --fill from tokens.css (light block first,
      // then dark), and the photo glass strength from v2.css.
      const fills = [...read("src/v2/tokens.css").matchAll(/--fill:\s*(#[0-9a-fA-F]{8})\s*;/g)].map((m) => m[1]!);
      const strength = /--photo-glass:\s*color-mix\(in srgb, var\(--color-neutral-grey-950\) (\d+)%, transparent\)/.exec(read("src/v2/v2.css"));
      expect(fills.length).toBeGreaterThanOrEqual(2);
      expect(strength).not.toBeNull();
      const fill = fills[theme === "light" ? 0 : 1]!;
      const glass = withAlpha(n["grey-950"], Number(strength![1]) / 100);
      const sheetRow = theme === "dark" ? n["grey-800"] : t.surface;
      // The card sits on the page or on a white surface. The collapsed row and a pressed button add the fill.
      const page = [t.bg, t.surface];
      const filled = page.map((bg) => composite(fill, bg));
      const text: Array<[string, string, string]> = [];
      for (const bg of page) text.push(["title and reasons", t.text, bg], ["meta", t["text-2"], bg], ["social line", t["text-muted"], bg]);
      for (const bg of filled) text.push(["Hidden.", t["text-2"], bg], ["Undo", t["primary-text"], bg]);
      // The tag: white on the kit's glass tag over the card's own glass plate, on the palest photo there can be
      // (white) and on the "No photo yet" tile.
      for (const under of [n.white, t["surface-2"]]) text.push(["tag", n.white, composite(glass, composite(glass, under))]);
      text.push(["No photo yet", t["text-muted"], t["surface-2"]], ["menu row", t.text, sheetRow], ["menu row, pressed", t.text, composite(fill, sheetRow)]);
      for (const [name, fg, bg] of text) expect({ name, bg, ratio: contrast(fg, bg) >= 4.5 }).toMatchObject({ ratio: true });

      const edges: Array<[string, string, string]> = [];
      for (const bg of [...page, ...filled]) edges.push(["action icon", t["text-2"], bg], ["saved icon", t["primary-text"], bg], ["focus ring", t.primary, bg]);
      for (const bg of page) edges.push(["seal", t["primary-text"], bg], ["rating star", t.text, bg]);
      edges.push(["menu icon", t["text-2"], sheetRow], ["focus ring in the menu", t.primary, sheetRow]);
      for (const [name, fg, bg] of edges) expect({ name, bg, ratio: contrast(fg, bg) >= 3 }).toMatchObject({ ratio: true });
    });
  }

  it("the card's styles use only the colour roles checked above", () => {
    const used = new Set<string>();
    for (const [, d] of xcRules()) {
      for (const m of d.matchAll(/(?:^|;)\s*(color|background|outline)\s*:[^;]*var\(--([a-z0-9-]+)\)/g)) used.add(m[2]!);
    }
    expect([...used].sort()).toEqual(["fill", "photo-glass", "primary", "primary-text", "text", "text-2", "text-muted"]);
    // In the component: kit text colours only (default ink and "2"), and the kit ring colour for the faces.
    const src = read("src/v2/exploreCard.tsx");
    expect([...new Set([...src.matchAll(/color="([^"]+)"/g)].map((m) => m[1]))]).toEqual(["2"]);
    expect([...new Set([...src.matchAll(/var\(--([a-z0-9-]+)\)/g)].map((m) => m[1]))]).toEqual(["bg"]);
  });
});

describe("parity", () => {
  const native = (...p: string[]) => readFileSync(resolve(pkg, "../ui-native", ...p), "utf8");
  const newExports = (index: string) => index.slice(index.indexOf("export {\n  ExploreCard"));
  const propNames = (src: string) => {
    const body = src.slice(src.indexOf("export type ExploreCardProps = {"));
    return [...body.slice(0, body.indexOf("\n};")).matchAll(/^ {2}(\w+)\??:/gm)].map((m) => m[1]!);
  };
  const rules = (src: string) => src.slice(src.indexOf("/* ---- rules: the same text in both kits (start) ---- */"), src.indexOf("/* ---- rules: the same text in both kits (end) ---- */"));

  it("both v2 index files export the same new names", () => {
    const web = newExports(read("src/v2/index.ts"));
    expect(web).toBe(newExports(native("src/v2/index.ts")));
    for (const name of ["ExploreCard", "cardTag", "cardReasons", "exploreCardStories", "ExploreCardProps", "MAX_CARD_REASONS", "shownReasons", "ExploreReason"]) expect(web).toContain(name);
    for (const name of ["ExploreCard", "cardTag", "cardReasons", "exploreCardStories", "MAX_CARD_REASONS", "shownReasons"]) expect(kit).toHaveProperty(name);
  });

  it("the props list the same names, but for onClick here and onPress on the phone", () => {
    const web = propNames(read("src/v2/exploreCard.tsx"));
    expect(web).toContain("onClick");
    // The 27 props of the brief (26 named below and onClick), menuInline for the open-menu story, and itemId.
    expect(web).toHaveLength(30);
    expect(web.map((p) => (p === "onClick" ? "onPress" : p))).toEqual(propNames(native("src/v2/exploreCard.tsx")));
    for (const p of ["kind", "title", "verified", "photo", "meta", "reasons", "shared", "personalised", "locationOn", "social", "warning", "unconfirmed", "buzz", "isNew", "loading", "onBook", "onTickets", "onDirections", "onPlanThis", "onSave", "saved", "onWhy", "onNotForMe", "onUndo", "onShare", "onReport", "hidden"]) expect(web).toContain(p);
  });

  it("the rules (one tag, reasons, social line, actions, Not for me) are the same text in both kits", () => {
    const web = rules(read("src/v2/exploreCard.tsx"));
    expect(web.length).toBeGreaterThan(3000);
    expect(web).toBe(rules(native("src/v2/exploreCard.tsx")));
  });

  it("the two explore/model.ts files are byte-identical, and so are the stories but for onClick / onPress", () => {
    expect(readFileSync(resolve(pkg, "src/explore/model.ts")).equals(readFileSync(resolve(pkg, "../ui-native/src/explore/model.ts")))).toBe(true);
    expect(read("src/v2/exploreCardStories.tsx")).toBe(native("src/v2/exploreCardStories.tsx").replace("onPress: noop", "onClick: noop"));
  });
});

describe("kit tokens only", () => {
  const BANNED: Array<[string, RegExp]> = [
    ["hex colour", /#[0-9a-fA-F]{3,8}\b/g],
    ["raw palette token", /tokens\.color\.|--color-(neutral|status|brand|vote|gradient)/g],
    ["px font size", /font-size\s*:\s*[\d.]+px|fontSize\s*:\s*[\d.]+|font\s*:[^;]*\d+px/g],
    ["px radius", /border-radius\s*:\s*[\d.]+(px)?[\s;]|border(\w*)Radius\s*:\s*[\d.]+|radius=\{\d/g],
  ];

  it("no hex colour, raw palette token, px font size or px radius in the two exploreCard.tsx files or the .xc- block", () => {
    const files: Array<[string, string]> = [
      ["ui-web exploreCard.tsx", read("src/v2/exploreCard.tsx")],
      ["ui-native exploreCard.tsx", readFileSync(resolve(pkg, "../ui-native/src/v2/exploreCard.tsx"), "utf8")],
      [".xc- block", xcRules().map(([s, d]) => `${s} { ${d} }`).join("\n")],
    ];
    for (const [file, text] of files) {
      for (const [what, re] of BANNED) expect({ file, what, found: text.match(re) ?? [] }).toMatchObject({ found: [] });
    }
  });

  it("the block is one block at the end of v2.css and every class in it starts .xc-", () => {
    const selectors = xcRules().map(([s]) => s);
    expect(selectors.length).toBeGreaterThan(20);
    for (const s of selectors) {
      for (const cls of s.match(/\.[a-zA-Z][\w-]*/g) ?? []) expect({ s, ok: cls === ".p2" || cls.startsWith(".xc-") }).toMatchObject({ ok: true });
    }
  });
});
