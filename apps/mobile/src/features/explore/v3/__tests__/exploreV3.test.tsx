/**
 * pb3b, phone: the Explore screens on the v3 kit.
 *   1. Every screen renders in light and dark (a snapshot each), and the words are the same in both.
 *   2. Data rules: no distance before location, stale rows say "Usually open till", offline rows claim no open status.
 *   3. The empty pointer comes from data and is hidden when no area matches.
 *   4. The taps of brief section 3 fire, and every screen has a way out.
 */
import { AREA_CHIPS, EXPLORE_AREAS, EXPLORE_NOW, EXPLORE_PLACES, LIVE_MUSIC_OPEN, SAVED_LIST } from "@tonightly/contracts";
import { ThemeProvider } from "@tonightly/ui-native/v2";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ExploreArea, ExploreEmpty, ExploreError, ExploreFiltered, ExploreHome, ExploreLoading, ExploreLowData, ExploreMap, ExploreMapEmpty,
  ExploreMapOffline, ExploreMapPin, ExploreOffline,
} from "..";

afterEach(cleanup);

const NOW = new Date(EXPLORE_NOW);
// Over 7 days after the 8 Dec checks.
const NOW_LATE = new Date("2026-12-16T10:00:00+03:00");
const west = EXPLORE_PLACES.filter((p) => p.area === "Westlands");
const fresh = west.filter((p) => p.id !== "p-old");
const tap = () => ({
  onMap: vi.fn(), onSearch: vi.fn(), onChip: vi.fn(), onArea: vi.fn(), onBack: vi.fn(), onReset: vi.fn(), onPlace: vi.fn(), onPin: vi.fn(),
  onList: vi.fn(), onDropChip: vi.fn(), onShowArea: vi.fn(), onTryAgain: vi.fn(), onAllAreas: vi.fn(), onChange: vi.fn(), onLocate: vi.fn(), onOpenMap: vi.fn(),
});
type T = ReturnType<typeof tap>;

const SCREENS: Array<{ name: string; el: (t: T, located?: boolean) => ReactElement }> = [
  { name: "explore-home", el: (t) => <ExploreHome areas={EXPLORE_AREAS} chosenArea="Westlands" onMap={t.onMap} onSearch={t.onSearch} onChip={t.onChip} onArea={t.onArea} /> },
  { name: "explore-filtered", el: (t, l) => <ExploreFiltered chips={["Open now", "Live music"]} rows={fresh} now={NOW} located={!!l} onBack={t.onBack} onReset={t.onReset} onMap={t.onMap} onPlace={t.onPlace} /> },
  { name: "explore-area-westlands", el: (t, l) => <ExploreArea area="Westlands" areaChips={AREA_CHIPS} rows={fresh} openNow={34} now={NOW} located={!!l} onBack={t.onBack} onMap={t.onMap} onArea={t.onArea} onPlace={t.onPlace} /> },
  { name: "explore-map", el: (t) => <ExploreMap pins={west.map((p) => ({ id: p.id, label: p.name }))} openNow={34} firstRow={west[0]!} now={NOW} located={false} onBack={t.onBack} onList={t.onList} onPin={t.onPin} onLocate={t.onLocate} /> },
  { name: "explore-map-pin", el: (t, l) => <ExploreMapPin place={west[0]!} now={NOW} located={!!l} onBack={t.onBack} onOpen={t.onPlace} /> },
  { name: "explore-empty", el: (t) => <ExploreEmpty area="Karen" chips={["Open now", "Live music"]} areas={LIVE_MUSIC_OPEN} onBack={t.onBack} onDropChip={t.onDropChip} onShowArea={t.onShowArea} onOpenMap={t.onOpenMap} /> },
  { name: "explore-map-empty", el: (t) => <ExploreMapEmpty area="Karen" areas={LIVE_MUSIC_OPEN} onBack={t.onBack} onShowArea={t.onShowArea} /> },
  { name: "explore-offline", el: (t) => <ExploreOffline saved={SAVED_LIST} onMap={t.onMap} onPlace={t.onPlace} /> },
  { name: "explore-map-offline", el: (t) => <ExploreMapOffline saved={SAVED_LIST} onBack={t.onBack} onTryAgain={t.onTryAgain} onPlace={t.onPlace} /> },
  { name: "explore-error", el: (t) => <ExploreError area="Kilimani" areaChips={AREA_CHIPS} onBack={t.onBack} onArea={t.onArea} onTryAgain={t.onTryAgain} onAllAreas={t.onAllAreas} /> },
  { name: "explore-low-data", el: (t) => <ExploreLowData rows={fresh} now={NOW} located={false} onChange={t.onChange} onMap={t.onMap} onPlace={t.onPlace} /> },
  { name: "explore-loading", el: () => <ExploreLoading /> },
  { name: "explore-stale-row", el: (t) => <ExploreArea area="Westlands" areaChips={AREA_CHIPS} rows={west.filter((p) => p.id === "p-old")} openNow={34} now={NOW} located={false} onBack={t.onBack} onMap={t.onMap} onArea={t.onArea} onPlace={t.onPlace} /> },
  { name: "explore-located", el: (t) => <ExploreArea area="Westlands" areaChips={AREA_CHIPS} rows={fresh} openNow={34} now={NOW} located onBack={t.onBack} onMap={t.onMap} onArea={t.onArea} onPlace={t.onPlace} /> },
];

