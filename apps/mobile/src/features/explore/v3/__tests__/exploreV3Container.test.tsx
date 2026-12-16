/**
 * pb3c, phone: the container keeps the V3State, draws the screen for it, moves with `step`, and sends the two
 * exits (the place page, the Me low-data setting) to the app's own routes.
 */
import { cleanup, fireEvent, waitFor, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native/v2";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
const ask = vi.hoisted(() => vi.fn());
const recordYes = vi.hoisted(() => vi.fn());
vi.mock("../../hub/location", () => ({ deviceLocation: { ask } }));
vi.mock("../consent", () => ({ useRecordLocationYes: () => recordYes }));
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  return { useRouter: () => ({ push: push, back: vi.fn(), canGoBack: () => false }), useFocusEffect: (cb: () => void | (() => void)) => useEffect(() => cb(), [cb]) };
});

const { ExploreV3 } = await import("../ExploreV3");
const { parseV3 } = await import("@tonightly/contracts");
const { setLowData, resetLowData } = await import("../../../settings/lowData");
const mem = { get: async () => null, set: async () => undefined, remove: async () => undefined } as never;

beforeEach(() => { push.mockClear(); resetLowData(); ask.mockReset(); recordYes.mockReset(); recordYes.mockResolvedValue(true); });
afterEach(cleanup);
const themed = (el: ReactElement) => <ThemeProvider theme="light">{el}</ThemeProvider>;
const show = (raw: Record<string, string> = {}) => render(themed(<ExploreV3 initial={parseV3(raw)} />));
const press = (name: string | RegExp) => fireEvent.click(screen.getAllByRole("button", { name })[0]!);
const has = (id: string) => screen.queryByTestId(id) !== null;

