import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryKv } from "@/src/shell/kv";
import { AfterSaveController, afterSaveKeys, cleanItems } from "../controller";
import { FIXTURE_ITEMS, fixturePort } from "../fixturePort";
import { TRAY_GAP_MS, TRAY_ITEMS, TRAY_MS, TRAY_READER_MS, type AfterSaveItem, type MoreLikePort } from "../model";

const place = { placeId: "11111111-1111-4111-8111-111111111111" };
const other = { placeId: "22222222-2222-4222-8222-222222222222" };
const NOW0 = Date.parse("2026-12-04T18:00:00Z");

let clock = NOW0;
beforeEach(() => {
  vi.useFakeTimers();
  clock = NOW0;
});
afterEach(() => vi.useRealTimers());

const flush = async () => {
  await vi.advanceTimersByTimeAsync(0);
};

async function make(o: { on?: boolean; port?: MoreLikePort; kvSeed?: Record<string, string>; personalised?: boolean } = {}) {
  const kv = memoryKv(o.kvSeed);
  const c = new AfterSaveController({ port: o.port ?? fixturePort(), kv, who: "u1", now: () => clock, personalised: o.personalised });
  await c.load();
  if (o.on) await c.setTrayOn(true);
  return { c, kv };
}
/** A save, then the toast running out. */
async function saveAndToastEnds(c: AfterSaveController, target = place, name = "Lantern House") {
  c.saved({ target, name });
  await flush();
  c.toastEnded();
  await flush();
}

describe("default setting (Q9 not answered)", () => {
  it("is off, so only the toast shows and the port is never asked", async () => {
    const port = { moreLike: vi.fn(async () => FIXTURE_ITEMS) };
    const { c } = await make({ port });
    expect(c.getSettings().trayOn).toBe(false);
    c.saved({ target: place, name: "Lantern House" });
    await flush();
    expect(c.getState().toast).not.toBeNull();
    c.toastEnded();
    await flush();
    expect(c.getState().toast).toBeNull();
    expect(c.getState().tray).toBeNull();
    expect(port.moreLike).not.toHaveBeenCalled();
  });
  it("a broken saved value counts as off", async () => {
    const { c } = await make({ kvSeed: { [afterSaveKeys.settings("u1")]: "{nope" } });
    expect(c.getSettings().trayOn).toBe(false);
  });
});

describe("the tray, switched on", () => {
  it("opens after the toast, never over it, with 3 items and one reason each", async () => {
    const { c } = await make({ on: true });
    c.saved({ target: place, name: "Lantern House" });
    await flush();
    expect(c.getState().toast).not.toBeNull();
    expect(c.getState().tray).toBeNull(); // the toast is still up
    c.toastEnded();
    const tray = c.getState().tray;
    expect(tray?.name).toBe("Lantern House");
    expect(tray?.items).toHaveLength(TRAY_ITEMS);
    for (const it of tray!.items) expect(it.reason.text).toBeTruthy();
  });
  it("Undo on the toast: no tray follows", async () => {
    const { c } = await make({ on: true });
    c.saved({ target: place });
    await flush();
    expect(c.undo()).toEqual(place);
    c.toastEnded();
    await flush();
    expect(c.getState()).toEqual({ toast: null, tray: null });
  });
  it("waits for ideas that come late, and shows nothing if they fail or are empty", async () => {
    let release: (v: readonly AfterSaveItem[]) => void = () => undefined;
    const slow: MoreLikePort = { moreLike: () => new Promise((r) => (release = r)) };
    const { c } = await make({ on: true, port: slow });
    c.saved({ target: place });
    c.toastEnded();
    expect(c.getState().tray).toBeNull();
    release(FIXTURE_ITEMS);
    await flush();
    expect(c.getState().tray?.items).toHaveLength(3);

    const bad = await make({ on: true, port: { moreLike: async () => { throw new Error("down"); } } });
    await saveAndToastEnds(bad.c);
    expect(bad.c.getState().tray).toBeNull();
    const none = await make({ on: true, port: { moreLike: async () => [] } });
    await saveAndToastEnds(none.c);
    expect(none.c.getState().tray).toBeNull();
  });
  it("an answer for an older save is dropped", async () => {
    const releases: Array<(v: readonly AfterSaveItem[]) => void> = [];
    const { c } = await make({ on: true, port: { moreLike: () => new Promise((r) => releases.push(r)) } });
    c.saved({ target: place });
    c.saved({ target: other });
    releases[0]!(FIXTURE_ITEMS);
    await flush();
    c.toastEnded();
    expect(c.getState().tray).toBeNull();
  });
});

