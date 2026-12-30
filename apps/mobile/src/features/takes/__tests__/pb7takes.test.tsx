/**
 * pb7 Takes (prototype v3 `takes`, `takes-empty`, `take-posted`), on the fake API.
 *   - The feed: Friends first, Near you, Yours; vibe chips filter the feed in place; the empty state asks for a Take.
 *   - Posting: "Your Take is up" with Undo for 10 seconds; Undo deletes it and keeps the words.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AccessibilityInfo } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { wired } from "@/src/shell/__tests__/wired";
import { Composer } from "../Composer";
import { TakesFeed, UNDO_MS, undoOpen, vibesIn } from "../Feed";
import { MY_TAKE, PLACE, TAKE, take } from "../../me/__tests__/b17Fake";
import { b17Harness } from "../../me/__tests__/harness";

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
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const press = (el: HTMLElement) => fireEvent.click(el);
const tid = (id: string) => screen.getByTestId(id);
/** Taps what a wait has found, once it can take the tap. */
const tap = async (found: Promise<HTMLElement>) => {
  const el = await found;
  wired();
  press(el);
};
/** Your own Take's menu, by its whole name: the card is drawn before the place's name is read. */
const openMenu = () => tap(screen.findByLabelText("More for your Take at Saffron Yard"));

describe("rules", () => {
  it("Undo is open for 10 seconds after posting", () => {
    expect(UNDO_MS).toBe(10_000);
    expect(undoOpen(1_000, 1_000 + 9_999)).toBe(true);
    expect(undoOpen(1_000, 1_000 + 10_000)).toBe(false);
  });

  it("the vibe chips come from the Takes on screen, each once, in first-seen order", () => {
    const a = take({ id: "a", tags: ["live-music", "chill"] });
    const b = take({ id: "b", tags: ["chill", "rooftop"] });
    expect(vibesIn([a, b])).toEqual(["live-music", "chill", "rooftop"]);
  });
});

describe("the Takes feed", () => {
  it("opens on Friends with friends' Takes; Yours shows your own; Near you says it opens soon", async () => {
    const h = await b17Harness();
    render(h.wrap(<TakesFeed />));
    expect(await screen.findByTestId(`takes-card-${TAKE}`)).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Friends" }).getAttribute("aria-selected")).toBe("true");
    press(screen.getByRole("tab", { name: "Yours" }));
    expect(await screen.findByTestId(`takes-card-${MY_TAKE}`)).toBeTruthy();
    expect(screen.queryByTestId(`takes-card-${TAKE}`)).toBeNull();
    press(screen.getByRole("tab", { name: "Near you" }));
    expect(await screen.findByText(/Takes near you open soon/)).toBeTruthy();
  });

  it("a vibe chip filters the feed in place, and tapping it again clears it", async () => {
    const h = await b17Harness();
    h.world.takes.set("ffffffff-0000-4000-8000-000000000001", take({ id: "ffffffff-0000-4000-8000-000000000001", tags: ["rooftop"] }));
    render(h.wrap(<TakesFeed />));
    await screen.findByTestId(`takes-card-${TAKE}`);
    const chips = screen.getByRole("group", { name: "Vibes" });
    const rooftop = "takes-card-ffffffff-0000-4000-8000-000000000001";
    expect(screen.getByTestId(rooftop)).toBeTruthy();
    press(within(chips).getByText("Vegan options"));
    expect(screen.getByTestId(`takes-card-${TAKE}`)).toBeTruthy();
    expect(screen.queryByTestId(rooftop)).toBeNull();
    press(within(chips).getByText("Vegan options"));
    expect(screen.getByTestId(`takes-card-${TAKE}`)).toBeTruthy();
    expect(screen.getByTestId(rooftop)).toBeTruthy();
  });

  it("with no friends' Takes, shows the empty art and Leave a Take", async () => {
    const h = await b17Harness();
    h.world.seenEmpty = true;
    render(h.wrap(<TakesFeed />));
    expect(await screen.findByText("No Takes from friends yet")).toBeTruthy();
    press(screen.getByText("Leave a Take"));
    expect(router.push).toHaveBeenCalledWith("/explore");
  });

  it("the plus button leads to a place to write about", async () => {
    const h = await b17Harness();
    render(h.wrap(<TakesFeed />));
    press(await screen.findByLabelText("Leave a Take"));
    expect(router.push).toHaveBeenCalledWith("/explore");
  });
});

