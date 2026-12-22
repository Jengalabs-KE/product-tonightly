// PF21: the phone's full-data screens (U1 board), one test for each state, light and dark, on the
// made-up fixture shared with the web. Missing data and old data included.
import { ThemeProvider as KitV2ThemeProvider } from "@tonightly/ui-native/v2";
import { LOW_DATA_BANNER } from "@tonightly/contracts";
import { loadU1, type U1Data, type U1Scenario } from "@tonightly/contracts/u1-fixture";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { router, searchParams } from "@/src/shell/__tests__/setup";
import { isU1On } from "../data";
import { EventView, EventsView, type EventsViewProps } from "../EventViews";
import { PlaceRoute, TrendingRoute } from "../index";
import { PlacePhotosView, PlaceSourcesView, PlaceView, type PlaceViewProps } from "../PlaceViews";
import { SourcesView } from "../SourcesView";
import { TrendWhyView, TrendingView, type TrendingViewProps } from "../TrendingViews";

// The app loads the fixture with `require`, which the test runner cannot do for a TypeScript package.
vi.mock("../fixture", async () => {
  const fixture = await import("@tonightly/contracts/u1-fixture");
  return { u1Fixture: () => fixture };
});

afterEach(() => {
  cleanup();
  delete process.env.EXPO_PUBLIC_STORE_BUILD;
  delete process.env.EXPO_PUBLIC_U1;
  for (const k of Object.keys(searchParams)) delete searchParams[k];
});

/** Thu 10 Dec 2026, 6pm in Nairobi. */
const NOW = new Date("2026-12-10T15:00:00Z");
const load = (s: U1Scenario = "ok") => loadU1(s, NOW);
const noop = () => undefined;
const POSTER = /@|posted by/i;
const route = (el: ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <KitV2ThemeProvider theme="light">{el}</KitV2ThemeProvider>
    </SafeAreaProvider>,
  );

describe("the switch (EXPO_PUBLIC_U1)", () => {
  it("without it the screens are not there at all", () => {
    route(<TrendingRoute />);
    expect(screen.queryByTestId("u1-trending")).toBeNull();
    expect(screen.getByTestId("not-found")).toBeTruthy();
  });

  it("the store build ignores it", () => {
    process.env.EXPO_PUBLIC_STORE_BUILD = "1";
    process.env.EXPO_PUBLIC_U1 = "fixtures";
    expect(isU1On()).toBe(false);
    route(<TrendingRoute />);
    expect(screen.getByTestId("not-found")).toBeTruthy();
  });

  it("with it, ?state= picks the board state", async () => {
    process.env.EXPO_PUBLIC_U1 = "fixtures";
    searchParams.state = "trends-paused";
    route(<TrendingRoute />);
    expect(await screen.findByTestId("trending-paused")).toBeTruthy();
    expect(screen.getByTestId("example-data").textContent).toContain("Example data."); // pf20: made-up data says so
  });

  it("a place that didn't load keeps its name and offers a retry", async () => {
    process.env.EXPO_PUBLIC_U1 = "fixtures";
    Object.assign(searchParams, { state: "error", placeId: "u1-mlima" });
    route(<PlaceRoute />);
    expect(await screen.findByText("Mlima Rooftop didn't load.")).toBeTruthy();
    expect(screen.getByText("Try again")).toBeTruthy();
  });
});

describe("moving on", () => {
  it("Add to plan opens the app's new plan screen, with no made-up id", async () => {
    process.env.EXPO_PUBLIC_U1 = "fixtures";
    searchParams.placeId = "u1-leaf";
    route(<PlaceRoute />);
    fireEvent.click(await screen.findByText("Add to plan"));
    expect(router.push).toHaveBeenCalledWith("/crew/pick/new-plan");
  });
});