describe("each way to close", () => {
  async function open() {
    const m = await make({ on: true });
    await saveAndToastEnds(m.c);
    expect(m.c.getState().tray).not.toBeNull();
    return m.c;
  }
  it("× closes it", async () => {
    const c = await open();
    c.closeTray("x");
    expect(c.getState().tray).toBeNull();
    expect(c.lastClose).toBe("x");
  });
  it("8 seconds close it, and 7.9 do not", async () => {
    const c = await open();
    await vi.advanceTimersByTimeAsync(TRAY_MS - 100);
    expect(c.getState().tray).not.toBeNull();
    await vi.advanceTimersByTimeAsync(100);
    expect(c.getState().tray).toBeNull();
    expect(c.lastClose).toBe("timeout");
  });
  it("scrolling closes it, after the first reading sets where it began", async () => {
    const c = await open();
    c.scroll(100); // where the list was when the tray opened
    c.scroll(110); // a small move is not a scroll away
    expect(c.getState().tray).not.toBeNull();
    c.scroll(140);
    expect(c.getState().tray).toBeNull();
    expect(c.lastClose).toBe("scroll");
  });
  it("scrolling with no tray does nothing", async () => {
    const { c } = await make({ on: true });
    expect(() => c.scroll(500)).not.toThrow();
    expect(c.getState().tray).toBeNull();
  });
  it("closing stops the 8 second clock", async () => {
    const c = await open();
    c.closeTray("x");
    await vi.advanceTimersByTimeAsync(TRAY_MS * 2);
    expect(c.lastClose).toBe("x");
  });
});

describe("at most once in 10 minutes", () => {
  it("a second save inside 10 minutes gets the toast only; at 10 minutes the tray is back", async () => {
    const { c } = await make({ on: true });
    await saveAndToastEnds(c);
    expect(c.getState().tray).not.toBeNull();
    c.closeTray("x");

    clock += TRAY_GAP_MS - 1000;
    await saveAndToastEnds(c, other);
    expect(c.getState().tray).toBeNull();

    clock += 1000;
    await saveAndToastEnds(c, other);
    expect(c.getState().tray).not.toBeNull();
  });
  it("a tray that was asked for but not drawn does not use the 10 minutes up", async () => {
    const { c } = await make({ on: true, port: { moreLike: async () => [] } });
    await saveAndToastEnds(c);
    expect(c.mayShowTray()).toBe(true);
  });
  it("is kept on the phone: a restart inside 10 minutes does not reopen it", async () => {
    const first = await make({ on: true });
    await saveAndToastEnds(first.c);
    const again = new AfterSaveController({ port: fixturePort(), kv: first.kv, who: "u1", now: () => clock + 60_000 });
    await again.load();
    expect(again.getSettings().trayOn).toBe(true);
    expect(again.mayShowTray()).toBe(false);
  });
  it("a last time in the future (the clock moved back) does not lock it", async () => {
    const { c } = await make({ on: true, kvSeed: { [afterSaveKeys.lastTray("u1")]: String(NOW0 + 3_600_000) } });
    expect(c.mayShowTray()).toBe(true);
  });
  it("switching it off during the toast stops the tray", async () => {
    const { c } = await make({ on: true });
    c.saved({ target: place });
    await flush();
    await c.setTrayOn(false);
    c.toastEnded();
    expect(c.getState().tray).toBeNull();
  });
});

describe("unsave and a late answer (pui15 fix2)", () => {
  it("unsave after the toast ended and before the ideas arrive: no tray", async () => {
    let release: (v: readonly AfterSaveItem[]) => void = () => undefined;
    const { c } = await make({ on: true, port: { moreLike: () => new Promise((r) => (release = r)) } });
    c.saved({ target: place, name: "X" });
    c.toastEnded(); // the toast is gone, the ideas are still coming
    expect(c.getState().toast).toBeNull();
    c.unsaved(place);
    release(FIXTURE_ITEMS);
    await flush();
    expect(c.getState().tray).toBeNull();
  });
  it("unsave of the open tray's target closes it; another target does not", async () => {
    const { c } = await make({ on: true });
    await saveAndToastEnds(c);
    expect(c.getState().tray).not.toBeNull();
    c.unsaved(other);
    expect(c.getState().tray).not.toBeNull();
    c.unsaved({ eventId: place.placeId });
    expect(c.getState().tray).not.toBeNull();
    c.unsaved(place);
    expect(c.getState().tray).toBeNull();
  });
});