describe("Friends pages on, and your own Takes have a menu", () => {
  it("More Takes brings the next page of the friends' feed", async () => {
    const h = await b17Harness();
    h.world.seenPages = 2;
    render(h.wrap(<TakesFeed />));
    await screen.findByTestId(`takes-card-${TAKE}`);
    press(screen.getByText("More Takes"));
    expect(await screen.findByTestId("takes-card-eeeeeeee-0000-4000-8000-000000000002")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("More Takes")).toBeNull());
  });

  const T = (n: number) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;

  it("page 0 with only visits and a next page loads on to the Takes", async () => {
    const h = await b17Harness();
    h.world.seenScript = [[["visit", "v0"]], [["visit", "v1"]], [["take", T(1)]], [["take", T(2)]]];
    render(h.wrap(<TakesFeed />));
    expect(await screen.findByTestId(`takes-card-${T(1)}`)).toBeTruthy();
    expect(h.world.callsTo("GET", "/me/seen").map((c) => c.path)).toHaveLength(3);
    expect(screen.queryByText("No Takes from friends yet")).toBeNull();
    press(screen.getByText("More Takes"));
    expect(await screen.findByTestId(`takes-card-${T(2)}`)).toBeTruthy();
  });

  it("after the cap with only visits, More Takes shows under the empty state and reads on", async () => {
    const h = await b17Harness();
    h.world.seenScript = [[["visit", "v0"]], [["visit", "v1"]], [["visit", "v2"]], [["take", T(3)]]];
    render(h.wrap(<TakesFeed />));
    expect(await screen.findByText("No Takes from friends yet")).toBeTruthy();
    expect(h.world.callsTo("GET", "/me/seen")).toHaveLength(3);
    press(screen.getByText("More Takes"));
    expect(await screen.findByTestId(`takes-card-${T(3)}`)).toBeTruthy();
  });

  it("a tap on More Takes whose next page holds only visits reads on to the later Takes", async () => {
    const h = await b17Harness();
    h.world.seenScript = [[["take", T(1)]], [["visit", "v1"]], [["take", T(2)]]];
    render(h.wrap(<TakesFeed />));
    await screen.findByTestId(`takes-card-${T(1)}`);
    press(screen.getByText("More Takes"));
    expect(await screen.findByTestId(`takes-card-${T(2)}`)).toBeTruthy();
    expect(screen.getByTestId(`takes-card-${T(1)}`)).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("More Takes")).toBeNull());
  });

  it("a page 1 that repeats a page-0 Take shows it once", async () => {
    const h = await b17Harness();
    h.world.seenScript = [[["take", T(1)]], [["take", T(1)], ["take", T(2)]]];
    render(h.wrap(<TakesFeed />));
    await screen.findByTestId(`takes-card-${T(1)}`);
    press(screen.getByText("More Takes"));
    await screen.findByTestId(`takes-card-${T(2)}`);
    expect(screen.getAllByTestId(`takes-card-${T(1)}`)).toHaveLength(1);
  });

  it("a failed More Takes shows the error and keeps page 0", async () => {
    const h = await b17Harness();
    h.world.seenPages = 2;
    h.world.failing.add("GET /me/seen?page=1");
    render(h.wrap(<TakesFeed />));
    await screen.findByTestId(`takes-card-${TAKE}`);
    press(screen.getByText("More Takes"));
    await waitFor(() => expect(h.world.callsTo("GET", "/me/seen").length).toBeGreaterThan(0));
    expect(await screen.findByText(/went wrong|try again|couldn/i)).toBeTruthy();
    expect(screen.getByTestId(`takes-card-${TAKE}`)).toBeTruthy();
    expect(screen.getByText("More Takes")).toBeTruthy();
  });

  it("a failed delete leaves the card in place and shows the error", async () => {
    const h = await b17Harness();
    h.world.failing.add("DELETE /takes/:id");
    render(h.wrap(<TakesFeed />));
    await tap(screen.findByText("Yours"));
    await screen.findByTestId(`takes-card-${MY_TAKE}`);
    await openMenu();
    await tap(screen.findByTestId("your-take-delete"));
    await tap(screen.findByTestId("your-take-delete-confirm"));
    expect(await screen.findByText(/went wrong|try again|couldn/i)).toBeTruthy();
    expect(screen.getByTestId(`takes-card-${MY_TAKE}`)).toBeTruthy();
    expect(h.world.takes.has(MY_TAKE)).toBe(true);
  });

  it("Yours: the … menu edits, or deletes after asking", async () => {
    const h = await b17Harness();
    render(h.wrap(<TakesFeed />));
    await tap(screen.findByText("Yours"));
    await screen.findByTestId(`takes-card-${MY_TAKE}`);
    await openMenu();
    await tap(screen.findByText("Edit"));
    expect(router.push).toHaveBeenCalledWith(expect.stringContaining(`edit=${MY_TAKE}`));
    await openMenu();
    await tap(screen.findByTestId("your-take-delete"));
    await tap(screen.findByTestId("your-take-delete-confirm"));
    await waitFor(() => expect(screen.queryByTestId(`takes-card-${MY_TAKE}`)).toBeNull());
    expect(h.world.calls.some((c) => c.method === "DELETE" && c.path === `/takes/${MY_TAKE}`)).toBe(true);
  });
});

