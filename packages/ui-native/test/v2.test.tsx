import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import {
  HapticsProvider, LARGE_TITLE_COLLAPSE_AT, SAMPLE_FEED, SearchField, Sheet, TakeCard, TABS, TODAY_SECTIONS, TabBar, TodayFeed, ThemeProvider, emptyFeed, loadingFeed,
  tokens, themeColors, type TabKey,
} from "../src/v2";
import { StoryFrame, stories, storyBuzz } from "../src/v2/stories";
import { kitV3 } from "../src/v2/kitV3";

const pkg = resolve(import.meta.dirname, "..");

describe("v2 tokens", () => {
  it("are the brand v2 Cobalt tokens, copied unchanged from packages/tokens", () => {
    expect(tokens.theme.light.primary).toBe("#2457F5");
    expect(tokens.theme.dark.primary).toBe("#93B2FF");
    expect(() => execFileSync("node", ["scripts/sync-v2-tokens.mjs", "--check"], { cwd: pkg, stdio: "pipe" })).not.toThrow();
  });

  it("take the kit v3 roles from prototype v3 and derive the rest from token colours only", () => {
    for (const name of ["light", "dark"] as const) {
      for (const [k, v] of Object.entries(kitV3.theme[name])) if (k !== "elev") expect([k, (themeColors[name] as Record<string, string>)[k]]).toEqual([k, v]);
    }
    expect(themeColors.light.fill).toBe("#17181C12");
    expect(themeColors.dark["on-photo"]).toBe("#FFFFFF");
    expect(themeColors.light.glass.startsWith(tokens.theme.light.surface)).toBe(true);
  });
});

describe("v2 stories: snapshot of every component state in light and dark", () => {
  for (const story of stories) {
    for (const theme of ["light", "dark"] as const) {
      it(`${story.id} (${theme})`, () => {
        const { container } = render(<StoryFrame story={story} theme={theme} />);
        expect(container.innerHTML).toMatchSnapshot();
      });
    }
  }
});

const TRIAD = ["LargeTitleHeader", "Sheet", "PlaceCard", "EventCard", "TrendingCard", "TakeCard", "PlanCard", "FeedRow", "CollectionTile", "Shelf", "TodayFeed", "TodayScreen"];

describe("v2 default, empty and loading states", () => {
  for (const component of TRIAD) {
    it(`${component} has a default, an empty and a loading story`, () => {
      const states = stories.filter((s) => s.component === component).map((s) => s.state);
      expect(states).toEqual(expect.arrayContaining(["default", "empty", "loading"]));
    });

    it(`${component} loading shows busy placeholders, not content`, () => {
      const story = stories.find((s) => s.id === `${component}-loading`)!;
      const { container } = render(<StoryFrame story={story} theme="light" />);
      const busy = container.querySelectorAll('[aria-busy="true"]');
      expect(busy.length).toBeGreaterThan(0);
    });
  }

  it("cards with no photo say so (never a stock picture)", () => {
    render(<StoryFrame story={stories.find((s) => s.id === "PlaceCard-empty")!} theme="light" />);
    expect(screen.getByText("No photo yet")).toBeTruthy();
  });

  it("the plan card with no plan offers to start one", () => {
    render(<StoryFrame story={stories.find((s) => s.id === "PlanCard-empty")!} theme="light" />);
    expect(screen.getByText("Nothing planned. Yet.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start a plan" })).toBeTruthy();
  });

  it("an empty sheet and an empty shelf show their message", () => {
    render(<StoryFrame story={stories.find((s) => s.id === "Sheet-empty")!} theme="light" />);
    expect(screen.getByText("No saved places yet.")).toBeTruthy();
    render(<StoryFrame story={stories.find((s) => s.id === "Shelf-empty")!} theme="light" />);
    expect(screen.getByText("Nothing listed for this weekend yet.")).toBeTruthy();
  });
});

