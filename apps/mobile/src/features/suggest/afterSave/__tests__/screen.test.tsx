import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native/v2";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccessibilityInfo } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { hubFake } from "@/src/features/explore/__tests__/hubFake";
import { saveStore, useSaves } from "@/src/features/explore/hub/saves";
import { AfterSaveHost, AfterSaveLayer, notifyAfterSaveScroll } from "../AfterSaveHost";
import { AfterSaveController } from "../controller";
import { fixturePort } from "../fixturePort";
import { TRAY_MS, WORDS } from "../model";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const NOW0 = Date.parse("2026-12-04T18:00:00Z");

/* ---- the layer alone: words, buttons, each close path ---- */

async function layer(o: { on: boolean; reader?: boolean; onUndo?: (t: unknown) => void; onOpenItem?: (i: unknown) => void }) {
  // react-native-web answers "a screen reader is on" for everyone, which stretches the toast to 30 s.
  vi.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(o.reader === true);
  vi.useFakeTimers({ shouldAdvanceTime: false });
  const ctl = new AfterSaveController({ port: fixturePort(), kv: memoryKv(), who: "u1", now: () => NOW0 });
  await ctl.load();
  if (o.on) await ctl.setTrayOn(true);
  const onUndo = o.onUndo ?? vi.fn();
  const onOpenItem = o.onOpenItem ?? vi.fn();
  render(
    <ThemeProvider theme="light">
      <AfterSaveLayer ctl={ctl} onUndo={onUndo} onOpenItem={onOpenItem} />
    </ThemeProvider>,
  );
  return { ctl, onUndo, onOpenItem };
}
const save = async (ctl: AfterSaveController, name = "Lantern House") => {
  await act(async () => {
    ctl.saved({ target: { placeId: "p-1" }, name });
    await vi.advanceTimersByTimeAsync(0);
  });
};
const toastEnds = () => act(async () => void (await vi.advanceTimersByTimeAsync(8000)));