describe("ExploreV3", () => {
  it("starts on the home and opens an area, then back", () => {
    show();
    expect(has("explore-home")).toBe(true);
    press(/^Kilimani/);
    expect(has("explore-area")).toBe(true);
    press("Back");
    expect(has("explore-home")).toBe(true);
  });

  it("the Filters chip opens the sheet; Show results applies the chips and Clear all clears them", () => {
    show();
    press("Filters");
    expect(has("explore-filters")).toBe(true);
    press("Rooftop"); press("Show results");
    expect(has("explore-filtered")).toBe(true);
    expect(document.body.textContent).toContain("Skyline Terrace");
    press("Reset");
    expect(has("explore-home")).toBe(true);
    press("Filters"); press("Clear all");
    expect(has("explore-home")).toBe(true);
  });

  it("a chip on the home narrows the list; Reset returns", () => {
    show();
    press("Live music");
    expect(has("explore-filtered")).toBe(true);
    press("Reset");
    expect(has("explore-home")).toBe(true);
  });

  it("an area with no match for the chips shows the empty screen, and Drop brings the list back", () => {
    show({ screen: "explore-area", area: "Karen", chips: "Open now,Live music" });
    expect(has("explore-empty")).toBe(true);
    expect(document.body.textContent).toContain("Westlands has 2 places with live music open now.");
    press('Drop "Open now"');
    expect(has("explore-empty")).toBe(true);
    press("Show Westlands");
    expect(has("explore-area")).toBe(true);
  });

  it("the map with no match shows the map-empty screen", () => {
    show({ screen: "explore-map", area: "Karen", chips: "Live music" });
    expect(has("explore-map-empty")).toBe(true);
  });

  it("map chips change the chips, and Locate me goes through the consent", () => {
    show({ screen: "explore-map", area: "Westlands" });
    press("Rooftop");
    expect(screen.getByRole("button", { name: "Rooftop" }).getAttribute("aria-pressed")).toBe("true");
    press("Locate me");
    expect(has("location-consent")).toBe(true);
    press("Not now");
    expect(has("explore-map")).toBe(true);
  });

  it("Allow asks the phone; a yes turns distances on, a no keeps them off", async () => {
    show({ screen: "explore-map", area: "Westlands" });
    ask.mockResolvedValueOnce(false);
    press("Locate me"); press("Allow while using the app");
    await waitFor(() => expect(has("explore-map")).toBe(true));
    expect(ask).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).not.toMatch(/\d(\.\d)? km/);
    ask.mockResolvedValueOnce(true);
    press("Locate me"); press("Allow while using the app");
    await waitFor(() => expect(document.body.textContent).toMatch(/\d(\.\d)? km|\d+ m\b/));
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("low data (the one switch, not the address): the map waits for a tap, lists and dates still show", async () => {
    await setLowData(true, mem);
    show({ screen: "explore-map", area: "Westlands" });
    expect(has("map-wait")).toBe(true);
    expect(document.body.textContent).toContain("The map loads when you tap it");
    expect(document.body.textContent).toMatch(/places open now/);
    press("Show map");
    expect(has("map-wait")).toBe(false);
    expect(has("explore-map")).toBe(true);
  });

  it("low data off: the map draws at once, with no waiting", () => {
    show({ screen: "explore-map", area: "Westlands" });
    expect(has("map-wait")).toBe(false);
  });

  it("low data: area rows have an icon tile in place of the art, and the address ?lowdata=1 counts too", () => {
    show({ screen: "explore-area", area: "Westlands", lowdata: "1" });
    const low = document.body.innerHTML; const lowText = document.body.textContent;
    cleanup();
    show({ screen: "explore-area", area: "Westlands" });
    const normal = document.body.innerHTML;
    expect(low).not.toBe(normal);
    expect(low.length).toBeLessThan(normal.length);   // art is bigger than a tile
    for (const w of ["Skyline Terrace", "Open till 1am", "Checked 8 Dec"]) { expect(lowText).toContain(w); expect(document.body.textContent).toContain(w); }   // names, status and dates stay
  });

  it("Allow records the yes to C-LOC before it asks the phone; a failed save asks nothing and says so", async () => {
    show({ screen: "explore-map", area: "Westlands" });
    recordYes.mockResolvedValueOnce(false);
    press("Locate me"); press("Allow while using the app");
    await waitFor(() => expect(document.body.textContent).toContain("We couldn't save that"));
    expect(has("location-consent")).toBe(true);
    expect(ask).not.toHaveBeenCalled();
    ask.mockResolvedValueOnce(true);
    press("Allow while using the app");
    await waitFor(() => expect(has("explore-map")).toBe(true));
    expect(recordYes).toHaveBeenCalledTimes(2);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(recordYes.mock.invocationCallOrder[1]!).toBeLessThan(ask.mock.invocationCallOrder[0]!);
  });

  it("two quick Allow taps record and ask once", async () => {
    show({ screen: "explore-map", area: "Westlands" });
    ask.mockResolvedValue(true);
    press("Locate me");
    press("Allow while using the app"); press("Allow while using the app");
    await waitFor(() => expect(has("explore-map")).toBe(true));
    expect(recordYes).toHaveBeenCalledTimes(1);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("Not now records nothing and asks nothing", () => {
    show({ screen: "explore-map", area: "Westlands" });
    press("Locate me"); press("Not now");
    expect(has("explore-map")).toBe(true);
    expect(recordYes).not.toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
  });

  it("T25: the shelves carry events that have not started; the one that started is not there", () => {
    show();
    const shelves = document.body.textContent ?? "";
    expect(shelves).toContain("Live music night at Blue Door");
    expect(shelves).toContain("Sunday choma brunch");
    expect(shelves).not.toContain("Rooftop sundowner");
    press(/Live music night at Blue Door/);
    expect(push).toHaveBeenCalledWith("/event/ev-jazz");
  });

  it("the map has event pins (rounded squares) beside the place dots, and a tapped event opens its page", () => {
    show({ screen: "explore-map", area: "Westlands" });
    expect(screen.queryAllByTestId("pin-event").length).toBe(2);
    expect(screen.queryAllByTestId("pin-place").length).toBeGreaterThan(2);
    press("Live music night at Blue Door");
    expect(push).toHaveBeenCalledWith("/event/ev-jazz");
    cleanup();
    show({ screen: "explore-map", area: "Karen" });
    expect(screen.queryAllByTestId("pin-event").length).toBe(0);
  });

  it("Show everyday places: the button under the results, the switch on the empty search; the address keeps it", () => {
    show({ screen: "search", q: "rooftop" });
    press("Show everyday places too");
    expect(document.body.textContent).toContain("Hide everyday places");
    cleanup();
    show({ screen: "search", q: "pharmacy" });
    expect(has("explore-search-empty")).toBe(true);
    fireEvent.click(screen.getByRole("switch", { name: /Show everyday places/ }));
    expect(has("explore-search")).toBe(true);
    expect(document.body.textContent).toContain("Westlands Pharmacy");
    press("Hide everyday places");
    expect(has("explore-search-empty")).toBe(true);
    cleanup();
    show({ screen: "search", q: "pharmacy", everyday: "1" });
    expect(document.body.textContent).toContain("Westlands Pharmacy");
  });

  it("search: type, see results, remove a chip, cancel; no match shows the empty search", () => {
    show();
    press(/Places, food/);
    expect(has("explore-search")).toBe(true);
    const box = screen.getByRole("searchbox");
    fireEvent.change(box, { target: { value: "live music" } });
    fireEvent.keyDown(box, { key: "Enter", code: "Enter", keyCode: 13 });
    expect(document.body.textContent).toContain("Looking for");
    press("Remove Live music");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzzz" } });
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Enter", code: "Enter", keyCode: 13 });
    expect(has("explore-search-empty")).toBe(true);
    press("Search Westlands instead");
    expect(has("explore-area")).toBe(true);
    cleanup();
    show({ screen: "search", q: "rooftop" });
    press("Cancel");
    expect(has("explore-home")).toBe(true);
  });

  it("a pin card opens the app's place page; the Low data Change opens Settings", () => {
    show({ screen: "explore-map-pin", pin: "p-sky" });
    press(/Skyline Terrace/);
    expect(push).toHaveBeenCalledWith("/place/p-sky?from=map");
    expect(has("explore-map-pin")).toBe(true);
    cleanup();
    show({ screen: "low-data" });
    press("Change");
    expect(push).toHaveBeenCalledWith("/settings");
  });

  it("offline, map offline and error reach their exits", () => {
    show({ screen: "explore-offline" });
    press("Map"); expect(has("explore-map-offline")).toBe(true);
    press("Try again"); expect(has("explore-map")).toBe(true);
    cleanup();
    show({ screen: "explore-error", area: "Kilimani" });
    press("Back to all areas"); expect(has("explore-home")).toBe(true);
  });
});
