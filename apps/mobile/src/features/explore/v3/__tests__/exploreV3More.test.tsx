/**
 * pb3c, phone: the screens added after pb3b (consent, search, filters sheet, shelves), the map chips,
 * and the kit rules (one filled button per screen; real tap targets).
 */
import { C_LOC } from "@/src/shell/consents";
import { AREA_CHIPS, EXPLORE_AREAS, EXPLORE_NOW, EXPLORE_PLACES, EXPLORE_SHELVES, LIVE_MUSIC_OPEN, SAVED_LIST, searchExplore } from "@tonightly/contracts";
import { ThemeProvider, makeTheme } from "@tonightly/ui-native/v2";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ExploreArea, ExploreEmpty, ExploreError, ExploreFilters, ExploreFiltered, ExploreHome, ExploreLoading, ExploreLowData, ExploreMap, ExploreMapEmpty,
  ExploreMapOffline, ExploreMapPin, ExploreOffline, ExploreSearch, ExploreSearchEmpty, LocationConsent,
} from "..";

afterEach(cleanup);
const NOW = new Date(EXPLORE_NOW);
const west = EXPLORE_PLACES.filter((p) => p.area === "Westlands");
const themed = (el: ReactElement, theme: "light" | "dark" = "light") => <ThemeProvider theme={theme}>{el}</ThemeProvider>;
const press = (name: string | RegExp) => fireEvent.click(screen.getAllByRole("button", { name })[0]!);
const noop = () => {};