describe("a screen reader turned on with the tray open (pui15 fix2)", () => {
  it("lengthens it to what is left of 30 seconds", async () => {
    const { c } = await make({ on: true });
    await saveAndToastEnds(c);
    await vi.advanceTimersByTimeAsync(5000);
    c.setReader(true);
    await vi.advanceTimersByTimeAsync(TRAY_MS); // past the old 8 s
    expect(c.getState().tray).not.toBeNull();
    await vi.advanceTimersByTimeAsync(TRAY_READER_MS - 5000 - TRAY_MS - 1);
    expect(c.getState().tray).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(c.getState().tray).toBeNull();
    expect(c.lastClose).toBe("timeout");
  });
  it("turned off again, it shortens to what is left of 8 seconds", async () => {
    const { c } = await make({ on: true });
    c.setReader(true);
    await saveAndToastEnds(c);
    await vi.advanceTimersByTimeAsync(6000);
    c.setReader(false);
    await vi.advanceTimersByTimeAsync(1999);
    expect(c.getState().tray).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(c.getState().tray).toBeNull();
  });
});

describe("holding the tray open (pui15 fix2)", () => {
  it("focus or the pointer pauses the 8 seconds, and letting go resumes what is left", async () => {
    const { c } = await make({ on: true });
    await saveAndToastEnds(c);
    await vi.advanceTimersByTimeAsync(5000);
    c.holdTray("focus", true);
    c.holdTray("pointer", true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(c.getState().tray).not.toBeNull();
    c.holdTray("focus", false); // the pointer still holds it
    await vi.advanceTimersByTimeAsync(60_000);
    expect(c.getState().tray).not.toBeNull();
    c.holdTray("pointer", false);
    await vi.advanceTimersByTimeAsync(2999);
    expect(c.getState().tray).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(c.getState().tray).toBeNull();
  });
});

describe("Don't show after saves", () => {
  it("closes the tray, switches it off, keeps that on the phone, and the next save is toast only", async () => {
    const { c, kv } = await make({ on: true });
    await saveAndToastEnds(c);
    await c.dontShow();
    expect(c.getState().tray).toBeNull();
    expect(c.lastClose).toBe("off");
    expect(JSON.parse(kv.data[afterSaveKeys.settings("u1")]!)).toEqual({ trayOn: false });

    clock += TRAY_GAP_MS * 2;
    await saveAndToastEnds(c, other);
    expect(c.getState().tray).toBeNull();
    const reloaded = new AfterSaveController({ port: fixturePort(), kv, who: "u1", now: () => clock });
    await reloaded.load();
    expect(reloaded.getSettings().trayOn).toBe(false);
  });
  it("settings are per person", async () => {
    const { kv } = await make({ on: true });
    const other2 = new AfterSaveController({ port: fixturePort(), kv, who: "u2", now: () => clock });
    await other2.load();
    expect(other2.getSettings().trayOn).toBe(false);
  });
});

describe("cleanItems", () => {
  const item = (id: string, over: Partial<AfterSaveItem> = {}): AfterSaveItem => ({ id, kind: "place", title: `T ${id}`, reason: { code: "time.open_till", text: "Open till 1am" }, ...over });
  it("keeps 3, drops the saved place, repeats, empty titles and empty reasons", () => {
    const out = cleanItems(
      [item(place.placeId), item("a"), item("a"), item("b", { title: " " }), item("c", { reason: { code: "time.open_till", text: "  " } }), item("d"), item("e"), item("f")],
      { saved: place },
    );
    expect(out.map((i) => i.id)).toEqual(["a", "d", "e"]);
  });
  it("shows no personal reason unless personalisation is on, and never a sensitive one", () => {
    const personal = item("p", { reason: { code: "taste.likes", text: "You like rooftops" } });
    const sensitive = item("s", { reason: { code: "buzz.label", text: "Halal", sensitive: true } });
    expect(cleanItems([personal, sensitive, item("ok")]).map((i) => i.id)).toEqual(["ok"]);
    expect(cleanItems([personal, sensitive, item("ok")], { personalised: true }).map((i) => i.id)).toEqual(["p", "ok"]);
  });
  it("copes with junk", () => {
    expect(cleanItems([null, undefined, {} as AfterSaveItem, item("a")] as AfterSaveItem[]).map((i) => i.id)).toEqual(["a"]);
  });
});