describe("default setting: only the toast", () => {
  it("shows the toast with Undo, and no tray when it ends", async () => {
    const { ctl } = await layer({ on: false });
    await save(ctl);
    expect(screen.getByText(WORDS.saved)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
    await toastEnds();
    expect(screen.queryByText(WORDS.saved)).toBeNull();
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
  });
});

describe("the tray, switched on", () => {
  it("comes after the toast with a title, 3 items with one reason each, × and the off line", async () => {
    const { ctl } = await layer({ on: true });
    await save(ctl);
    expect(screen.queryByTestId("after-save-tray")).toBeNull(); // not over the toast
    await toastEnds();
    expect(screen.queryByText(WORDS.saved)).toBeNull();
    expect(screen.getByText("More like Lantern House")).toBeTruthy();
    expect(screen.getAllByTestId(/^after-save-item-/)).toHaveLength(3);
    for (const reason of ["Open till 1am", "Best at sunset", "Under KSh 2,000 a head"]) expect(screen.getAllByText(reason)).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    expect(screen.getByRole("button", { name: WORDS.off })).toBeTruthy();
  });
  it("with a screen reader on, the toast stays 30 seconds (time to reach Undo) and the tray waits for it", async () => {
    const { ctl } = await layer({ on: true, reader: true });
    await save(ctl);
    await toastEnds();
    expect(screen.getByText(WORDS.saved)).toBeTruthy();
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
    await act(async () => void (await vi.advanceTimersByTimeAsync(22000)));
    expect(screen.queryByText(WORDS.saved)).toBeNull();
    expect(screen.getByTestId("after-save-tray")).toBeTruthy();
  });
  it("says 'More like this' when the screen gave no name", async () => {
    const { ctl } = await layer({ on: true });
    await act(async () => {
      ctl.saved({ target: { placeId: "p-2" } });
      await vi.advanceTimersByTimeAsync(8000);
    });
    expect(screen.getByText("More like this")).toBeTruthy();
  });
  it("Undo on the toast calls back with the target and no tray follows", async () => {
    const onUndo = vi.fn();
    const { ctl } = await layer({ on: true, onUndo });
    await save(ctl);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledWith({ placeId: "p-1" });
    await toastEnds();
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
  });
  it("× closes it", async () => {
    const { ctl } = await layer({ on: true });
    await save(ctl);
    await toastEnds();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
    expect(ctl.lastClose).toBe("x");
  });
  it("closes by itself after 8 seconds", async () => {
    const { ctl } = await layer({ on: true });
    await save(ctl);
    await toastEnds();
    await act(async () => void (await vi.advanceTimersByTimeAsync(TRAY_MS - 1)));
    expect(screen.getByTestId("after-save-tray")).toBeTruthy();
    await act(async () => void (await vi.advanceTimersByTimeAsync(1)));
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
    expect(ctl.lastClose).toBe("timeout");
  });
  it("closes on scroll", async () => {
    const { ctl } = await layer({ on: true });
    await save(ctl);
    await toastEnds();
    act(() => ctl.scroll(0));
    act(() => ctl.scroll(300));
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
    expect(ctl.lastClose).toBe("scroll");
  });
  it("'Don't show after saves' closes it and the next save shows the toast only", async () => {
    const { ctl } = await layer({ on: true });
    await save(ctl);
    await toastEnds();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: WORDS.off })));
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
    expect(ctl.getSettings().trayOn).toBe(false);
    await save(ctl);
    await toastEnds();
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
  });
  it("opening an item closes the tray and tells the screen which", async () => {
    const onOpenItem = vi.fn();
    const { ctl } = await layer({ on: true, onOpenItem });
    await save(ctl);
    await toastEnds();
    fireEvent.click(screen.getByTestId("after-save-item-fx-acacia-roof"));
    expect(onOpenItem).toHaveBeenCalledWith(expect.objectContaining({ id: "fx-acacia-roof" }));
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
  });
});

/* ---- the host: a real heart press reaches the toast ---- */

async function shell() {
  const api = hubFake();
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch as typeof fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  await session.startPhone(api.phone);
  await session.verifyPhone(api.phone, "123456");
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics: createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true }), prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  return { api, deps };
}

function Heart({ placeId }: { placeId: string }) {
  const saves = useSaves();
  return <button onClick={() => void saves.toggle({ placeId }, "Lantern House")}>{saves.isSaved({ placeId }) ? "Saved" : "Save"}</button>;
}

describe("AfterSaveHost with the real save hook", () => {
  beforeEach(() => saveStore.reset());
  it("a heart gives the toast; Undo takes the save back; the default shows no tray", async () => {
    const { api, deps } = await shell();
    const placeId = api.places[0]!.id;
    const realFetch = globalThis.fetch;
    globalThis.fetch = ((url: string, init?: RequestInit) => api.fetch(String(url).replace(/^\/api/, "http://api.test"), init)) as typeof fetch;
    try {
      render(
        <ThemeProvider theme="light">
          <ShellProvider deps={deps}>
            <Heart placeId={placeId} />
            <AfterSaveHost />
          </ShellProvider>
        </ThemeProvider>,
      );
      fireEvent.click(await screen.findByText("Save"));
      await screen.findByText(WORDS.saved);
      expect(screen.queryByTestId("after-save-tray")).toBeNull();
      expect(api.saves.size).toBe(1);
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
      await waitFor(() => expect(api.saves.size).toBe(0));
      expect(screen.queryByText(WORDS.saved)).toBeNull();
      // Turning a heart off is not a save: no toast.
      fireEvent.click(screen.getByText("Save"));
      await screen.findByText(WORDS.saved);
      fireEvent.click(await screen.findByText("Saved"));
      await waitFor(() => expect(api.saves.size).toBe(0));
      expect(notifyAfterSaveScroll).toBeTypeOf("function");
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
