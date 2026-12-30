/**
 * B17's screens on a fake API (react-native-web in jsdom): what each one sends, what it never
 * sends, and what a person sees when a route is not switched on yet.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ApiCallError } from "@tonightly/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { wired } from "@/src/shell/__tests__/wired";
import { Gate } from "@/src/shell/Gate";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider } from "@/src/shell/Shell";
import { ActivityScreen } from "../../activity";
import { saveStore, useSaves } from "../../explore/hub/saves";
import { fakeAreaId } from "@/src/shell/__tests__/fakeApi";
import { SettingsPageView as SettingsScreen } from "../../settings";
import { stopHomeSafeRetries } from "../../night/data/homeSafeTell";
import { loadHomeSafe, saveHomeSafe } from "../../night/data/store";
import { DataPage } from "../../settings/Data";
import { phonePushSwitch } from "../../settings/pushSwitch";
import { removeExportFiles } from "../../settings/rights";
import { resetLowData, setLowData } from "../../settings/lowData";
import { Composer } from "../../takes/Composer";
import { TakeBlock } from "../../takes/TakeBlock";
import { TakeView } from "../../takes/TakeView";
import { SeenFeedScreen } from "../../seen/Feed";
import { nav } from "../nav";
import { CrewsList, UserProfile } from "../People";
import { MeProfile } from "../Profile";
import { MeStack } from "./meStack";
import { CREW_A, CREW_B, FRIEND, MY_TAKE, NOTICE, PLACE, PLAN, TAKE, take } from "./b17Fake";
import { PlanTake } from "../../takes/PlanTake";
import { b17Harness } from "./harness";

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
// This phone allows notifications (the web build, which jsdom loads, never does).
vi.mock("@/src/shell/notifications", async (real) => ({ ...(await real<typeof import("@/src/shell/notifications")>()), pushAllowed: async () => true }));

// Whole-screen flows on a shared, busy machine can run past vitest's default 5 s.
vi.setConfig({ testTimeout: 20_000 });

const tid = (id: string) => screen.getByTestId(id);
const byText = (t: string | RegExp) => screen.getByText(t);
const press = (el: HTMLElement) => fireEvent.click(el);
const disabled = (el: HTMLElement) => el.getAttribute("aria-disabled") === "true";

beforeEach(() => {
  vi.clearAllMocks();
  resetLowData();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Take composer", () => {
  it("posts stars, a tag, a detail and words, then opens the new Take", async () => {
    const h = await b17Harness();
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    expect(await screen.findByText("How was Saffron Yard?")).toBeTruthy();
    expect(disabled(tid("post-take"))).toBe(true);
    press(tid("star-4"));
    expect(tid("stars-label").textContent).toBe("Really good");
    press(await screen.findByText("Delicious"));
    press(tid("details-toggle"));
    press(await screen.findByTestId("dot-Food-5"));
    fireEvent.change(tid("take-text"), { target: { value: "Lamb chops were unreal." } });
    press(tid("post-take"));
    await waitFor(() => expect(h.world.callsTo("POST", "/takes")).toHaveLength(1));
    expect(h.world.callsTo("POST", "/takes")[0]!.body).toEqual({ placeId: PLACE, overall: 4, criteria: { food: 5 }, text: "Lamb chops were unreal.", tags: ["delicious"] });
    // pb7: "Your Take is up" with Undo first; See your Take opens it.
    press(within(await screen.findByTestId("take-posted")).getByText("See your Take"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/seen\?view=take&id=/)));
    expect(await h.events()).toContainEqual(["review_started", { mode: "text" }]);
  });

  it("voice notes open soon: no C-MIC question, no yes recorded, no phone pop-up", async () => {
    const h = await b17Harness();
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    await waitFor(() => expect(disabled(tid("voice"))).toBe(false));
    wired();
    press(tid("voice"));
    expect(await screen.findByText(/Voice notes open soon/)).toBeTruthy();
    expect(screen.queryByTestId("ask-microphone")).toBeNull();
    expect(h.api.callsTo("/me/consents")).toHaveLength(0);
    expect(h.media.micPermission).not.toHaveBeenCalled();
  });

  it("a voice note becomes Tilly's draft beside the transcript; her stars are offered, not applied", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "microphone", granted: true, wordingVersion: "c-mic-1", surface: "ios.take" } });
    h.api.calls.length = 0;
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    await waitFor(() => expect(disabled(tid("voice"))).toBe(false));
    wired();
    let t = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => t);
    await act(async () => press(await screen.findByTestId("voice")));
    expect(h.media.micPermission).toHaveBeenCalled();
    expect(await screen.findByText(/Recording/, undefined, { timeout: 10000 })).toBeTruthy();
    t += 3000;
    await act(async () => press(tid("voice")));
    await waitFor(() => expect(screen.queryByTestId("transcript"), document.body.textContent?.slice(0, 1500)).toBeTruthy(), { timeout: 10000 });
    expect(byText("“Eh the nyama was soft sana”")).toBeTruthy();
    expect((tid("take-text") as HTMLTextAreaElement).value).toBe("The nyama choma was really tender.");
    expect(h.world.callsTo("POST", "/me/uploads")[0]!.body).toEqual({ purpose: "take_voice", contentType: "audio/m4a", bytes: 4321 });
    expect(h.world.callsTo("POST", "/takes/drafts")[0]!.body).toEqual({ placeId: PLACE, audioPath: expect.stringMatching(/\.m4a$/), seconds: 3 });
    // Sent, so the recording is deleted from the phone (C-MIC: "the recording is deleted").
    await waitFor(() => expect(h.media.discard).toHaveBeenCalledWith("file:///voice.m4a"));
    // Tilly heard 4.5 stars: offered as a chip, the stars stay empty until the person picks.
    expect(tid("stars-label").textContent).toBe("Tap the stars");
    press(byText("Tilly heard 4.5 stars. Use it?"));
    expect(tid("stars-label").textContent).toBe("Loved it");
    press(tid("post-take"));
    await waitFor(() => expect(h.world.callsTo("POST", "/takes")).toHaveLength(1));
    expect(h.world.callsTo("POST", "/takes")[0]!.body).toMatchObject({ overall: 4.5, draftId: "55555555-5555-4555-8555-555555555555", language: "en" });
    expect(await h.events()).toEqual(expect.arrayContaining([["voice_recorded", { seconds: 3 }], ["review_started", { mode: "voice" }]]));
  });

  it("voice notes say they open soon when the draft route is not there, and nothing is kept", async () => {
    const h = await b17Harness();
    h.world.notServed.add("POST /takes/drafts");
    await h.deps.api.call("recordConsent", { body: { type: "microphone", granted: true, wordingVersion: "c-mic-1", surface: "ios.take" } });
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    await waitFor(() => expect(h.api.calls.filter((c) => c.path === "/me/consents" && c.method === "GET").length).toBeGreaterThan(0));
    await waitFor(() => expect(disabled(tid("voice"))).toBe(false));
    wired();
    let t = 2_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => t);
    await act(async () => press(tid("voice")));
    t += 2000;
    await act(async () => press(tid("voice")));
    expect(await screen.findByText(/Voice notes open soon/)).toBeTruthy();
    expect(screen.queryByTestId("transcript")).toBeNull();
    // Not sent, and not kept on the phone either.
    await waitFor(() => expect(h.media.discard).toHaveBeenCalledWith("file:///voice.m4a"));
  });

  it("Visited: one yes to C-LOC goes straight to the phone's pop-up and the check", async () => {
    const h = await b17Harness();
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    await waitFor(() => expect(disabled(tid("check-here"))).toBe(false));
    wired();
    press(tid("check-here"));
    press(await screen.findByTestId("ask-location-yes"));
    await waitFor(() => expect(h.media.here).toHaveBeenCalledTimes(1));
    expect(h.media.locationPermission).toHaveBeenCalledTimes(1);
    expect(h.api.callsTo("/me/consents").map((c) => (c.body as { type: string }).type)).toEqual(["location"]);
    wired();
    expect(screen.queryByTestId("ask-location")).toBeNull();
  });

  it("with C-MIC already yes, the phone is still asked before recording (new phone, reinstall)", async () => {
    const h = await b17Harness({ media: { micPermission: vi.fn(async () => false) } });
    await h.deps.api.call("recordConsent", { body: { type: "microphone", granted: true, wordingVersion: "c-mic-1", surface: "ios.take" } });
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    await waitFor(() => expect(disabled(tid("voice"))).toBe(false));
    wired();
    press(tid("voice"));
    expect(await screen.findByText(/Your phone said no/)).toBeTruthy();
    expect(h.media.micPermission).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Recording/)).toBeNull();
  });

  it("a second tap on a consent card while the first answer saves is dropped: one row, no pop-up after a No", async () => {
    const h = await b17Harness();
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    await waitFor(() => expect(disabled(tid("check-here"))).toBe(false));
    wired();
    press(tid("check-here"));
    press(await screen.findByTestId("ask-location-yes"));
    press(tid("ask-location-no"));
    await waitFor(() => expect(h.media.locationPermission).toHaveBeenCalledTimes(1));
    expect(h.api.callsTo("/me/consents").map((c) => (c.body as { granted: boolean }).granted)).toEqual([true]);
  });

  it("From a Plan's \"How was it?\" link, the composer opens on the place the Plan chose", async () => {
    const h = await b17Harness();
    render(h.wrap(<PlanTake planId={PLAN} />));
    expect(await screen.findByText("How was Saffron Yard?")).toBeTruthy();
    press(tid("star-4"));
    press(tid("post-take"));
    await waitFor(() => expect(h.world.callsTo("POST", "/takes")[0]?.body).toEqual({ placeId: PLACE, overall: 4, planId: PLAN }));
  });

  it("a Plan that chose nothing says so and offers the Plan", async () => {
    const h = await b17Harness();
    render(h.wrap(<PlanTake planId="77777777-7777-4777-8777-000000000099" />));
    expect(await screen.findByTestId("plan-take-none")).toBeTruthy();
    void h;
  });

  it("a voice draft never replaces or relabels words the person already typed; Tilly's version is offered", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "microphone", granted: true, wordingVersion: "c-mic-1", surface: "ios.take" } });
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    fireEvent.change(tid("take-text"), { target: { value: "Great lamb." } });
    await waitFor(() => expect(disabled(tid("voice"))).toBe(false));
    wired();
    let t = 3_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => t);
    await act(async () => press(tid("voice")));
    t += 3000;
    await act(async () => press(tid("voice")));
    expect(await screen.findByTestId("tilly-offer")).toBeTruthy();
    expect((tid("take-text") as HTMLTextAreaElement).value).toBe("Great lamb.");
    expect(screen.queryByText("Tilly's tidy-up (edit anything)")).toBeNull();
    expect(screen.queryByText(/Tilly tidied your voice note/)).toBeNull();
    press(tid("use-tilly"));
    expect((tid("take-text") as HTMLTextAreaElement).value).toBe("The nyama choma was really tender.");
    expect(screen.getByText("Tilly's tidy-up (edit anything)")).toBeTruthy();
  });

  it("Close asks before dropping a written Take", async () => {
    const h = await b17Harness();
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    press(tid("star-3"));
    press(screen.getAllByLabelText("Close")[0]!);
    expect(await screen.findByText("Drop this Take?")).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
    press(tid("discard-confirm"));
    expect(router.back).toHaveBeenCalled();
    void h;
  });

  it("says photo uploads open soon when the upload route is not there, and still posts", async () => {
    const h = await b17Harness();
    h.world.notServed.add("POST /me/uploads");
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    press(tid("add-photos"));
    expect(await screen.findByText(/Photo uploads open soon/)).toBeTruthy();
    expect(h.media.upload).not.toHaveBeenCalled();
    press(tid("star-5"));
    expect(disabled(tid("post-take"))).toBe(false);
  });

  it("re-draws a picked photo before it leaves the phone, then sends its path", async () => {
    const h = await b17Harness();
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    press(tid("add-photos"));
    await waitFor(() => expect(h.media.upload).toHaveBeenCalledWith(expect.anything(), "file:///photo-1.jpg.clean.jpg", "image/jpeg"));
    expect(h.media.cleanPhoto).toHaveBeenCalledWith("file:///photo-1.jpg");
    expect(h.world.callsTo("POST", "/me/uploads")[0]!.body).toEqual({ purpose: "take_photo", contentType: "image/jpeg", bytes: 1234 });
  });

  it("a photo that was cleared before posting is the one marked, also with a failed one before it (pxbill)", async () => {
    const h = await b17Harness({ media: {
      pickPhotos: vi.fn(async () => ["file:///photo-1.jpg", "file:///photo-2.jpg", "file:///photo-3.jpg"]),
      upload: vi.fn(async (_link: unknown, uri: string) => { if (uri.includes("photo-1")) throw new Error("upload failed"); }),
    } });
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    press(tid("add-photos"));
    await waitFor(() => expect(h.media.upload).toHaveBeenCalledTimes(3));
    press(tid("star-5"));
    await waitFor(() => expect(disabled(tid("post-take"))).toBe(false));
    h.world.cleared.push(1);
    // The refusal comes in inside act, here and below, so the button that is free again also takes the next tap.
    await act(async () => press(tid("post-take")));
    expect(await screen.findByText("A photo waited too long and was cleared. Remove it and add it again.")).toBeTruthy();
    const sent = (n: number) => (h.world.callsTo("POST", "/takes")[n]!.body as { photos: { path: string }[] }).photos.map((p) => p.path);
    expect(sent(0)).toHaveLength(2);
    // Both that can't be posted are marked: the one that never uploaded and the cleared one.
    expect(screen.getAllByLabelText("Photo, failed to upload")).toHaveLength(2);
    press(tid("post-take"));
    await waitFor(() => expect(h.world.callsTo("POST", "/takes")).toHaveLength(2));
    expect(sent(1)).toEqual([sent(0)[0]]); // the right one was marked: the good photo still goes
  });

  it("leaves no photo copies on the phone once the composer closes", async () => {
    const h = await b17Harness();
    const view = render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    press(tid("add-photos"));
    await waitFor(() => expect(h.media.upload).toHaveBeenCalled());
    expect(h.media.discard).not.toHaveBeenCalled();
    view.unmount();
    expect(h.media.discard).toHaveBeenCalledWith("file:///photo-1.jpg");
    expect(h.media.discard).toHaveBeenCalledWith("file:///photo-1.jpg.clean.jpg");
  });

  it("someone else's Take never opens in the editor", async () => {
    const h = await b17Harness();
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} editId={TAKE} />));
    expect(await screen.findByText("You can only edit your own Takes")).toBeTruthy();
    expect(screen.queryByTestId("take-text")).toBeNull();
    expect(screen.queryByTestId("post-take")).toBeNull();
    expect(h.world.callsTo("PATCH", `/takes/${TAKE}`)).toHaveLength(0);
  });

  it("signed out: asks to sign in instead", async () => {
    const h = await b17Harness({ signedIn: false });
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    expect(byText("Sign in to write a Take")).toBeTruthy();
  });
});

describe("a Take and its comments", () => {
  it("on someone else's Take: no Reply, react, report", async () => {
    const h = await b17Harness();
    render(h.wrap(<TakeView takeId={TAKE} />));
    expect(await screen.findByText("Did you book?")).toBeTruthy();
    expect(screen.queryByText("Reply")).toBeNull();
    press(screen.getByText(/^Yummy/));
    await waitFor(() => expect(h.world.callsTo("PUT", `/takes/${TAKE}/reactions/yummy`)).toHaveLength(1));
    expect(await h.events()).toContainEqual(["reaction", { kind: "yummy" }]);
    press(screen.getByLabelText("More"));
    press(await screen.findByTestId("take-report"));
    press(await screen.findByText("Fake, or paid for"));
    press(tid("report-send"));
    expect(await screen.findByTestId("report-sent")).toBeTruthy();
    expect(h.world.callsTo("POST", "/reports")[0]!.body).toEqual({ targetType: "take", targetId: TAKE, reason: "fake" });
    // No promise of an answer that nothing sends.
    expect(screen.queryByText(/tell you what we decide/)).toBeNull();
    expect(await h.events()).toContainEqual(["review_reported", { reason: "fake" }]);
  });

  it("on your own Take: only you reply to a comment, and you can delete the Take", async () => {
    const h = await b17Harness();
    render(h.wrap(<TakeView takeId={MY_TAKE} />));
    expect(await screen.findByText("Was the band on?")).toBeTruthy();
    press(screen.getByText("Reply"));
    expect(byText("Replying to Wanjiru")).toBeTruthy();
    fireEvent.change(tid("comment-input"), { target: { value: "Yes, from 8." } });
    press(tid("comment-send"));
    await waitFor(() => expect(h.world.callsTo("POST", `/takes/${MY_TAKE}/comments`)).toHaveLength(1));
    expect(h.world.callsTo("POST", `/takes/${MY_TAKE}/comments`)[0]!.body).toEqual({ body: "Yes, from 8.", parentId: "22222222-2222-4222-8222-000000000001" });
    press(screen.getByLabelText("More"));
    press(await screen.findByTestId("take-delete"));
    press(await screen.findByTestId("take-delete-confirm"));
    await waitFor(() => expect(h.world.callsTo("DELETE", `/takes/${MY_TAKE}`)).toHaveLength(1));
    expect(router.back).toHaveBeenCalled();
  });

  it("says Takes open soon when the API does not serve them yet", async () => {
    const h = await b17Harness();
    h.world.notServed.add("GET /takes/:id");
    render(h.wrap(<TakeView takeId={TAKE} />));
    expect(await screen.findByText("Takes open soon.")).toBeTruthy();
  });

  it("low-data mode shows no photos in lists, but a Take's own page does", async () => {
    const h = await b17Harness();
    const t = take({ id: TAKE, photos: [{ id: "44444444-4444-4444-8444-444444444444", path: "file:///p.jpg", dishTag: null }] });
    const { rerender } = render(h.wrap(<TakeBlock take={t} onOpen={() => undefined} />));
    expect(screen.getAllByLabelText("Photo from the Take")).toHaveLength(1);
    await act(async () => setLowData(true, h.kv));
    rerender(h.wrap(<TakeBlock take={t} onOpen={() => undefined} />));
    expect(screen.queryAllByLabelText("Photo from the Take")).toHaveLength(0);
    // The Take's own page (no onOpen) still shows its photos.
    rerender(h.wrap(<TakeBlock take={t} />));
    expect(screen.getAllByLabelText("Photo from the Take")).toHaveLength(1);
  });
});

describe("Seen, Me and people", () => {
  it("Seen shows friends' Takes with the place name and the Plansy badge", async () => {
    const h = await b17Harness();
    render(h.wrap(<SeenFeedScreen />));
    expect(await screen.findByText(/Saffron Yard · /)).toBeTruthy();
    expect(byText("Booked with Plansy")).toBeTruthy();
    expect(screen.queryByText(/Tonightly/)).toBeNull();
  });

  it("Seen says it opens soon when the feed route is not there", async () => {
    const h = await b17Harness();
    h.world.notServed.add("GET /me/seen");
    render(h.wrap(<SeenFeedScreen />));
    expect(await screen.findByText(/Seen opens soon/)).toBeTruthy();
  });

  it("Me shows your Takes and, under the Saved places row, saved places by name", async () => {
    const h = await b17Harness();
    render(h.wrap(<MeStack />));
    press(await screen.findByTestId("open-takes"));
    expect(await screen.findByTestId(`my-take-${MY_TAKE}`)).toBeTruthy();
    // The place's name arrives even though the profile's other loads finish after it.
    await waitFor(() => expect(tid(`my-take-${MY_TAKE}`).textContent).toContain("Saffron Yard"));
    expect(router.push).toHaveBeenCalledWith(nav.mine("takes"));
    press(screen.getByLabelText("Back to Me"));
    expect(screen.queryByTestId("me-takes")).toBeNull();
    press(await screen.findByTestId("open-spots"));
    expect(router.push).toHaveBeenCalledWith(nav.mine("spots"));
    expect(await screen.findByText("Saffron Yard")).toBeTruthy();
    press(screen.getByLabelText("Back to Me"));
    press(await screen.findByTestId("open-seen"));
    expect(router.push).toHaveBeenCalledWith(nav.seen());
  });

  it("a saved thing to do is listed by name, opens its own page and can be moved to a list", async () => {
    const h = await b17Harness();
    const thing = "00000000-0000-4000-8000-0000000000a1";
    h.world.saveThing(thing, "Test Forest Walk");
    render(h.wrap(<MeStack />));
    press(await screen.findByTestId("open-spots"));
    press(await screen.findByText("Test Forest Walk"));
    expect(router.push).toHaveBeenCalledWith(`/thing/${thing}`);
    // Listed second, after the harness's one saved place.
    const row = () => screen.getByText("Test Forest Walk").closest('[data-testid^="save-"]') as HTMLElement;
    press(screen.getAllByLabelText("Move to a list")[1]!);
    fireEvent.change(await screen.findByTestId("list-name"), { target: { value: "Weekend" } });
    press(tid("list-save"));
    await waitFor(() => expect(h.world.calls.filter((c) => c.method === "PUT" && c.path === "/me/saves").map((c) => c.body)).toEqual([{ activityId: thing, folder: "Weekend" }]));
    await waitFor(() => expect(row().textContent).toContain("Weekend"));
  });

  it("a save removed in Me leaves no heart on elsewhere, for a place, an event and a thing", async () => {
    saveStore.reset();
    const h = await b17Harness();
    const event = "00000000-0000-4000-8000-0000000000e1";
    const thing = "00000000-0000-4000-8000-0000000000a1";
    h.world.saveEvent(event);
    h.world.saveThing(thing, "Test Forest Walk");
    const targets = [{ placeId: PLACE }, { eventId: event }, { activityId: thing }];
    // Stands for the hearts on other screens: they all read this one list.
    const Hearts = () => {
      const saves = useSaves();
      return <span data-testid="hearts">{targets.map((t) => (saves.isSaved(t) ? "on" : "off")).join(" ")}</span>;
    };
    render(h.wrap(<><MeStack /><Hearts /></>));
    await waitFor(() => expect(tid("hearts").textContent).toBe("on on on"));
    press(await screen.findByTestId("open-spots"));
    await waitFor(() => expect(screen.getAllByLabelText("Remove from saved")).toHaveLength(3));
    for (let left = 2; left >= 0; left--) {
      press(screen.getAllByLabelText("Remove from saved")[0]!);
      await waitFor(() => expect(screen.queryAllByLabelText("Remove from saved")).toHaveLength(left));
    }
    expect(tid("hearts").textContent).toBe("off off off");
  });

  it("Me is a large title, a profile row and grouped rows, with no tabs, and every place is still reachable", async () => {
    const h = await b17Harness();
    render(h.wrap(<MeProfile />));
    await screen.findByTestId("me-name");
    expect(screen.getByRole("heading", { name: "Me" })).toBeTruthy();
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
    expect(screen.queryByRole("tablist")).toBeNull();
    // v3: the profile row, then grouped rows (pb6).
    expect(screen.getByText("Settings")).toBeTruthy();
    expect(screen.getByText("Account")).toBeTruthy();
    for (const id of ["open-seen", "open-takes", "open-spots", "open-lists", "open-crews"]) expect(tid(id)).toBeTruthy();
    press(tid("open-crews"));
    expect(router.push).toHaveBeenCalledWith(nav.crews());
    press(tid("open-settings"));
    expect(router.push).toHaveBeenCalledWith(nav.settings());
    press(tid("edit-profile"));
    expect(router.push).toHaveBeenCalledWith(nav.settings("account"));
    press(tid("open-followers"));
    expect(router.push).toHaveBeenCalledWith(nav.people("followers"));
    press(tid("open-following"));
    expect(router.push).toHaveBeenCalledWith(nav.people("following"));
    press(tid("me-notifications"));
    expect(router.push).toHaveBeenCalledWith(nav.settings("notifications"));
  });

  it("Me: Lists opens the saves grouped in lists, and Remove from saved still works", async () => {
    const h = await b17Harness();
    render(h.wrap(<MeStack />));
    press(await screen.findByTestId("open-lists"));
    expect(screen.getByRole("heading", { name: "Lists" })).toBeTruthy();
    expect(await screen.findByText("Saffron Yard")).toBeTruthy();
    expect(screen.getByText("Date night")).toBeTruthy();
    expect(screen.getAllByLabelText("Move to a list").length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText("Remove from saved").length).toBeGreaterThan(0);
    press(screen.getByLabelText("Back to Me"));
    expect(await screen.findByTestId("me-name")).toBeTruthy();
  });

  it("signed-out Me is no-account mode: what is kept on this phone, Create account, Sign in and Settings", async () => {
    const h = await b17Harness({ signedIn: false });
    render(h.wrap(<MeProfile />));
    expect(await screen.findByText("On this phone only")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Me" })).toBeTruthy();
    press(screen.getByTestId("me-create-account"));
    expect(router.push).toHaveBeenCalledWith("/phone");
    press(screen.getByTestId("me-sign-in"));
    expect(router.push).toHaveBeenCalledWith("/sign-in");
    press(screen.getByTestId("me-settings"));
    expect(router.push).toHaveBeenCalledWith(nav.settings());
  });

  it("opening a second Crew never shows the first one's members, and you are You", async () => {
    const h = await b17Harness();
    render(h.wrap(<CrewsList />));
    press(await screen.findByTestId(`crew-${CREW_A}`));
    expect(await screen.findByText("Wanjiru")).toBeTruthy();
    expect(screen.getByText("You")).toBeTruthy();
    press(screen.getAllByLabelText("Close")[0]!);
    press(tid(`crew-${CREW_B}`));
    // While B loads: nothing of A.
    await waitFor(() => expect(screen.queryByText("Wanjiru")).toBeNull());
    expect(await screen.findByText("Zawadi")).toBeTruthy();
    press(screen.getByText("Start a plan with this crew"));
    expect(router.push).toHaveBeenCalledWith(nav.crewPlan(CREW_B));
  });

  it("blocking hides the person's Takes at once", async () => {
    const h = await b17Harness();
    render(h.wrap(<UserProfile userId={FRIEND} />));
    await screen.findByTestId("follow");
    press(screen.getByLabelText("More"));
    press(await screen.findByTestId("user-block"));
    press(await screen.findByTestId("block-confirm"));
    await waitFor(() => expect(h.world.blocks.has(FRIEND)).toBe(true));
    expect(await screen.findByText(/Blocked\. You won't see/)).toBeTruthy();
    expect(screen.queryByTestId("follow")).toBeNull();
  });

  const openBlock = async (h: Awaited<ReturnType<typeof b17Harness>>) => {
    render(h.wrap(<UserProfile userId={FRIEND} />));
    await screen.findByTestId("follow");
    press(screen.getByLabelText("More"));
    press(await screen.findByTestId("user-block"));
  };

  it("the block sheet says what happens, that they are not told, and which plans and crews of mine they leave", async () => {
    const h = await b17Harness();
    h.world.blockEffects.plans.push(
      { planId: "44444444-4444-4444-8444-000000000001", title: "Friday dinner", planDate: "2027-01-08", booked: true, bill: true },
      { planId: "44444444-4444-4444-8444-000000000002", title: null, planDate: null, booked: false },
    );
    h.world.blockEffects.crews.push({ crewId: "44444444-4444-4444-8444-000000000003", name: "Test Crew" });
    await openBlock(h);
    expect(await screen.findByText("Friday dinner")).toBeTruthy();
    expect(screen.getByText("Your plan")).toBeTruthy();
    expect(screen.getByText("Test Crew")).toBeTruthy();
    expect(screen.getByText(/We don't tell them\./)).toBeTruthy();
    expect(screen.getByText(/A booking still counts them\. We don't change it, so change the number with the venue\./)).toBeTruthy();
    expect(screen.getByText(/They paid a bill that is still open/)).toBeTruthy();
    expect(h.world.callsTo("PUT", `/users/${FRIEND}/block`)).toHaveLength(0); // nothing happens before the tap
    press(tid("block-confirm"));
    await screen.findByText(/Blocked\. You won't see/);
    expect(h.world.callsTo("PUT", `/users/${FRIEND}/block`)).toHaveLength(1);
  });

  it("with no plan or crew of mine in it, the sheet lists none and mentions no booking", async () => {
    const h = await b17Harness();
    await openBlock(h);
    await waitFor(() => expect(h.world.callsTo("GET", `/users/${FRIEND}/block`)).toHaveLength(1));
    await waitFor(() => expect(screen.queryByLabelText("Loading")).toBeNull());
    expect(screen.queryByTestId("block-effects")).toBeNull();
    expect(screen.queryByText(/booking/)).toBeNull();
  });

  it("when that list cannot be read, the sheet says it in general words, and blocking still works", async () => {
    const h = await b17Harness();
    h.world.failing.add("GET /users/:id/block");
    await openBlock(h);
    expect((await screen.findByTestId("block-effects-unknown")).textContent).toMatch(/change the number with the venue/);
    press(tid("block-confirm"));
    await waitFor(() => expect(h.world.blocks.has(FRIEND)).toBe(true));
  });

  it("a block that fails says so in the sheet, and never 'opens soon'", async () => {
    const h = await b17Harness();
    h.world.failing.add("PUT /users/:id/block");
    await openBlock(h);
    press(await screen.findByTestId("block-confirm"));
    expect(await screen.findByText("That didn't work on our side. Try again in a moment.")).toBeTruthy();
    expect(screen.getByTestId("block-confirm")).toBeTruthy();
    expect(screen.queryByText(/Blocked\. You won't see/)).toBeNull();
    expect(screen.queryByText(/opens soon/)).toBeNull();
  });

  it("blocks the author from their Take, whose page then says so", async () => {
    const h = await b17Harness();
    render(h.wrap(<TakeView takeId={TAKE} />));
    press(await screen.findByLabelText("More"));
    press(await screen.findByTestId("take-block"));
    press(await screen.findByTestId("block-confirm"));
    expect(await screen.findByTestId("take-blocked")).toBeTruthy();
    expect(h.world.blocks.has(FRIEND)).toBe(true);
    expect(screen.queryByTestId("take-view")).toBeNull();
  });

  it("my own Take, and a signed-out reader, have no Block", async () => {
    const h = await b17Harness();
    render(h.wrap(<TakeView takeId={MY_TAKE} />));
    press(await screen.findByLabelText("More"));
    await screen.findByTestId("take-delete");
    expect(screen.queryByTestId("take-block")).toBeNull();
    cleanup();
    const out = await b17Harness({ signedIn: false });
    render(out.wrap(<TakeView takeId={TAKE} />));
    press(await screen.findByLabelText("More"));
    await screen.findByTestId("take-report");
    expect(screen.queryByTestId("take-block")).toBeNull();
  });

  it("a report that fails shows the server's words, and no promise that it opens soon", async () => {
    const h = await b17Harness();
    h.world.failing.add("POST /reports");
    render(h.wrap(<UserProfile userId={FRIEND} />));
    await screen.findByTestId("follow");
    press(screen.getByLabelText("More"));
    press(await screen.findByTestId("user-report"));
    press(await screen.findByText("Something else"));
    press(tid("report-send"));
    expect(await screen.findByText("That didn't work on our side. Try again in a moment.")).toBeTruthy();
    expect(screen.queryByTestId("report-sent")).toBeNull();
    expect(screen.queryByText(/opens soon/)).toBeNull();
  });
});

describe("Activity", () => {
  it("shows a notice with one appeal, and opens a notification's screen", async () => {
    const h = await b17Harness();
    render(h.wrap(<ActivityScreen />));
    expect(await screen.findByText("We hid something you posted")).toBeTruthy();
    press(tid(`appeal-${NOTICE}`));
    fireEvent.change(await screen.findByTestId("appeal-text"), { target: { value: "It's the venue's public number." } });
    press(tid("appeal-send"));
    expect(await screen.findByText(/You appealed/)).toBeTruthy();
    expect(screen.queryByTestId(`appeal-${NOTICE}`)).toBeNull();
    press(screen.getByLabelText(/^New\. Wanjiru pitched/));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/plan/00000000-0000-4000-8000-000000000001/vote"));
    expect(h.world.callsTo("POST", "/me/notifications/33333333-3333-4333-8333-000000000001/opened")).toHaveLength(1);
    press(screen.getByLabelText(/Wanjiru commented/));
    expect(router.push).toHaveBeenCalledWith(nav.take(MY_TAKE));
  });

  it("says Activity opens soon when B24's routes are not mounted", async () => {
    const h = await b17Harness();
    h.world.notServed.add("GET /me/activity");
    render(h.wrap(<ActivityScreen />));
    expect(await screen.findByText(/Activity opens soon/)).toBeTruthy();
  });
});

describe("Settings and privacy", () => {
  it("withdrawing a consent is one tap and records a no against the agreed words", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "location", granted: true, wordingVersion: "c-loc-1", surface: "ios.onboarding" } });
    h.api.calls.length = 0;
    render(h.wrap(<SettingsScreen page="permissions" />));
    press(await screen.findByTestId("perm-location-off"));
    await waitFor(() => expect(h.api.callsTo("/me/consents").map((c) => c.body)).toEqual([{ type: "location", granted: false, wordingVersion: "c-loc-1", surface: "web.settings" }]));
    expect(await screen.findByTestId("perm-location-on")).toBeTruthy();
  });

  it("the under-18 switch is off until the person turns it on, saves at once, and can be turned off", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="account" />));
    const sw = () => screen.getByRole("switch", { name: "I'm under 18" });
    await screen.findByText("First name");
    expect(sw().getAttribute("aria-checked")).toBe("false");
    press(sw());
    await waitFor(() => expect(sw().getAttribute("aria-checked")).toBe("true"));
    press(sw());
    await waitFor(() => expect(sw().getAttribute("aria-checked")).toBe("false"));
    expect(h.api.callsTo("/me").map((c) => c.body)).toEqual([{ saidUnder18: true }, { saidUnder18: false }]);
  });

  it("turning a consent back on shows its full words first", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="permissions" />));
    press(await screen.findByTestId("perm-location-on"));
    expect(await screen.findByText(/while the app is open/)).toBeTruthy();
    press(tid("ask-location-yes"));
    await waitFor(() => expect(h.api.callsTo("/me/consents").map((c) => c.body)).toEqual([{ type: "location", granted: true, wordingVersion: "c-loc-1", surface: "web.settings" }]));
  });

  it("on again after a no says what must be set again; a first yes does not", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "personalisation", granted: false, wordingVersion: "c-per-1", surface: "ios.settings" } });
    render(h.wrap(<SettingsScreen page="permissions" />));
    press(await screen.findByTestId("perm-location-on"));
    press(await screen.findByTestId("ask-location-yes"));
    expect(await screen.findByTestId("perm-location-off")).toBeTruthy();
    expect(screen.queryByTestId("perm-again")).toBeNull();
    press(tid("perm-personalisation-on"));
    press(await screen.findByTestId("ask-personalisation-yes"));
    expect((await screen.findByTestId("perm-again")).textContent).toMatch(/taste profile was deleted.*Interests.*New near you/);
  });

  it("a permission this page cannot turn on again says where to do it", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "marketing", granted: false, wordingVersion: "c-mkt-1", surface: "ios.plan" } });
    render(h.wrap(<SettingsScreen page="permissions" />));
    expect(await screen.findAllByText(/To turn it on again, sign in on the Plansy website/)).toHaveLength(1);
  });

  it("the C-SEN tick in Settings is the document's words with Plansy, never the old name", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="food" />));
    press(await screen.findByTestId("food-edit"));
    expect(await screen.findByLabelText(/I agree that Plansy can use this information/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Tonightly/);
    void h;
  });

  it("Delete all food details withdraws C-SEN, which clears them at once", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "c-sen-1", surface: "ios.onboarding" } });
    await h.deps.api.call("putMySensitive", { body: { allergies: ["peanut"] } });
    h.api.calls.length = 0;
    render(h.wrap(<SettingsScreen page="food" />));
    expect(await screen.findByText("Peanuts")).toBeTruthy();
    press(tid("food-delete"));
    press(await screen.findByTestId("food-delete-confirm"));
    await waitFor(() => expect(h.api.callsTo("/me/consents").map((c) => (c.body as { type: string; granted: boolean }))).toEqual([expect.objectContaining({ type: "sensitive_profile", granted: false })]));
    await waitFor(() => expect(screen.getAllByText("None saved")).toHaveLength(2));
  });

  it("Spending and travel shows what the account holds, and saves a change with no question about food", async () => {
    const h = await b17Harness();
    await h.deps.api.call("putMySensitive", { body: { maxSpendMinor: 100_000, currency: "KES", cantTravelAreaIds: [fakeAreaId("karen")] } });
    render(h.wrap(<SettingsScreen page="limits" />));
    const on = (t: string) => { const b = screen.getByText(t).closest('[role="button"]')!; return (b.getAttribute("aria-pressed") ?? b.getAttribute("aria-selected")) === "true"; };
    await screen.findByText("KSh 1,000");
    expect([on("KSh 1,000"), on("No limit"), on("Karen"), on("Westlands"), on("Anywhere is fine")]).toEqual([true, false, true, false, false]);
    expect(screen.queryByText("Kasarani")).toBeNull();
    press(screen.getByText("KSh 4,000"));
    press(screen.getByText("Karen"));
    press(screen.getByText("CBD"));
    await act(async () => press(tid("limits-save")));
    expect(await screen.findByText("Saved.")).toBeTruthy();
    expect(h.api.savedSensitive()).toMatchObject({ maxSpendMinor: 400_000, cantTravelAreaIds: [fakeAreaId("cbd")] });
    press(screen.getByText("No limit"));
    press(screen.getByText("Anywhere is fine"));
    // A second press while the first save is still going is dropped, so wait for it to end.
    await waitFor(() => expect(tid("limits-save").getAttribute("aria-busy")).toBeNull());
    press(tid("limits-save"));
    await waitFor(() => expect(h.api.savedSensitive()).toMatchObject({ maxSpendMinor: null, cantTravelAreaIds: [] }));
    expect(h.api.callsTo("/me/consents")).toEqual([]);
  });

  it("Spending and travel keeps an amount and an area it has no chip for, and says when a save failed", async () => {
    const h = await b17Harness();
    await h.deps.api.call("putMySensitive", { body: { maxSpendMinor: 350_000, currency: "KES", cantTravelAreaIds: [fakeAreaId("kasarani")] } });
    render(h.wrap(<SettingsScreen page="limits" />));
    expect(await screen.findByText("KSh 3,500")).toBeTruthy();
    expect(screen.getByText("Kasarani")).toBeTruthy();
    press(screen.getByText("Karen"));
    h.api.failNext(503, "unavailable", "Busy.");
    await act(async () => press(tid("limits-save")));
    await waitFor(() => expect(h.api.callsTo("/me/sensitive")).toHaveLength(2));
    expect(await screen.findByText(/didn't work|try again/i)).toBeTruthy();
    expect(screen.queryByText("Saved.")).toBeNull();
    press(tid("limits-save"));
    expect(await screen.findByText("Saved.")).toBeTruthy();
    expect(h.api.savedSensitive()).toMatchObject({ maxSpendMinor: 350_000, cantTravelAreaIds: [fakeAreaId("kasarani"), fakeAreaId("karen")] });
  });

  it("saving food needs in Settings tells nobody but the account", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "c-sen-1", surface: "ios.onboarding" } });
    render(h.wrap(<SettingsScreen page="food" />));
    press(await screen.findByTestId("food-edit"));
    press(await screen.findByText("Peanuts"));
    press(tid("food-save"));
    expect(await screen.findByText("Saved. We'll filter places with this.")).toBeTruthy();
    expect(h.api.savedSensitive()).toMatchObject({ allergies: ["peanut"] });
    expect(await h.events()).toEqual([]);
  });

  it("food details changed on another device are shown before anything is saved over them; a save that was kept without an answer is called saved", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "c-sen-1", surface: "ios.onboarding" } });
    // The page opens on the list of what is saved; Edit opens the form.
    render(h.wrap(<SettingsScreen page="food" />));
    press(await screen.findByTestId("food-edit"));
    press(await screen.findByText("Peanuts"));
    await h.deps.api.call("putMySensitive", { body: { allergies: ["shellfish"] } });
    press(tid("food-save"));
    expect(await screen.findByText(/changed somewhere else/)).toBeTruthy();
    expect(h.api.savedSensitive()).toMatchObject({ allergies: ["shellfish"] });
    expect(screen.getByText("Shellfish")).toBeTruthy();
    press(await screen.findByTestId("food-edit"));
    press(await screen.findByText("Peanuts"));
    await h.deps.api.call("putMySensitive", { body: { allergies: ["peanut", "shellfish"] } });
    press(tid("food-save"));
    expect(await screen.findByText("Saved. We'll filter places with this.")).toBeTruthy();
  });

  it("off then on brings WhatsApp back too, for one type and for all", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "notifications", granted: true, wordingVersion: "c-not-1", surface: "ios.plan" } });
    // A phone with a push address: without one the page says Off and shows no switches.
    vi.spyOn(phonePushSwitch, "request").mockResolvedValue("ExponentPushToken[made-up-0004]");
    render(h.wrap(<SettingsScreen page="notifications" />));
    press(await screen.findByLabelText("Invites to a plan"));
    await waitFor(() => expect(h.world.settings.types[0]).toMatchObject({ push: false, whatsapp: false }));
    press(await screen.findByLabelText("Invites to a plan"));
    await waitFor(() => expect(h.world.settings.types[0]).toMatchObject({ push: true, whatsapp: true }));
    expect(h.world.callsTo("PUT", "/me/notification-settings/plan_invite").map((c) => c.body)).toEqual([{ push: false }, { push: true, whatsapp: true }]);
    press(screen.getByLabelText("Notifications"));
    await waitFor(() => expect(h.world.settings.all).toMatchObject({ push: false, whatsapp: false }));
    press(await screen.findByLabelText("Notifications"));
    await waitFor(() => expect(h.world.settings.all).toMatchObject({ push: true, whatsapp: true }));
  });

  it("deleting the account needs the word DELETE, gives the date and 7 days to come back, then signs the phone out", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="delete" />));
    press(await screen.findByLabelText("Keep my Takes public"));
    press(tid("delete-start"));
    expect(disabled(await screen.findByTestId("delete-confirm"))).toBe(true);
    fireEvent.change(tid("delete-word"), { target: { value: "delete" } });
    press(tid("delete-confirm"));
    expect(await screen.findByTestId("account-deletion-pending")).toBeTruthy();
    expect(h.world.deleted).toEqual({ confirm: "DELETE", keepTakes: true });
    expect(byText(/sign in again with your number and keep it/)).toBeTruthy();
    expect(byText(/stay public as “Former user”/)).toBeTruthy();
    expect(screen.queryByText(/few minutes|write to support/i)).toBeNull();
    press(tid("deletion-leave"));
    await waitFor(() => expect(h.deps.session.getState().status).toBe("signedOut"));
    expect(await h.kv.get("tonightly.session")).toBeNull();
  });

  it("the first open after asking to delete goes to Keep my account, not Today", async () => {
    const h = await b17Harness();
    const me = h.deps.session.getState() as { user: Parameters<typeof h.deps.session.setUser>[0] };
    await h.deps.session.setUser({ ...me.user, firstName: "Amani" });
    render(h.wrap(<SettingsScreen page="delete" />));
    press(await screen.findByTestId("delete-start"));
    fireEvent.change(await screen.findByTestId("delete-word"), { target: { value: "DELETE" } });
    press(tid("delete-confirm"));
    await screen.findByTestId("account-deletion-pending");
    cleanup();
    // The app is closed and opened again: only what the phone kept is known.
    const next = new SessionStore({ kv: h.kv, deviceId: h.deps.deviceId, platform: "ios", makeClient: () => h.deps.api });
    await next.restore();
    const wrapped = { ...h.deps, session: next };
    const view = render(<ShellProvider deps={wrapped}><Gate /></ShellProvider>);
    await waitFor(() => expect(view.container.textContent).toBe("redirect:/settings?page=delete"));
  });

  it("Keep my account cancels a pending deletion", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="delete" />));
    press(await screen.findByTestId("delete-start"));
    fireEvent.change(await screen.findByTestId("delete-word"), { target: { value: "DELETE" } });
    press(tid("delete-confirm"));
    await screen.findByTestId("deletion-keep");
    // As after a fresh sign-in: the account on the phone says it is waiting to be deleted.
    const before = h.deps.session.getState() as { user: Parameters<typeof h.deps.session.setUser>[0] };
    await h.deps.session.setUser({ ...before.user, deleteAt: "2026-12-15T09:00:00.000Z" });
    press(await screen.findByTestId("deletion-keep"));
    expect(await screen.findByTestId("delete-start")).toBeTruthy();
    expect(h.world.deletion.scheduled).toBe(false);
    expect(h.deps.session.getState().status).toBe("signedIn");
    // Kept: the phone must not send the person back to "Keep my account" on the next start.
    expect((h.deps.session.getState() as { user: { deleteAt?: string | null } }).user.deleteAt ?? null).toBeNull();
  });

  it("the typed DELETE is cleared when the sheet is closed", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="delete" />));
    press(await screen.findByTestId("delete-start"));
    fireEvent.change(await screen.findByTestId("delete-word"), { target: { value: "DELETE" } });
    press(screen.getByText("Keep my account"));
    press(tid("delete-start"));
    expect((await screen.findByTestId("delete-word") as HTMLInputElement).value).toBe("");
    expect(disabled(tid("delete-confirm"))).toBe(true);
    expect(h.world.deleted).toBeNull();
  });

  it("someone whose Takes are for friends is told keeping them as Former user makes them public", async () => {
    const h = await b17Harness();
    h.world.profilePrivacy.takes = "friends";
    render(h.wrap(<SettingsScreen page="delete" />));
    expect(await screen.findByLabelText("Make my Takes public as “Former user”")).toBeTruthy();
    // The button reads the same while the Takes setting is still on its way; the line under it comes with the setting.
    expect(await screen.findByText(/for friends only/)).toBeTruthy();
    expect(screen.getByLabelText("Make my Takes public as “Former user”")).toBeTruthy();
    expect(screen.queryByLabelText("Keep my Takes public")).toBeNull();
  });

  it("until the Takes setting is known, keeping Takes is described as making them public", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="delete" />));
    // First frame: the profile is still loading.
    expect(screen.getByLabelText("Make my Takes public as “Former user”")).toBeTruthy();
    expect(screen.queryByLabelText("Keep my Takes public")).toBeNull();
    // Once it says everyone, the plain wording shows.
    expect(await screen.findByLabelText("Keep my Takes public")).toBeTruthy();
  });

  it("someone back while deletion is pending sees the date and can keep the account", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="delete" />));
    press(await screen.findByTestId("delete-start"));
    fireEvent.change(await screen.findByTestId("delete-word"), { target: { value: "DELETE" } });
    press(tid("delete-confirm"));
    await screen.findByTestId("account-deletion-pending");
    cleanup();
    render(h.wrap(<SettingsScreen page="delete" />));
    expect(await screen.findByTestId("account-deletion-pending")).toBeTruthy();
    expect(screen.getByTestId("deletion-keep")).toBeTruthy();
  });

  /** A phone cache that remembers which files are in it. */
  function fakeFs(status = 200) {
    const files = new Set<string>();
    const downloadAsync = vi.fn(async (_url: string, uri: string, _o?: { headers?: Record<string, string> }) => {
      files.add(uri);
      return { status, uri };
    });
    const fs = {
      cacheDirectory: "file:///cache/",
      downloadAsync,
      deleteAsync: vi.fn(async (uri: string) => void files.delete(uri)),
      readDirectoryAsync: vi.fn(async () => [...files].map((f) => f.replace("file:///cache/", ""))),
    };
    return { fs, files, downloadAsync };
  }

  it("downloads your data as a zip with your own token, opens the share sheet, then deletes the cached zip", async () => {
    const h = await b17Harness();
    const { fs, files, downloadAsync } = fakeFs();
    const shareAsync = vi.fn(async () => {
      expect(files.size).toBe(1);
    });
    render(h.wrap(<DataPage device={{ fs, sharing: { isAvailableAsync: async () => true, shareAsync } }} />));
    press(await screen.findByTestId("export-download"));
    expect(await screen.findByText(/Your file is ready: plansy-data-.*\.zip/)).toBeTruthy();
    const [url, , opts] = downloadAsync.mock.calls[0] as unknown as [string, string, { headers: Record<string, string> }];
    expect(url).toMatch(/\/me\/data-export$/);
    expect(opts.headers.authorization).toMatch(/^Bearer /);
    expect(shareAsync).toHaveBeenCalledWith(expect.stringMatching(/^file:\/\/\/cache\/plansy-data-/), expect.objectContaining({ mimeType: "application/zip" }));
    expect(files.size).toBe(0);
  });

  it("when sharing is missing or unavailable it points to the web, never says saved, and fetches nothing", async () => {
    for (const sharing of [null, { isAvailableAsync: async () => false, shareAsync: async () => undefined }]) {
      cleanup();
      const h = await b17Harness();
      const { fs, files, downloadAsync } = fakeFs();
      render(h.wrap(<DataPage device={{ fs, sharing }} />));
      press(await screen.findByTestId("export-download"));
      expect(await screen.findByText(/website/)).toBeTruthy();
      expect(screen.queryByText(/Saved on this phone/)).toBeNull();
      expect(downloadAsync).not.toHaveBeenCalled();
      expect(files.size).toBe(0);
    }
  });

  it("deletes the cached zip when the share sheet fails, and says to use the web", async () => {
    const h = await b17Harness();
    const { fs, files } = fakeFs();
    render(h.wrap(<DataPage device={{ fs, sharing: { isAvailableAsync: async () => true, shareAsync: async () => { throw new Error("no"); } } }} />));
    press(await screen.findByTestId("export-download"));
    expect(await screen.findByText(/website/)).toBeTruthy();
    expect(files.size).toBe(0);
  });

  it("removeExportFiles clears every downloaded export and nothing else", async () => {
    const { fs, files } = fakeFs();
    files.add("file:///cache/plansy-data-2026-12-01.zip");
    files.add("file:///cache/plansy-data-2026-12-02.zip");
    files.add("file:///cache/other.png");
    await removeExportFiles({ fs, sharing: null });
    expect([...files]).toEqual(["file:///cache/other.png"]);
  });

  it("says plainly when the download is refused, and leaves no file", async () => {
    const h = await b17Harness();
    const { fs, files } = fakeFs(429);
    render(h.wrap(<DataPage device={{ fs, sharing: { isAvailableAsync: async () => true, shareAsync: async () => undefined } }} />));
    press(await screen.findByTestId("export-download"));
    expect(await screen.findByText(/Try again in an hour/)).toBeTruthy();
    expect(files.size).toBe(0);
  });

  it("Sign out everywhere ends every session and signs this phone out", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="sessions" />));
    expect(await screen.findByText(/Web browser/)).toBeTruthy();
    press(tid("sign-out-everywhere"));
    press(await screen.findByTestId("sign-out-everywhere-confirm"));
    await waitFor(() => expect(h.world.signedOutEverywhere).toBe(1));
    await waitFor(() => expect(h.deps.session.getState().status).toBe("signedOut"));
  });

  it("Settings lists sign out everywhere, download, delete and the contacts and location permissions", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen />));
    expect(await screen.findByTestId("settings-sessions")).toBeTruthy();
    expect(screen.getByText("Sign out one, or everywhere")).toBeTruthy();
    expect(tid("settings-data")).toBeTruthy();
    expect(tid("settings-delete")).toBeTruthy();
    expect(screen.getByText("Location, contacts, microphone and more")).toBeTruthy();
    void h;
  });

  it("an unknown page falls back to the list; Sign out works from there", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="../../etc" />));
    press(await screen.findByTestId("sign-out"));
    await waitFor(() => expect(h.deps.session.getState().status).toBe("signedOut"));
    expect(router.replace).toHaveBeenCalledWith("/tonight");
  });
});

