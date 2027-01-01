// @vitest-environment jsdom
// F3: a dot is picked first and says its name; only "Open" leaves the map. Every place here is made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExploreMap, type Pin } from "../components/ExploreMap";

// The map itself needs a graphics card: this stand-in keeps the marks and answers where a spot is on the screen.
const seen = vi.hoisted(() => ({ zoom: 12, on: {} as Record<string, () => void>, fit: 0, ease: [] as number[], fits: undefined as number | undefined }));
vi.mock("maplibre-gl/dist/maplibre-gl.css", () => ({}));
vi.mock("maplibre-gl", () => {
  class Bounds { extend() { return this; } }
  class GlMap {
    el: HTMLElement;
    constructor(o: { container: HTMLElement }) { this.el = o.container; }
    addControl() {}
    fitBounds() { seen.fit++; }
    cameraForBounds() { return seen.fits === undefined ? undefined : { zoom: seen.fits }; }
    easeTo(o: { zoom: number }) { seen.ease.push(o.zoom); }
    getZoom() { return seen.zoom; }
    project([lng, lat]: [number, number]) { return { x: lng * 100 * 2 ** (seen.zoom - 12), y: lat * 100 * 2 ** (seen.zoom - 12) }; }
    unproject() { return [0, 0]; }
    on(name: string, f: () => void) { seen.on[name] = f; }
    once() {}
    isStyleLoaded() { return false; }
    remove() { this.el.replaceChildren(); }
  }
  class Marker {
    el: HTMLElement;
    constructor(o: { element: HTMLElement }) { this.el = o.element; }
    setLngLat() { return this; }
    addTo(m: GlMap) { m.el.append(this.el); return this; }
    getElement() { return this.el; }
    remove() { this.el.remove(); }
  }
  class Control {}
  return { Map: GlMap, Marker, LngLatBounds: Bounds, AttributionControl: Control, NavigationControl: Control, setWorkerUrl() {} };
});

const pin = (id: string, lng: number, over: Partial<Pin> = {}): Pin => ({ id, name: `Test Bar ${id}`, href: `/places/${id}`, meta: "Drinks · Karen", lat: 0, lng, note: "Usually open now", ...over });
// a and b touch at the first zoom; c and d stand alone; e and f are at one door.
const PINS = [pin("a", 0), pin("b", 0.2), pin("c", 3), pin("d", 6, { kind: "event" }), pin("e", 9), pin("f", 9)];

let root: Root;
let box: HTMLElement;
beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = (() => ({ matches: false })) as never;
  Object.assign(seen, { zoom: 12, fit: 0, ease: [], fits: undefined });
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root.render(<ExploreMap pins={PINS} centre={{ lat: 0, lng: 0 }} />));
  await vi.waitFor(() => expect(marks().length).toBeGreaterThan(0));
});
afterEach(async () => { await act(async () => root.unmount()); box.remove(); });

const marks = () => [...box.querySelectorAll<HTMLElement>("[data-ids]")];
const mark = (ids: string) => marks().find((m) => m.dataset.ids === ids)!;
const card = () => box.querySelector('[data-testid="map-card"]')!;
/** A mouse or finger counts its taps in `detail`; a key press sends 0. */
const pick = (ids: string, detail = 1) => act(async () => { mark(ids).dispatchEvent(new MouseEvent("click", { bubbles: true, detail })); });