describe("v2 tab bar", () => {
  it("shows Today, Explore, Plans, Activity, Me in that order", () => {
    expect(TABS.map((t) => t.label)).toEqual(["Today", "Explore", "Plans", "Activity", "Me"]);
    render(<TabBar active="today" />);
    expect(screen.getAllByRole("tab").map((t) => t.getAttribute("aria-label"))).toEqual(["Today", "Explore", "Plans", "Activity", "Me"]);
    expect(screen.getByRole("tab", { name: "Today" }).getAttribute("aria-selected")).toBe("true");
  });

  it("plays a selection haptic when the tab changes, and none on the active tab", () => {
    const engine = vi.fn();
    function Demo() {
      const [tab, setTab] = useState<TabKey>("today");
      return <TabBar active={tab} onChange={setTab} dots={["plans"]} />;
    }
    render(<HapticsProvider engine={engine}><Demo /></HapticsProvider>);
    fireEvent.click(screen.getByRole("tab", { name: "Today" }));
    expect(engine).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("tab", { name: "Plans, new" }));
    expect(engine).toHaveBeenCalledWith("selection");
    expect(screen.getByRole("tab", { name: "Plans" }).getAttribute("aria-selected")).toBe("true");
  });

  it("a haptics engine that throws never breaks the tap", () => {
    const onChange = vi.fn();
    render(<HapticsProvider engine={() => { throw new Error("no motor"); }}><TabBar active="today" onChange={onChange} /></HapticsProvider>);
    fireEvent.click(screen.getByRole("tab", { name: "Me" }));
    expect(onChange).toHaveBeenCalledWith("me");
  });
});

