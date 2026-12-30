// @vitest-environment jsdom
// F3: a dot is picked first and says its name; only "Open" leaves the map. Every place here is made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExploreMap, type Pin } from "../components/ExploreMap";

// The map itself needs a graphics card: this stand-in keeps the marks and answers where a spot is on the screen.
const seen = vi.hoisted(() => ({ zoom: 12, on: {} as Record<string, () => void>, fit: 0 }));
vi.mock("maplibre-gl/dist/maplibre-gl.css", () => ({}));
vi.mock("maplibre-gl", () => {
  class Bounds { extend() { return this; } }
  class GlMap {
    el: HTMLElement;
    constructor(o: { container: HTMLElement }) { this.el = o.container; }
    addControl() {}
    fitBounds() { seen.fit++; }
    getZoom() { return seen.zoom; }
    project([lng, lat]: [number, number]) { return { x: lng * 100 * 2 ** (seen.zoom - 12), y: lat * 100 * 2 ** (seen.zoom - 12) }; }
    unproject() { return [0, 0]; }
    on(name: string, f: () => void) { seen.on[name] = f; }
    once() {}
    isStyleLoaded() { return false; }
    remove() {}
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
  Object.assign(seen, { zoom: 12, fit: 0 });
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

  it("a dot says its name, facts and warning before it is picked", () => {
    expect(mark("c").getAttribute("aria-label")).toBe("Test Bar c. Drinks · Karen. Usually open now");
  });
});
