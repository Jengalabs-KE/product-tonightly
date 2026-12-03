import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import {
  LARGE_TITLE_COLLAPSE_AT, SAMPLE_FEED, Sheet, TakeCard, TABS, TODAY_SECTIONS, TabBar, TodayFeed, ThemeProvider, emptyFeed, loadingFeed,
  tokens, type TabKey,
} from "../src/v2";
import { StoryFrame, stories, storyBuzz } from "../src/v2/stories";

const pkg = resolve(import.meta.dirname, "..");

describe("v2 tokens", () => {
  it("are the brand v2 Cobalt tokens, copied unchanged from packages/tokens", () => {
    expect(tokens.theme.light.primary).toBe("#2457F5");
    expect(tokens.theme.dark.primary).toBe("#93B2FF");
    expect(() => execFileSync("node", ["scripts/sync-v2-tokens.mjs", "--check"], { cwd: pkg, stdio: "pipe" })).not.toThrow();
    expect(readFileSync(resolve(pkg, "src/v2/tokens.css"), "utf8")).toContain("--primary: #2457F5;");
  });

  it("the kit stylesheet writes no brand colour of its own (only token variables)", () => {
    const css = readFileSync(resolve(pkg, "src/v2/v2.css"), "utf8");
    const hex = css.match(/#[0-9a-fA-F]{3,8}(?![0-9a-zA-Z])/g) ?? [];
    // White and black are used only inside color-mix for glass, as in the prototype.
    expect([...new Set(hex)].sort()).toEqual(["#000", "#fff"]);
  });

  it("feed types and sample data are the same files as in the native kit", () => {
    for (const f of ["feed.ts", "sample.ts"]) {
      expect(readFileSync(resolve(pkg, "src/v2", f), "utf8")).toBe(readFileSync(resolve(pkg, "../ui-native/src/v2", f), "utf8"));
    }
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

  it("changes tab on click and with the arrow keys", () => {
    function Demo() {
      const [tab, setTab] = useState<TabKey>("today");
      return <TabBar active={tab} onChange={setTab} dots={["plans"]} />;
    }
    render(<Demo />);
    fireEvent.click(screen.getByRole("tab", { name: "Plans, new" }));
    expect(screen.getByRole("tab", { name: "Plans" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Plans" }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Activity" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Activity" }), { key: "ArrowLeft" });
    fireEvent.keyDown(screen.getByRole("tab", { name: "Plans" }), { key: "ArrowLeft" });
    fireEvent.keyDown(screen.getByRole("tab", { name: "Explore" }), { key: "ArrowLeft" });
    fireEvent.keyDown(screen.getByRole("tab", { name: "Today" }), { key: "ArrowLeft" });
    expect(screen.getByRole("tab", { name: "Me" }).getAttribute("aria-selected")).toBe("true");
  });
});

describe("v2 sheet", () => {
  it("is a modal dialog; the close button and Esc close it", () => {
    const onClose = vi.fn();
    render(<Sheet inline open title="Booking details" onClose={onClose}><p>Party of 5</p></Sheet>);
    expect(screen.getByRole("dialog", { name: "Booking details" })).toBeTruthy();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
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
    fireEvent.click(screen.getByRole("button", { name: "See all: From your friends" }));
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

describe("v2 accessibility", () => {
  it("every button, tab and image in every story has a name", () => {
    for (const story of stories) {
      const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
      for (const el of container.querySelectorAll("button, [role=tab], [role=img], [role=progressbar], [role=dialog]")) {
        const name = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim();
        expect({ story: story.id, el: el.outerHTML.slice(0, 80), named: name.length > 0 }).toMatchObject({ named: true });
      }
      for (const img of container.querySelectorAll("img")) expect(img.hasAttribute("alt")).toBe(true);
      for (const svg of container.querySelectorAll("svg")) expect(svg.closest("[aria-hidden=true]") ?? svg.getAttribute("aria-hidden")).toBeTruthy();
      unmount();
    }
  });
});

describe("v2 Take card accessible name (review p5kit-r1 major 2)", () => {
  it("the button's name holds the author, place, rating and review text", () => {
    render(<ThemeProvider theme="light"><TakeCard author={{ name: "Wanjiru" }} place="Lantern House" when="2h · with 3 friends" kind="Visit" rating={4.5} criteria="Drinks 5 · Vibe 5" text="Best cocktails in town." onClick={() => undefined} /></ThemeProvider>);
    const btn = screen.getAllByRole("button")[0]!;
    for (const part of ["Wanjiru", "Lantern House", "2h", "4.5 out of 5 stars", "Drinks 5", "Best cocktails in town."]) {
      expect(screen.getByRole("button", { name: new RegExp(part.replace(/[.]/g, "\\.")) })).toBe(btn);
    }
  });
});

describe("v2 sheet focus (review p5kit-r1 major 1)", () => {
  it("keeps focus in a field when the parent re-renders with a new onClose", () => {
    function Host() {
      const [v, setV] = useState("");
      return <Sheet inline open title="New plan" onClose={() => setV("")}><input aria-label="Name" value={v} onChange={(e) => setV(e.target.value)} /></Sheet>;
    }
    render(<Host />);
    const input = screen.getByLabelText("Name") as HTMLInputElement;
    input.focus();
    fireEvent.change(input, { target: { value: "a" } });
    fireEvent.change(input, { target: { value: "ab" } });
    expect(input.value).toBe("ab");
    expect(document.activeElement).toBe(input);
  });

  it("Esc calls the latest onClose", () => {
    const first = vi.fn(), second = vi.fn();
    const { rerender } = render(<Sheet inline open title="x" onClose={first}><p>a</p></Sheet>);
    rerender(<Sheet inline open title="x" onClose={second}><p>a</p></Sheet>);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
