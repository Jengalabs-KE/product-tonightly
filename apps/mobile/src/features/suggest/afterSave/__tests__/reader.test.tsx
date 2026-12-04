// pui15 fix1, finding 3: with a screen reader on, the tray stays 30 seconds and is announced once.
import { ThemeProvider } from "@tonightly/ui-native/v2";
import { act, cleanup, render, screen } from "@testing-library/react";
import { AccessibilityInfo } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";
import { memoryKv } from "@/src/shell/kv";
import { AfterSaveLayer } from "../AfterSaveHost";
import { AfterSaveController } from "../controller";
import { fixturePort } from "../fixturePort";
import { TRAY_MS, TRAY_READER_MS, WORDS } from "../model";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function open(o: { reader: boolean; name?: string }) {
  vi.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(o.reader);
  const say = vi.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
  vi.useFakeTimers({ shouldAdvanceTime: false });
  const ctl = new AfterSaveController({ port: fixturePort(), kv: memoryKv(), who: "u1", now: () => Date.parse("2026-12-04T18:00:00Z") });
  await ctl.load();
  await ctl.setTrayOn(true);
  render(
    <ThemeProvider theme="light">
      <AfterSaveLayer ctl={ctl} onUndo={() => undefined} />
    </ThemeProvider>,
  );
  await act(async () => {
    ctl.saved({ target: { placeId: "p-1" }, name: o.name });
    await vi.advanceTimersByTimeAsync(0);
  });
  // The toast ends (30 s with a reader, else 8): then the tray opens.
  await act(async () => void (await vi.advanceTimersByTimeAsync(o.reader ? 30000 : 8000)));
  expect(screen.getByTestId("after-save-tray")).toBeTruthy();
  const tray = () => say.mock.calls.map((c) => String(c[0])).filter((t) => t.startsWith("More like"));
  return { ctl, tray, advance: (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms))) };
}

describe("screen reader on", () => {
  it("keeps the tray at 8 seconds, closes it at 30, and announces it once with the name and count", async () => {
    const { tray, advance, ctl } = await open({ reader: true, name: "Lantern House" });
    expect(tray()).toEqual(["More like Lantern House, 3 ideas"]);
    await advance(TRAY_MS);
    expect(screen.getByTestId("after-save-tray")).toBeTruthy();
    await advance(TRAY_READER_MS - TRAY_MS - 1);
    expect(screen.getByTestId("after-save-tray")).toBeTruthy();
    await advance(1);
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
    expect(ctl.lastClose).toBe("timeout");
    expect(tray()).toHaveLength(1);
  });

  it("says 'More like this' when there is no name", async () => {
    const { tray } = await open({ reader: true });
    expect(tray()).toEqual(["More like this, 3 ideas"]);
  });

  it("× still closes it at once", async () => {
    const { ctl } = await open({ reader: true, name: "Lantern House" });
    act(() => void ctl.closeTray("x"));
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
  });
});

describe("screen reader off", () => {
  it("still closes the tray at 8 seconds", async () => {
    const { advance, ctl, tray } = await open({ reader: false, name: "Lantern House" });
    await advance(TRAY_MS - 1);
    expect(screen.getByTestId("after-save-tray")).toBeTruthy();
    await advance(1);
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
    expect(ctl.lastClose).toBe("timeout");
    expect(tray()).toHaveLength(1); // still announced once; the words are the same
    expect(WORDS.announce("A", 1)).toBe("More like A, 1 idea");
  });
});

describe("the controller", () => {
  it("unsaved() closes the toast for the same target only, and no tray follows", async () => {
    const ctl = new AfterSaveController({ port: fixturePort(), kv: memoryKv(), who: "u1" });
    await ctl.load();
    await ctl.setTrayOn(true);
    ctl.saved({ target: { placeId: "p-1" }, name: "X" });
    ctl.unsaved({ placeId: "p-2" });
    expect(ctl.getState().toast).toBeTruthy();
    ctl.unsaved({ eventId: "p-1" }); // an event with the same id text is another thing
    expect(ctl.getState().toast).toBeTruthy();
    ctl.unsaved({ placeId: "p-1" });
    expect(ctl.getState().toast).toBeNull();
    ctl.toastEnded();
    expect(ctl.getState().tray).toBeNull();
    ctl.dispose();
  });
});