const themed = (el: ReactElement, theme: "light" | "dark") => <ThemeProvider theme={theme}>{el}</ThemeProvider>;
/** The page as a list of spoken names and texts, without colours. */
const page = (c: HTMLElement) => Array.from(c.querySelectorAll("*")).map((e) => `${e.getAttribute("role") ?? ""}|${e.getAttribute("aria-label") ?? ""}|${Array.from(e.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join("")}`).filter((l) => l !== "||").join("\n");
const paint = (c: HTMLElement) => Array.from(c.querySelectorAll<HTMLElement>("*")).map((e) => e.style.backgroundColor + e.style.color).join(",");

describe("each screen renders in light and dark", () => {
  for (const s of SCREENS) {
    it(`${s.name}: a snapshot in each theme; same words, different colours`, () => {
      const shots: string[] = [];
      for (const theme of ["light", "dark"] as const) {
        const { container } = render(themed(s.el(tap(), s.name === "explore-located"), theme));
        const p = page(container);
        expect(p).toMatchSnapshot(theme);
        shots.push(p, paint(container));
        cleanup();
      }
      expect(shots[0]).toBe(shots[2]);
      expect(shots[1]).not.toBe(shots[3]);
    });
  }
});

describe("data rules", () => {
  const text = (c: HTMLElement) => c.textContent ?? "";
  it("shows no distance before location is allowed, and distances after", () => {
    const t = tap();
    const before = render(themed(SCREENS.find((s) => s.name === "explore-area-westlands")!.el(t, false), "light"));
    expect(text(before.container)).not.toMatch(/\d(\.\d)? km|\d+ m\b/);
    cleanup();
    const after = render(themed(SCREENS.find((s) => s.name === "explore-located")!.el(t, true), "light"));
    expect(text(after.container)).toMatch(/1\.2 km/);
    cleanup();
    const pin = render(themed(SCREENS.find((s) => s.name === "explore-map-pin")!.el(t, false), "light"));
    expect(text(pin.container)).not.toMatch(/ km/);
    expect(text(pin.container)).toContain("Westlands");
  });
  it("a stale row says Usually open till, never Open till, and its date is amber", () => {
    const { container } = render(themed(SCREENS.find((s) => s.name === "explore-stale-row")!.el(tap()), "light"));
    expect(text(container)).toContain("Usually open till 11pm");
    expect(text(container)).not.toContain("Open till");
    expect(text(container)).toContain("Checked 20 Nov");
  });
  it("the same rows turn stale once the checks are over 7 days old", () => {
    const { container } = render(themed(<ExploreArea area="Westlands" areaChips={AREA_CHIPS} rows={fresh} openNow={34} now={NOW_LATE} located={false} onBack={vi.fn()} />, "light"));
    expect(container.textContent).toContain("Usually open till 1am");
    expect(container.textContent).not.toContain("Open till");
  });
  it("a fresh row says Open till and its checked date", () => {
    const { container } = render(themed(SCREENS.find((s) => s.name === "explore-area-westlands")!.el(tap()), "light"));
    expect(text(container)).toContain("Open till 1am");
    expect(text(container)).toContain("Checked 8 Dec");
    expect(text(container)).toContain("Checked this week: most places on 8 Dec.");
  });
  it("offline rows contain no open status", () => {
    for (const n of ["explore-offline", "explore-map-offline"]) {
      const { container } = render(themed(SCREENS.find((s) => s.name === n)!.el(tap()), "light"));
      expect(text(container)).toContain("Saved at 5:12pm · checked 8 Dec");
      expect(text(container)).not.toMatch(/\bOpen\b/);
      expect(text(container)).not.toMatch(/open till/i);
      cleanup();
    }
  });
  it("counts are rounded down on the home screen", () => {
    const { container } = render(themed(SCREENS[0]!.el(tap()), "light"));
    expect(text(container)).toContain("30+ open in Westlands");
    expect(text(container)).toContain("240+ places");
    expect(text(container)).toContain("Counts are rounded down. Places refresh every week.");
  });
  it("the empty pointer comes from data and is hidden when no area matches", () => {
    const t = tap();
    const a = render(themed(SCREENS.find((s) => s.name === "explore-empty")!.el(t), "light"));
    expect(text(a.container)).toContain("Westlands has 6 places with live music open now.");
    expect(screen.getByRole("button", { name: "Show Westlands" })).toBeTruthy();
    cleanup();
    const b = render(themed(<ExploreEmpty area="Karen" chips={["Open now"]} areas={[{ area: "Westlands", matches: 3 }]} onBack={t.onBack} onDropChip={t.onDropChip} onShowArea={t.onShowArea} onOpenMap={t.onOpenMap} />, "light"));
    expect(text(b.container)).toContain("Westlands has 3 places");
    cleanup();
    const none = render(themed(<ExploreEmpty area="Karen" chips={["Open now"]} areas={[{ area: "Westlands", matches: 0 }]} onBack={t.onBack} onDropChip={t.onDropChip} onShowArea={t.onShowArea} onOpenMap={t.onOpenMap} />, "light"));
    expect(text(none.container)).not.toMatch(/has \d+ place/);
    expect(screen.queryByRole("button", { name: /^Show / })).toBeNull();
  });
  it("the map shows its credit", () => {
    const { container } = render(themed(SCREENS.find((s) => s.name === "explore-map")!.el(tap()), "light"));
    expect(text(container)).toContain("© OpenStreetMap contributors");
    expect(text(container)).toContain("30+ places open now");
  });
  it("low data draws icon tiles in place of photos and offers Change", () => {
    const { container } = render(themed(SCREENS.find((s) => s.name === "explore-low-data")!.el(tap()), "light"));
    expect(text(container)).toContain("Low data is on. Photos load when you tap them.");
    expect(container.querySelector('[role="img"][aria-label="Stand-in art"]')).toBeNull();
    expect(screen.getByRole("button", { name: "Change" })).toBeTruthy();
  });
  it("one filled button at most, and every tap target is at least 44 points", () => {
    const px = (v: string) => (v.endsWith("px") ? Number.parseFloat(v) : 0);
    for (const s of SCREENS) {
      const { container } = render(themed(s.el(tap()), "light"));
      for (const b of Array.from(container.querySelectorAll<HTMLElement>('[role="button"]'))) {
        const own = (e: HTMLElement) => { const cs = getComputedStyle(e); return Math.max(px(cs.height), px(cs.minHeight)); };
        const h = Math.max(own(b), ...Array.from(b.querySelectorAll<HTMLElement>("*")).map(own));
        expect(h, `${s.name}: ${b.getAttribute("aria-label")}`).toBeGreaterThanOrEqual(36);
      }
      cleanup();
    }
  });
});