describe("the map's dots", () => {
  it("dots that touch are one circle with their number, which zooms in and parts", async () => {
    expect(marks().map((m) => m.dataset.ids)).toEqual(["a b", "c", "d", "e f"]);
    expect(mark("a b").textContent).toBe("2");
    expect(mark("a b").getAttribute("aria-label")).toBe("2 close together. Zoom in");
    const before = seen.fit;
    await pick("a b");
    expect(seen.fit).toBe(before + 1);
    seen.zoom = 14;
    await act(async () => seen.on.zoomend!());
    expect(marks().map((m) => m.dataset.ids)).toEqual(["a", "b", "c", "d", "e f"]);
  });

  it("the first tap picks the dot and shows its name; nothing opens until Open", async () => {
    expect(box.querySelector(".c-map a")).toBeNull();
    expect(card().textContent).toBe("");
    await pick("c");
    expect(card().textContent).toContain("Test Bar cDrinks · KarenUsually open now");
    expect(card().querySelector("a")!.getAttribute("href")).toBe("/places/c");
    expect(card().querySelector("a")!.getAttribute("aria-label")).toBe("Open Test Bar c");
    expect(mark("c").getAttribute("aria-pressed")).toBe("true");
    await pick("d");
    expect(card().textContent).not.toContain("Test Bar c");
    expect(card().textContent).toContain("Test Bar d");
    expect(mark("c").getAttribute("aria-pressed")).toBe("false");
  });

  it("two at one door show both names", async () => {
    await pick("e f");
    expect(card().textContent).toContain("Test Bar e");
    expect(card().textContent).toContain("Test Bar f");
  });

  it("with the keyboard: Enter goes on to Open, Escape shuts the card and goes back to the dot", async () => {
    mark("c").focus();
    await pick("c", 0);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Open Test Bar c");
    await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(card().textContent).toBe("");
    expect(document.activeElement).toBe(mark("c"));
  });

  it("the card has a close button, which goes back to the dot", async () => {
    await pick("c", 0);
    const x = card().querySelector<HTMLElement>('button[aria-label="Close"]')!;
    await act(async () => x.click());
    expect(card().textContent).toBe("");
    expect(document.activeElement).toBe(mark("c"));
  });

  it("a wide circle that fits no closer than now still goes one step in", async () => {
    seen.fits = 11.5;
    const before = seen.fit;
    await pick("a b");
    expect([seen.fit, seen.ease]).toEqual([before, [13]]);
    // Room to go closer: the whole circle is brought into view.
    seen.fits = 15;
    await pick("a b");
    expect(seen.fit).toBe(before + 1);
  });

  it("a dot says its name, facts and warning before it is picked", () => {
    expect(mark("c").getAttribute("aria-label")).toBe("Test Bar c. Drinks · Karen. Usually open now");
  });
});

describe("a few places in one building, some metres apart", () => {
  // At the closest zoom (18) this stand-in draws them 13 apart: less than a tap, so no zoom parts them.
  const TIGHT = [pin("g", 12), pin("h", 12.002), pin("i", 12.004), pin("far", 20)];
  beforeEach(async () => {
    await act(async () => root.render(<ExploreMap pins={TIGHT} centre={{ lat: 0, lng: 0 }} />));
    await vi.waitFor(() => expect(mark("g h i")).toBeTruthy());
  });
  const names = ["Test Bar g", "Test Bar h", "Test Bar i"];

  for (const zoom of [12, 15, 18]) for (const [by, detail] of [["finger or mouse", 1], ["keyboard", 0]] as const) {
    it(`at zoom ${zoom} the circle says that it lists its names, and does, by ${by}`, async () => {
      seen.zoom = zoom;
      await act(async () => seen.on.zoomend!());
      const at = seen.fit;
      expect(mark("g h i").getAttribute("aria-label")).toBe("3 at one spot. Show their names");
      mark("g h i").focus();
      await pick("g h i", detail);
      for (const n of names) expect(card().textContent).toContain(n);
      expect([...card().querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["/places/g", "/places/h", "/places/i"]);
      expect([seen.fit, seen.ease]).toEqual([at, []]);
      if (!detail) {
        expect(document.activeElement?.getAttribute("aria-label")).toBe("Open Test Bar g");
        await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
        expect(document.activeElement).toBe(mark("g h i"));
      }
    });
  }

  it("no circle at the closest zoom ever says to zoom in", async () => {
    seen.zoom = 18;
    await act(async () => seen.on.zoomend!());
    for (const m of marks()) expect(m.getAttribute("aria-label")).not.toContain("Zoom in");
  });
});