describe.each(["light", "dark"] as const)("full-data screens (phone, %s)", (theme) => {
  const draw = (el: ReactElement) => render(<KitV2ThemeProvider theme={theme}>{el}</KitV2ThemeProvider>);

  const trending = (data: U1Data, props: Partial<TrendingViewProps> = {}) =>
    draw(<TrendingView data={data} area={null} now={NOW} onArea={noop} onOpen={noop} onEvents={noop} onExplore={noop} onSources={noop} onReload={noop} {...props} />);

  it("trending: rounded counts, their sources and time, and no poster", async () => {
    const onOpen = vi.fn();
    const { container } = trending(await load(), { onOpen });
    expect(screen.getByTestId("trending")).toBeTruthy();
    expect(screen.getByText("Updated 20 min ago · Counts this week")).toBeTruthy();
    expect(container.textContent).not.toMatch(POSTER);
    fireEvent.click(screen.getByTestId("trend-u1-mlima"));
    expect(onOpen).toHaveBeenCalledWith("u1-mlima");
  });

  it("trending, old counts: says from when, and offers a refresh", async () => {
    const onReload = vi.fn();
    trending(await load("stale"), { onReload });
    expect(screen.getByTestId("trending-stale")).toBeTruthy();
    expect(screen.getByText("These counts are from 2pm. Trends normally refresh every hour.")).toBeTruthy();
    fireEvent.click(screen.getByText("Refresh"));
    expect(onReload).toHaveBeenCalled();
  });

  it("trending, missing: nothing counted here, paused, one source paused, or did not load", async () => {
    const data = await load();
    trending(data, { area: "Nowhere" });
    expect(screen.getByTestId("trending-none")).toBeTruthy();
    expect(screen.queryByTestId("trend-u1-mlima")).toBeNull();
    cleanup();
    trending(await load("trends-paused"));
    expect(screen.getByText("Trends are paused.")).toBeTruthy();
    expect(screen.queryByText(/TikTok \d/)).toBeNull();
    cleanup();
    trending(await load("tiktok-paused"));
    expect(screen.getByTestId("trending-empty")).toBeTruthy();
    expect(screen.queryByText(/TikTok \d/)).toBeNull();
    cleanup();
    trending(await load("error"));
    expect(screen.getByText("Trending didn't load.")).toBeTruthy();
  });

  it("trending, offline: the saved time, never a newer claim", async () => {
    trending(await load("offline"));
    expect(screen.getByTestId("trending-offline")).toBeTruthy();
    expect(screen.getByText(/Saved at 5:12pm/)).toBeTruthy();
  });

  const why = async (s: U1Scenario, placeId = "u1-stage-nine", props: { onPlace?: (id: string) => void } = {}) =>
    draw(<TrendWhyView data={await load(s)} placeId={placeId} now={NOW} onPlace={noop} onTrending={noop} onExplore={noop} onReload={noop} {...props} />);

  it("why it's trending: counts by source, seven days and the check time", async () => {
    const onPlace = vi.fn();
    const { container } = await why("ok", "u1-stage-nine", { onPlace });
    expect(screen.getByTestId("trending-why")).toBeTruthy();
    expect(screen.getByText("Posts this week")).toBeTruthy();
    expect(screen.getByText("Checked 5:40pm. Numbers are rounded down.")).toBeTruthy();
    expect(screen.getByTestId("why-chart").getAttribute("aria-label")).toBeTruthy();
    expect(container.textContent).not.toMatch(POSTER);
    fireEvent.click(screen.getByTestId("why-place"));
    expect(onPlace).toHaveBeenCalledWith("u1-stage-nine");
  });

  it("why, old data: the hour the counts are from", async () => {
    await why("stale");
    expect(screen.getByTestId("why-stale")).toBeTruthy();
    expect(screen.getByText("These counts are from 2pm. Trends normally refresh every hour.")).toBeTruthy();
  });

  it("why, missing data: no counts, paused or did not load, and no number", async () => {
    await why("ok", "u1-nobody");
    expect(screen.getByTestId("why-missing")).toBeTruthy();
    expect(screen.queryByTestId("why-chart")).toBeNull();
    cleanup();
    await why("trends-paused");
    expect(screen.getByTestId("why-paused")).toBeTruthy();
    expect(screen.queryByTestId("why-chart")).toBeNull();
    cleanup();
    await why("error");
    expect(screen.getByTestId("why-error")).toBeTruthy();
  });

  const place = async (s: U1Scenario, placeId = "u1-mlima", props: Partial<PlaceViewProps> = {}) =>
    draw(<PlaceView data={await load(s)} placeId={placeId} now={NOW} lowData={false} onReload={noop} onBack={noop} onPhotos={noop} onSources={noop}
      onEvent={noop} onPlan={noop} onAsk={noop} onDirections={noop} onLowData={noop} alert={null} {...props} />);

  it("full place: every fact with its source and check date", async () => {
    const onEvent = vi.fn();
    await place("ok", "u1-mlima", { onEvent });
    expect(screen.getByTestId("place")).toBeTruthy();
    expect(screen.getByTestId("place-rating").textContent).toMatch(/4\.4.*1,200\+ ratings.*Google Maps.*7 Dec/);
    expect(screen.getByText("Hours")).toBeTruthy();
    expect(screen.getByText("Menu and prices")).toBeTruthy();
    fireEvent.click(screen.getByText("Sundowner set"));
    expect(onEvent).toHaveBeenCalledWith("u1-sundowner");
  });

  it("old place data: a warning, and no claim that it is open now", async () => {
    await place("ok", "u1-kona");
    expect(screen.getByTestId("place-stale")).toBeTruthy();
    expect(screen.getByText("We haven't checked this place for 3 weeks. Hours and prices may have changed.")).toBeTruthy();
    expect(screen.queryByText(/^Open now/)).toBeNull();
  });

  it("missing place data: nothing invented", async () => {
    await place("ok", "u1-leaf");
    expect(screen.getByTestId("place-bare")).toBeTruthy();
    for (const t of ["Hours", "Menu and prices", "What's on here"]) expect(screen.queryByText(t)).toBeNull();
    expect(screen.queryByTestId("place-rating")).toBeNull();
  });

  it("a place that isn't there, or no internet, is the error state", async () => {
    await place("ok", "u1-nobody");
    expect(screen.getByTestId("place-error")).toBeTruthy();
    cleanup();
    await place("offline");
    expect(screen.getByTestId("place-error")).toBeTruthy();
  });

  it("low data: photos load on tap", async () => {
    await place("ok", "u1-mlima", { lowData: true });
    expect(screen.getByText(LOW_DATA_BANNER, { exact: false })).toBeTruthy();
    expect(screen.getByText("Tap to load the photo")).toBeTruthy();
  });

  it("place sources and photos: each fact's source, and a missing fact says so", async () => {
    const data = await load();
    draw(<PlaceSourcesView data={data} placeId="u1-mlima" now={NOW} onReload={noop} onBack={noop} onAllSources={noop} />);
    expect(screen.getByTestId("place-sources")).toBeTruthy();
    expect(screen.getByText(/^— /)).toBeTruthy();
    cleanup();
    draw(<PlacePhotosView data={data} placeId="u1-mlima" now={NOW} lowData={false} onReload={noop} onBack={noop} />);
    expect(screen.getByTestId("place-photos")).toBeTruthy();
    cleanup();
    draw(<PlacePhotosView data={data} placeId="u1-leaf" now={NOW} lowData={false} onReload={noop} onBack={noop} />);
    expect(screen.getByText("No photos yet.")).toBeTruthy();
  });

  const events = async (s: U1Scenario, props: Partial<EventsViewProps> = {}) =>
    draw(<EventsView data={await load(s)} chip="next14" now={NOW} onChip={noop} onOpen={noop} onPlaces={noop} onSources={noop} onReload={noop} {...props} />);

  it("events: the list with price and source", async () => {
    await events("ok");
    expect(screen.getByTestId("events")).toBeTruthy();
    expect(screen.getByText("Benga Thursday")).toBeTruthy();
    expect(screen.getByText("Few left")).toBeTruthy();
  });

  it("events, old data: says when it was last updated", async () => {
    await events("stale");
    expect(screen.getByTestId("events-stale")).toBeTruthy();
    expect(screen.getByText(/^Updated yesterday/)).toBeTruthy();
  });

  it("events, missing: empty, source paused, offline and error", async () => {
    await events("quiet-tonight", { chip: "tonight" });
    expect(screen.getByTestId("events-empty")).toBeTruthy();
    cleanup();
    await events("ticket-paused", { chip: "tickets" });
    expect(screen.getByTestId("events-source-off")).toBeTruthy();
    expect(screen.queryByText("Benga Thursday")).toBeNull();
    cleanup();
    await events("offline");
    expect(screen.getByTestId("events-offline")).toBeTruthy();
    expect(screen.getByText(/^Saved at 5:12pm/)).toBeTruthy();
    cleanup();
    await events("error");
    expect(screen.getByTestId("events-error")).toBeTruthy();
  });

  const event = async (s: U1Scenario, eventId: string) =>
    draw(<EventView data={await load(s)} eventId={eventId} now={NOW} onBack={noop} onPlace={noop} onPlan={noop} onReload={noop} />);

  it("event page: price, source and check time; old, gone and failed are said plainly", async () => {
    await event("ok", "u1-benga");
    expect(screen.getByTestId("event-u1")).toBeTruthy();
    expect(screen.getByText("Price")).toBeTruthy();
    cleanup();
    await event("stale", "u1-benga");
    expect(screen.getByText(/yesterday/)).toBeTruthy();
    cleanup();
    await event("ticket-paused", "u1-benga");
    expect(screen.getByText("This event isn't listed now.")).toBeTruthy();
    cleanup();
    await event("error", "u1-benga");
    expect(screen.getByText("This event didn't load.")).toBeTruthy();
  });

  it("sources: the registry, a paused one says so, and an error", async () => {
    draw(<SourcesView data={await load()} onReload={noop} />);
    expect(screen.getByText("Open maps")).toBeTruthy();
    expect(screen.queryByText("Paused")).toBeNull();
    cleanup();
    draw(<SourcesView data={await load("instagram-waiting")} onReload={noop} />);
    expect(screen.getByText("Paused")).toBeTruthy();
    cleanup();
    draw(<SourcesView data={await load("error")} onReload={noop} />);
    expect(screen.getByTestId("sources-error")).toBeTruthy();
  });
});