describe("map chips and Layers", () => {
  const map = (o: { chips?: string[]; onChip?: (c: string) => void } = {}) => render(themed(
    <ExploreMap pins={west.map((p) => ({ id: p.id, label: p.name }))} openNow={34} firstRow={west[0]!} now={NOW} located={false} chips={o.chips ?? []} onChip={o.onChip} />,
  ));
  it("a map chip fires onChip and shows as chosen when it is in chips", () => {
    const onChip = vi.fn();
    map({ chips: ["Rooftop"], onChip });
    press("Live music"); expect(onChip).toHaveBeenCalledWith("Live music");
    expect(screen.getByRole("button", { name: "Rooftop" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Open now" }).getAttribute("aria-pressed")).toBe("false");
  });
  it("there is no Layers button: nothing real sits behind it yet", () => {
    map();
    expect(screen.queryByRole("button", { name: "Layers" })).toBeNull();
  });
});

describe("empty screens read the chips", () => {
  it("the pointer uses the chip words", () => {
    render(themed(<ExploreEmpty area="Karen" chips={["Rooftop"]} words="rooftop" areas={[{ area: "Westlands", matches: 1 }]} />));
    expect(document.body.textContent).toContain("Westlands has 1 place with rooftop open now.");
  });
});

describe("home shelves", () => {
  const home = (onPlace = vi.fn()) => render(themed(
    <ExploreHome areas={EXPLORE_AREAS} chosenArea="Westlands" shelves={EXPLORE_SHELVES} places={EXPLORE_PLACES} now={NOW} onPlace={onPlace} />,
  ));
  it("draws the three shelves below By area, and no dead All areas link", () => {
    const { container } = home();
    const t = container.textContent ?? "";
    for (const s of EXPLORE_SHELVES) expect(t).toContain(s.title);
    expect(t.indexOf("By area")).toBeLessThan(t.indexOf("Trending places and events"));
    expect(t).toContain("Up 3x this week");
    expect(screen.queryByRole("button", { name: "All areas" })).toBeNull();
  });
  it("a shelf card opens its place", () => {
    const onPlace = vi.fn();
    home(onPlace);
    press(/^Garden House/); expect(onPlace).toHaveBeenCalledWith("p-garden");
  });
  it("no card carries more than one tag", () => {
    const { container } = home();
    const tagged = EXPLORE_SHELVES.flatMap((s) => s.items).filter((i) => i.tag);
    expect(tagged.length).toBeGreaterThan(0);
    for (const i of tagged) expect(container.textContent!.split(i.tag!).length - 1).toBe(1);
  });
});

describe("location consent", () => {
  it("shows the exact C-LOC words (a yes is recorded against that version), with a filled Allow and a plain Not now", () => {
    const onAllow = vi.fn(); const onNotNow = vi.fn();
    const { container } = render(themed(<LocationConsent onAllow={onAllow} onNotNow={onNotNow} />));
    for (const w of [C_LOC.title, C_LOC.body, C_LOC.yes, C_LOC.no, C_LOC.ifNo]) expect(container.textContent).toContain(w);
    press("Allow while using the app"); expect(onAllow).toHaveBeenCalled();
    press("Not now"); expect(onNotNow).toHaveBeenCalled();
  });

  it("a note (a failed save) shows with the buttons still there", () => {
    const { container } = render(themed(<LocationConsent note="We couldn't save that. Try again in a moment." />));
    expect(container.textContent).toContain("We couldn't save that. Try again in a moment.");
    expect(container.textContent).toContain(C_LOC.yes);
  });
});

describe("search", () => {
  const result = searchExplore("live music");
  it("shows the field with Cancel, removable Looking-for chips, places, Also and the foot", () => {
    const onCancel = vi.fn(); const onRemove = vi.fn(); const onPlace = vi.fn(); const onSubmit = vi.fn();
    const { container } = render(themed(<ExploreSearch q="live music" result={result} onCancel={onCancel} onRemove={onRemove} onPlace={onPlace} onSubmit={onSubmit} now={NOW} located={false} />));
    const t = container.textContent ?? "";
    expect(t).toContain("Looking for");
    expect(t).toContain("Also");
    expect(t).toContain("Showing going-out places only.");
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("live music");
    press("Cancel"); expect(onCancel).toHaveBeenCalled();
    press("Remove Live music"); expect(onRemove).toHaveBeenCalledWith("Live music");
    press(/^Skyline Terrace/); expect(onPlace).toHaveBeenCalledWith("p-sky");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "rooftop" } });
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Enter", code: "Enter", keyCode: 13 });
    expect(onSubmit).toHaveBeenCalledWith("rooftop");
  });
  it("search empty names the unmatched words and offers the area instead", () => {
    const r = searchExplore("zzzz");
    const onSearchArea = vi.fn(); const onCancel = vi.fn();
    const { container } = render(themed(<ExploreSearchEmpty q="zzzz" result={r} area="Westlands" onCancel={onCancel} onRemove={noop} onSubmit={noop} onSearchArea={onSearchArea} />));
    expect(container.textContent).toContain("No going-out places match");
    expect(container.textContent).toContain("zzzz");
    press("Search Westlands instead"); expect(onSearchArea).toHaveBeenCalledWith("Westlands");
    press("Cancel"); expect(onCancel).toHaveBeenCalled();
  });
});

describe("filters sheet", () => {
  it("ticks the chosen choice rows, toggles chips, applies and clears", () => {
    const onToggle = vi.fn(); const onApply = vi.fn(); const onClear = vi.fn(); const onBack = vi.fn();
    render(themed(<ExploreFilters chips={["Open now", "Rooftop"]} onToggle={onToggle} onApply={onApply} onClear={onClear} onBack={onBack} />));
    expect(screen.getByRole("button", { name: /Open now/ }).getAttribute("aria-label")).toMatch(/selected|chosen/i);
    press("Live music"); expect(onToggle).toHaveBeenCalledWith("Live music");
    press(/^Tonight/); expect(onToggle).toHaveBeenCalledWith("Tonight");
    press("Show results"); expect(onApply).toHaveBeenCalled();
    press("Clear all"); expect(onClear).toHaveBeenCalled();
    press("Back"); expect(onBack).toHaveBeenCalled();
  });
});