describe("signing out with an \"I'm home\" the crew has not had", () => {
  const PLAN_ID = "cccccccc-0000-4000-8000-000000000001";
  /** The home-safe route: answers no until `online`. */
  async function unsent() {
    const h = await b17Harness();
    const st = h.deps.session.getState();
    const me = st.status === "signedIn" ? st.user.id : "";
    const net = { online: false, tries: 0 };
    const real = h.deps.api.call.bind(h.deps.api);
    vi.spyOn(h.deps.api, "call").mockImplementation(((name: string, req: unknown) => {
      if (name !== "nightHomeSafe") return real(name as never, req as never);
      net.tries++;
      return net.online ? Promise.resolve({}) : Promise.reject(new ApiCallError(0, "network", "offline"));
    }) as never);
    const tapped = Date.now();
    await saveHomeSafe(h.kv, me, PLAN_ID, { on: true, at: 1, homeAt: tapped, snoozedAt: null, told: false });
    const status = () => h.deps.session.getState().status;
    return { h, me, net, status, tapped };
  }
  afterEach(() => stopHomeSafeRetries());

  it("tries once more, then asks; staying keeps the message and the session", async () => {
    const { h, me, net, status, tapped } = await unsent();
    render(h.wrap(<SettingsScreen />));
    press(await screen.findByTestId("sign-out"));
    expect((await screen.findByTestId("crew-not-told")).textContent).toContain("Your crew hasn't been told you're home");
    expect(net.tries).toBe(1);
    press(tid("stay-signed-in"));
    expect(await screen.findByTestId("sign-out")).toBeTruthy();
    expect(status()).toBe("signedIn");
    expect((await loadHomeSafe(h.kv, me, PLAN_ID)).homeAt).toBe(tapped);
  });

  it("signs out anyway when they say so", async () => {
    const { h, status } = await unsent();
    render(h.wrap(<SettingsScreen />));
    press(await screen.findByTestId("sign-out"));
    press(await screen.findByTestId("sign-out-anyway"));
    await waitFor(() => expect(status()).toBe("signedOut"));
  });

  it("does not ask when the last try gets through", async () => {
    const { h, net, status } = await unsent();
    net.online = true;
    render(h.wrap(<SettingsScreen />));
    press(await screen.findByTestId("sign-out"));
    await waitFor(() => expect(status()).toBe("signedOut"));
    expect(net.tries).toBe(1);
    expect(screen.queryByTestId("crew-not-told")).toBeNull();
  });

  it("Sign out everywhere asks first too, before any session is ended", async () => {
    const { h, status } = await unsent();
    render(h.wrap(<SettingsScreen page="sessions" />));
    press(await screen.findByTestId("sign-out-everywhere"));
    press(await screen.findByTestId("sign-out-everywhere-confirm"));
    await screen.findByTestId("crew-not-told");
    expect(h.world.signedOutEverywhere).toBe(0);
    press(tid("sign-out-anyway"));
    await waitFor(() => expect(h.world.signedOutEverywhere).toBe(1));
    await waitFor(() => expect(status()).toBe("signedOut"));
  });
});