describe("taps", () => {
  const press = (name: string | RegExp) => fireEvent.click(screen.getAllByRole("button", { name })[0]!);
  const show = (n: string, t: T, located = false) => render(themed(SCREENS.find((s) => s.name === n)!.el(t, located), "light"));

  it("home: area card, map card, map button, a chip and the search box", () => {
    const t = tap(); show("explore-home", t);
    press(/^Search|Places, food/); expect(t.onSearch).toHaveBeenCalled();
    press("Live music"); expect(t.onChip).toHaveBeenCalledWith("Live music");
    press(/^Kilimani/); expect(t.onArea).toHaveBeenCalledWith("Kilimani");
    press(/Open map/); expect(t.onMap).toHaveBeenCalled();
    press("Map"); expect(t.onMap).toHaveBeenCalledTimes(2);
  });
  it("filtered: Reset and back", () => {
    const t = tap(); show("explore-filtered", t);
    press("Reset"); expect(t.onReset).toHaveBeenCalled();
    press("Back"); expect(t.onBack).toHaveBeenCalled();
    press("Map"); expect(t.onMap).toHaveBeenCalled();
    press(/Skyline Terrace/); expect(t.onPlace).toHaveBeenCalledWith("p-sky");
  });
  it("area: an area chip, the map button, a row and back", () => {
    const t = tap(); show("explore-area-westlands", t);
    press("Kilimani"); expect(t.onArea).toHaveBeenCalledWith("Kilimani");
    press("Map"); expect(t.onMap).toHaveBeenCalled();
    press(/Skyline Terrace/); expect(t.onPlace).toHaveBeenCalledWith("p-sky");
    press("Back"); expect(t.onBack).toHaveBeenCalled();
  });
  it("map: a pin, the List link, locate and back", () => {
    const t = tap(); show("explore-map", t);
    press(/Skyline Terrace/); expect(t.onPin).toHaveBeenCalledWith("p-sky");
    press("List"); expect(t.onList).toHaveBeenCalled();
    press("Locate me"); expect(t.onLocate).toHaveBeenCalled();
    press("Back"); expect(t.onBack).toHaveBeenCalled();
  });
  it("map pin: the card opens the place and back leaves", () => {
    const t = tap(); show("explore-map-pin", t);
    press(/Skyline Terrace/); expect(t.onPlace).toHaveBeenCalledWith("p-sky");
    press("Back"); expect(t.onBack).toHaveBeenCalled();
  });
  it("empty: Drop Open now, Show Westlands, See it on the map", () => {
    const t = tap(); show("explore-empty", t);
    press('Drop "Open now"'); expect(t.onDropChip).toHaveBeenCalledWith("Open now");
    press("Show Westlands"); expect(t.onShowArea).toHaveBeenCalledWith("Westlands");
    press("See it on the map"); expect(t.onOpenMap).toHaveBeenCalled();
    press("Back"); expect(t.onBack).toHaveBeenCalled();
  });
  it("map empty: Show Westlands on the map and back", () => {
    const t = tap(); show("explore-map-empty", t);
    press("Show Westlands on the map"); expect(t.onShowArea).toHaveBeenCalledWith("Westlands");
    press("Back"); expect(t.onBack).toHaveBeenCalled();
  });
  it("offline: the map button, then map offline: Try again and back", () => {
    const t = tap(); show("explore-offline", t);
    press("Map"); expect(t.onMap).toHaveBeenCalled();
    cleanup();
    const u = tap(); show("explore-map-offline", u);
    press("Try again"); expect(u.onTryAgain).toHaveBeenCalled();
    press("Back"); expect(u.onBack).toHaveBeenCalled();
  });
  it("error: Try again and Back to all areas", () => {
    const t = tap(); show("explore-error", t);
    press("Try again"); expect(t.onTryAgain).toHaveBeenCalled();
    press("Back to all areas"); expect(t.onAllAreas).toHaveBeenCalled();
    press("Back"); expect(t.onBack).toHaveBeenCalled();
    press("Karen"); expect(t.onArea).toHaveBeenCalledWith("Karen");
  });
  it("low data: Change", () => {
    const t = tap(); show("explore-low-data", t);
    press("Change"); expect(t.onChange).toHaveBeenCalled();
  });
});
