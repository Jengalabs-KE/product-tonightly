/**
 * The Take composer and the comment box: nothing is sent before the community rules are accepted,
 * "Not now" keeps the typed words, "I agree" sends once, and the next send goes straight through.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { b17Harness } from "../../me/__tests__/harness";
import { MY_TAKE, PLACE } from "../../me/__tests__/b17Fake";
import { Composer } from "../../takes/Composer";
import { TakeView } from "../../takes/TakeView";
import { RULES_VERSION, rulesKey } from "../rules";
import { acceptRulesFor } from "../testing";

vi.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: vi.fn(async () => ({ granted: true })),
  setAudioModeAsync: vi.fn(async () => undefined),
  useAudioRecorder: () => ({ prepareToRecordAsync: async () => undefined, record: () => undefined, stop: async () => undefined, uri: "file:///voice.m4a" }),
}));
vi.mock("expo-image-picker", () => ({ launchImageLibraryAsync: vi.fn(async () => ({ canceled: true, assets: [] })) }));
vi.mock("expo-image-manipulator", () => ({ ImageManipulator: {}, SaveFormat: { JPEG: "jpeg" } }));
vi.mock("expo-file-system/legacy", () => ({ cacheDirectory: "file:///cache/", deleteAsync: vi.fn(async () => undefined) }));
vi.mock("expo-linking", () => ({ openURL: vi.fn(async () => true) }));

vi.setConfig({ testTimeout: 20_000 });

const tid = (id: string) => screen.getByTestId(id);
const press = (el: HTMLElement) => fireEvent.click(el);
const sheetOpen = () => screen.queryByTestId("rules-sheet") !== null;

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("posting a Take (createTake)", () => {
  async function composer() {
    const h = await b17Harness();
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    expect(await screen.findByText("How was Saffron Yard?")).toBeTruthy();
    press(tid("star-4"));
    fireEvent.change(tid("take-text"), { target: { value: "Lamb chops were unreal." } });
    return h;
  }

  it("the first post shows the rules and posts nothing; Not now keeps every word and star", async () => {
    const h = await composer();
    press(tid("post-take"));
    expect(await screen.findByTestId("rules-sheet")).toBeTruthy();
    expect(h.world.callsTo("POST", "/takes")).toHaveLength(0);
    press(tid("rules-not-now"));
    await waitFor(() => expect(sheetOpen()).toBe(false));
    expect(h.world.callsTo("POST", "/takes")).toHaveLength(0);
    expect((tid("take-text") as HTMLTextAreaElement).value).toBe("Lamb chops were unreal.");
    expect(tid("stars-label").textContent).toBe("Really good");
  });

  it("I agree posts once, even on a double tap, and keeps the yes for this account", async () => {
    const h = await composer();
    press(tid("post-take"));
    press(tid("post-take"));
    await screen.findByTestId("rules-sheet");
    expect(h.world.callsTo("POST", "/takes")).toHaveLength(0);
    press(tid("rules-agree"));
    press(tid("rules-agree"));
    await waitFor(() => expect(h.world.callsTo("POST", "/takes")).toHaveLength(1));
    expect(h.world.callsTo("POST", "/takes")[0]!.body).toMatchObject({ placeId: PLACE, overall: 4, text: "Lamb chops were unreal." });
    const kept = Object.entries(h.kv.data).filter(([k]) => k.startsWith(rulesKey("")));
    expect(kept).toEqual([[expect.stringContaining("tonightly.rules.accepted."), String(RULES_VERSION)]]);
  });

  it("a person who already said yes posts straight away, with no sheet", async () => {
    const h = await b17Harness();
    await acceptRulesFor(h.deps);
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    press(tid("star-5"));
    press(tid("post-take"));
    await waitFor(() => expect(h.world.callsTo("POST", "/takes")).toHaveLength(1));
    expect(sheetOpen()).toBe(false);
  });
});

describe("commenting on a Take (createTakeComment)", () => {
  async function takeView() {
    const h = await b17Harness();
    render(h.wrap(<TakeView takeId={MY_TAKE} />));
    expect(await screen.findByText("Was the band on?")).toBeTruthy();
    fireEvent.change(tid("comment-input"), { target: { value: "Yes, from 8." } });
    return h;
  }
  const comments = (h: Awaited<ReturnType<typeof b17Harness>>) => h.world.callsTo("POST", `/takes/${MY_TAKE}/comments`);

  it("the first comment shows the rules and sends nothing; Not now keeps the typed comment", async () => {
    const h = await takeView();
    press(tid("comment-send"));
    expect(await screen.findByTestId("rules-sheet")).toBeTruthy();
    expect(comments(h)).toHaveLength(0);
    press(tid("rules-not-now"));
    await waitFor(() => expect(sheetOpen()).toBe(false));
    expect(comments(h)).toHaveLength(0);
    expect((tid("comment-input") as HTMLInputElement).value).toBe("Yes, from 8.");
  });

  it("I agree sends the comment once, and the next comment goes straight through", async () => {
    const h = await takeView();
    press(tid("comment-send"));
    press(tid("comment-send"));
    await screen.findByTestId("rules-sheet");
    press(tid("rules-agree"));
    press(tid("rules-agree"));
    await waitFor(() => expect(comments(h)).toHaveLength(1));
    expect(comments(h)[0]!.body).toEqual({ body: "Yes, from 8." });
    await waitFor(() => expect((tid("comment-input") as HTMLInputElement).value).toBe(""));
    fireEvent.change(tid("comment-input"), { target: { value: "See you there." } });
    press(tid("comment-send"));
    await waitFor(() => expect(comments(h)).toHaveLength(2));
    expect(sheetOpen()).toBe(false);
  });

  it("reading is never blocked: the Take and its comments show before any yes", async () => {
    const h = await b17Harness();
    render(h.wrap(<TakeView takeId={MY_TAKE} />));
    expect(await screen.findByText("Was the band on?")).toBeTruthy();
    expect(sheetOpen()).toBe(false);
  });
});