describe("posting with Undo", () => {
  it("says the Take is up, and See your Take opens it", async () => {
    const h = await b17Harness();
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    press(tid("star-4"));
    fireEvent.change(tid("take-text"), { target: { value: "Great nyama." } });
    press(tid("post-take"));
    const toast = await screen.findByTestId("take-posted");
    expect(await within(toast).findByText("Your Take is up. Anyone can see it.")).toBeTruthy();
    press(within(toast).getByText("See your Take"));
    expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/seen\?view=take&id=/));
  });

  it("Undo deletes the Take and keeps the words in the form", async () => {
    const h = await b17Harness();
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    press(tid("star-4"));
    fireEvent.change(tid("take-text"), { target: { value: "Great nyama." } });
    press(tid("post-take"));
    press(within(await screen.findByTestId("take-posted")).getByText("Undo"));
    await waitFor(() => expect(h.world.calls.some((c) => c.method === "DELETE" && c.path.startsWith("/takes/"))).toBe(true));
    await waitFor(() => expect(screen.queryByTestId("take-posted")).toBeNull());
    expect((tid("take-text") as HTMLTextAreaElement).value).toBe("Great nyama.");
    expect(router.replace).not.toHaveBeenCalledWith(expect.stringMatching(/view=take&id=/));
  });

  it("a slow Undo is never cut off by the 10 seconds running out", async () => {
    const h = await b17Harness();
    let release = () => undefined as void;
    h.world.deleteGate = new Promise<void>((r) => { release = r; });
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    press(tid("star-4"));
    fireEvent.change(tid("take-text"), { target: { value: "Great nyama." } });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    press(tid("post-take"));
    press(within(await screen.findByTestId("take-posted")).getByText("Undo"));
    await vi.advanceTimersByTimeAsync(UNDO_MS + 2_000);
    expect(router.replace).not.toHaveBeenCalledWith(expect.stringMatching(/view=take&id=/));
    release();
    await waitFor(() => expect(screen.queryByTestId("take-posted")).toBeNull());
    expect((tid("take-text") as HTMLTextAreaElement).value).toBe("Great nyama.");
    expect(router.replace).not.toHaveBeenCalledWith(expect.stringMatching(/view=take&id=/));
  });

  it("once posted, the form is locked and the news is read out", async () => {
    const say = vi.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    const h = await b17Harness();
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    press(tid("star-4"));
    press(tid("post-take"));
    await screen.findByTestId("take-posted");
    await waitFor(() => expect(say).toHaveBeenCalledWith("Your Take is up. Anyone can see it."));
    expect(tid("take-text").closest('[aria-hidden="true"]')).toBeTruthy();
    expect((tid("take-text") as HTMLTextAreaElement).readOnly).toBe(true);
    press(within(tid("take-posted")).getByText("Undo"));
    await waitFor(() => expect(screen.queryByTestId("take-posted")).toBeNull());
    expect(tid("take-text").closest('[aria-hidden="true"]')).toBeNull();
    expect((tid("take-text") as HTMLTextAreaElement).readOnly).toBe(false);
  });

  it("after 10 seconds the toast goes and the Take opens", async () => {
    const h = await b17Harness();
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    press(tid("star-4"));
    press(tid("post-take"));
    await screen.findByTestId("take-posted");
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/view=take&id=/)), { timeout: UNDO_MS + 3_000 });
  });
});

// Who sees a new Take follows the person's own setting, in the web's words (takes/_lib/compose.ts).
describe("who sees a new Take", () => {
  const stars = " Its stars still count in the place's rating, without your name.";
  it.each([
    ["everyone", "Anyone can see this Take, with your name and photos.", "Your Take is up. Anyone can see it."],
    ["friends", `Only friends can see this Take, with your name and photos: people you follow who follow you back.${stars}`, "Your Take is up. Only friends can see it."],
    ["only_me", `Only you can see this Take, photos included.${stars}`, "Your Take is saved. Only you can see it."],
  ] as const)("set to %s: says so before posting and after", async (takes, before, after) => {
    const say = vi.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    say.mockClear();
    const h = await b17Harness();
    h.world.profilePrivacy.takes = takes;
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    expect(await within(tid("take-who-sees")).findByText(before)).toBeTruthy();
    press(tid("star-4"));
    press(tid("post-take"));
    expect(await within(await screen.findByTestId("take-posted")).findByText(after)).toBeTruthy();
    await waitFor(() => expect(say).toHaveBeenCalledWith(after));
  });

  it("promises nothing it does not know while the setting can't be read", async () => {
    const h = await b17Harness();
    h.world.notServed.add("GET /me/profile");
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    expect(within(tid("take-who-sees")).getByText("Unless you changed it, anyone can see this Take, with your name and photos.")).toBeTruthy();
    press(tid("star-4"));
    press(tid("post-take"));
    expect(await within(await screen.findByTestId("take-posted")).findByText("Your Take is up. Unless you changed it, anyone can see it.")).toBeTruthy();
  });
});