describe("v2 search field: tap sizes and one line (review pui01-r1 findings 1 and 2)", () => {
  const px = (el: Element, prop: "height" | "minHeight" | "width" | "minWidth") => parseFloat(getComputedStyle(el)[prop]);
  const LINE = "Ask Tilly: rooftop for 6 on Friday…";

  it("the field is 44 high and its text button at least 44 high", () => {
    const { container } = render(<SearchField placeholder={LINE} onPress={() => undefined} onMic={() => undefined} />);
    const text = screen.getByRole("button", { name: LINE });
    const field = text.parentElement!;
    expect(field.parentElement).toBe(container);
    expect(px(field, "height")).toBe(44);
    expect(px(text, "minHeight")).toBeGreaterThanOrEqual(44);
  });

  it("the mic is a real box of at least 44 by 44, named Ask by voice, and calls onMic only", () => {
    const onPress = vi.fn();
    const onMic = vi.fn();
    render(<SearchField placeholder={LINE} onPress={onPress} onMic={onMic} />);
    const mic = screen.getByRole("button", { name: "Ask by voice" });
    // Its own width and height, not a touch margin (a touch margin does nothing on web).
    expect(px(mic, "width")).toBeGreaterThanOrEqual(44);
    expect(px(mic, "height")).toBeGreaterThanOrEqual(44);
    fireEvent.click(mic);
    expect(onMic).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("the source gives the mic a width and height and no touch margin to lean on", () => {
    const src = readFileSync(resolve(pkg, "src/v2/structure.tsx"), "utf8");
    const fn = src.slice(src.indexOf("export function SearchField"), src.indexOf("/* ---------------- sheet"));
    expect(fn).toMatch(/aria-label="Ask by voice"[^>]*style=\{\{ width: 44, height: 44,/);
    expect(fn).not.toMatch(/hitSlop/);
  });

  it("a tap on the text calls onPress, and without onMic there is no mic button", () => {
    const onPress = vi.fn();
    render(<SearchField placeholder={LINE} onPress={onPress} />);
    fireEvent.click(screen.getByRole("button", { name: LINE }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Ask by voice" })).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("the line is kept to one line and can shrink, and so can the button it sits in", () => {
    render(<SearchField placeholder={LINE} onPress={() => undefined} onMic={() => undefined} />);
    const line = screen.getByText(LINE);
    const style = getComputedStyle(line);
    // One line on web: no wrap, cut with an ellipsis.
    expect(style.whiteSpace).toBe("nowrap");
    expect(style.textOverflow).toBe("ellipsis");
    expect(style.overflow).toBe("hidden");
    expect(style.flexShrink).toBe("1");
    const button = screen.getByRole("button", { name: LINE });
    expect(getComputedStyle(button).flexShrink).toBe("1");
    expect(px(button, "minWidth")).toBe(0);
  });

  it("keeps the default line", () => {
    render(<SearchField />);
    expect(screen.getByRole("button", { name: "Ask Plansy" })).toBeTruthy();
  });
});

describe("v2 sheet", () => {
  it("is a modal dialog with a close button and a light haptic when it opens", () => {
    const engine = vi.fn();
    const onClose = vi.fn();
    render(<HapticsProvider engine={engine}><Sheet inline open title="Booking details" onClose={onClose}><></></Sheet></HapticsProvider>);
    expect(screen.getByRole("dialog", { name: "Booking details" })).toBeTruthy();
    expect(engine).toHaveBeenCalledWith("light");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("renders nothing when closed", () => {
    const { container } = render(<Sheet inline open={false} title="x" onClose={() => undefined} />);
    expect(container.innerHTML).toBe("");
  });
});

describe("v2 Today feed (decision 42)", () => {
  const titles = ["Tonight near you", "Trending in Nairobi", "This weekend", "From your friends", "New this week", "Collections"];
  const regions = () => screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"));

  it("has the six sections in order", () => {
    expect(TODAY_SECTIONS.map((s) => s.title("Nairobi"))).toEqual(titles);
    render(<ThemeProvider theme="light"><TodayFeed data={SAMPLE_FEED} renderBuzz={storyBuzz} /></ThemeProvider>);
    expect(regions()).toEqual(titles);
  });

  it("names the city in the trending title (works worldwide)", () => {
    render(<TodayFeed data={SAMPLE_FEED} city="Lagos" />);
    expect(regions()[1]).toBe("Trending in Lagos");
  });

  it("puts the buzz label from the slot on each trending card, and none without the slot", () => {
    const { unmount } = render(<TodayFeed data={SAMPLE_FEED} renderBuzz={(t) => <span data-testid="buzz">{t.buzz}</span>} />);
    const trending = screen.getByRole("region", { name: "Trending in Nairobi" });
    expect(within(trending).getAllByTestId("buzz").map((b) => b.textContent)).toEqual(["150+ mentions", "Selling fast", "90+ mentions"]);
    unmount();
    render(<TodayFeed data={SAMPLE_FEED} />);
    expect(screen.queryAllByTestId("buzz")).toHaveLength(0);
  });

  it("See all on friends reports the friends section (the app opens Seen)", () => {
    const onSeeAll = vi.fn();
    render(<TodayFeed data={SAMPLE_FEED} onSeeAll={onSeeAll} />);
    fireEvent.click(screen.getByRole("link", { name: "See all: From your friends" }));
    expect(onSeeAll).toHaveBeenCalledWith("friends");
  });

  it("opens the tapped card with its section and id", () => {
    const onOpen = vi.fn();
    render(<TodayFeed data={SAMPLE_FEED} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: "Rooftops, 24 places" }));
    expect(onOpen).toHaveBeenCalledWith("collections", "c1");
  });

  it("while loading keeps all six sections in place", () => {
    render(<TodayFeed data={loadingFeed()} />);
    expect(regions()).toEqual(titles);
  });

  it("when empty shows only the friends section, with the brand's empty copy", () => {
    render(<TodayFeed data={emptyFeed()} />);
    expect(regions()).toEqual(["From your friends"]);
    expect(screen.getByText("Your feed is quiet. Add friends to see where they've been.")).toBeTruthy();
  });
});

describe("v2 large title", () => {
  it("collapses after the prototype's 52pt", () => {
    expect(LARGE_TITLE_COLLAPSE_AT).toBe(52);
  });
});

describe("v2 Take card accessible name (review p5kit-r1 major 2)", () => {
  it("the button's name holds the author, place, rating and review text", () => {
    render(<ThemeProvider theme="light"><TakeCard author={{ name: "Wanjiru" }} place="Lantern House" when="2h · with 3 friends" kind="Visit" rating={4.5} criteria="Drinks 5 · Vibe 5" text="Best cocktails in town." onPress={() => undefined} /></ThemeProvider>);
    const btn = screen.getAllByRole("button")[0]!;
    for (const part of ["Wanjiru", "Lantern House", "2h", "4.5 out of 5 stars", "Drinks 5", "Best cocktails in town."]) {
      expect(screen.getByRole("button", { name: new RegExp(part.replace(/[.]/g, "\\.")) })).toBe(btn);
    }
  });
});