/* Every screen, for the kit rules. */
const SCREENS: Array<{ name: string; el: ReactElement }> = [
  { name: "home", el: <ExploreHome areas={EXPLORE_AREAS} chosenArea="Westlands" shelves={EXPLORE_SHELVES} places={EXPLORE_PLACES} now={NOW} /> },
  { name: "filtered", el: <ExploreFiltered chips={["Open now"]} rows={west} now={NOW} located={false} /> },
  { name: "area", el: <ExploreArea area="Westlands" areaChips={AREA_CHIPS} rows={west} openNow={34} now={NOW} located={false} /> },
  { name: "map", el: <ExploreMap pins={[]} openNow={3} firstRow={west[0]!} now={NOW} located={false} chips={[]} /> },
  { name: "pin", el: <ExploreMapPin place={west[0]!} now={NOW} located={false} /> },
  { name: "empty", el: <ExploreEmpty area="Karen" chips={["Open now", "Live music"]} areas={LIVE_MUSIC_OPEN} /> },
  { name: "map-empty", el: <ExploreMapEmpty area="Karen" areas={LIVE_MUSIC_OPEN} /> },
  { name: "offline", el: <ExploreOffline saved={SAVED_LIST} /> },
  { name: "map-offline", el: <ExploreMapOffline saved={SAVED_LIST} /> },
  { name: "error", el: <ExploreError area="Kilimani" areaChips={AREA_CHIPS} /> },
  { name: "low-data", el: <ExploreLowData rows={west} now={NOW} located={false} /> },
  { name: "loading", el: <ExploreLoading /> },
  { name: "consent", el: <LocationConsent /> },
  { name: "search", el: <ExploreSearch q="live music" result={searchExplore("live music")} now={NOW} located={false} /> },
  { name: "search-empty", el: <ExploreSearchEmpty q="zzzz" result={searchExplore("zzzz")} area="Westlands" /> },
  { name: "filters", el: <ExploreFilters chips={[]} /> },
];

describe("kit rules on every screen", () => {
  const px = (v: string) => (v.endsWith("px") ? Number.parseFloat(v) : 0);
  const height = (b: HTMLElement) => {
    const own = (e: HTMLElement) => { const cs = getComputedStyle(e); return Math.max(px(cs.height), px(cs.minHeight)); };
    return Math.max(own(b), ...Array.from(b.querySelectorAll<HTMLElement>("*")).map(own));
  };
  // The kit's glass buttons are 36 drawn and get their 44 from a hit area (hitSlop), which jsdom cannot measure.
  const GLASS = new Set(["Back", "Map", "Locate me", "Close"]);

  it("every tap target is 44 points high or more (glass buttons: 36 drawn, 44 by hit area)", () => {
    for (const s of SCREENS) {
      const { container } = render(themed(s.el));
      for (const b of Array.from(container.querySelectorAll<HTMLElement>('[role="button"]'))) {
        const label = b.getAttribute("aria-label") ?? "";
        expect(height(b), `${s.name}: ${label}`).toBeGreaterThanOrEqual(GLASS.has(label) ? 36 : 44);
      }
      cleanup();
    }
  });

  it("no screen has more than one filled button", () => {
    // A filled button is a button whose inner box carries the kit's primary fill.
    const probe = document.createElement("div");
    probe.style.backgroundColor = makeTheme("light").colors["primary-fill"];
    const fill = probe.style.backgroundColor;
    expect(fill).not.toBe("");
    for (const s of SCREENS) {
      const { container } = render(themed(s.el));
      const filled = Array.from(container.querySelectorAll<HTMLElement>('[role="button"]')).filter((b) => Array.from(b.querySelectorAll<HTMLElement>("*")).some((e) => e.style.backgroundColor === fill && (e.textContent ?? "") !== ""));
      expect(filled.map((b) => b.getAttribute("aria-label")), s.name).toSatisfy((l: unknown[]) => l.length <= 1);
      if (s.name === "consent" || s.name === "filters") expect(filled, s.name).toHaveLength(1);
      cleanup();
    }
  });
});
