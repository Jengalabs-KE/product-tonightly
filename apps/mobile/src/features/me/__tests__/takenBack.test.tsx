/**
 * What a person takes back counts at once: several withdrawals go out together, a page asked for before a block adds
 * nobody, and nothing is said as saved, off or deleted before the server has it. Made-up people only.
 */
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { ApiCallError } from "@tonightly/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
// First: it stands in for the native modules that the screens below load.
import { b17Harness } from "./harness";
import { aiAnswer, C_AI } from "../../ask/aiConsent";
import { useAiGate } from "../../ask/useAiGate";
import ExploreTab from "../../../../app/(tabs)/explore";
import { ActivityScreen } from "../../activity";
import { TonightScreen } from "../../tonight/TonightScreen";
import { TillyPicks } from "../../tonight/TillyPicks";
import { fixturePicksPort } from "../../tonight/picks/fixture";
import type { PicksRequest } from "../../tonight/picks/port";
import { useTakesTab } from "../../place/ReviewsTab";
import { Composer } from "../../takes/Composer";
import { TakeView } from "../../takes/TakeView";
import { SeenFeedScreen } from "../../seen/Feed";
import { FindFriendsScreen } from "../../seen/FindFriends";
import { InviteScreen } from "../../seen/Invite";
import { PeopleList, UserProfile } from "../People";
import { TakesFeed } from "../../takes/Feed";
import { PlaceTakes } from "../../takes/PlaceTakes";
import { MineScreen } from "..";
import { useLoad } from "../data/load";
import { forgetRemoved } from "../data/memory";
import { notSaved } from "../data/say";
import { FRIEND, MY_TAKE, PLACE, TAKE, take } from "./b17Fake";
import { HubLocationProvider, useHubLocation, type DeviceLocation } from "../../explore/hub/location";
import { AccountPage } from "../../settings/Account";
import { FoodPage, PermissionsPage, PrivacyPage } from "../../settings/Privacy";
import { usePersonalisation } from "../../tonight/picks/usePersonalised";
import { CHOICE_TIMEOUT_MS, choose } from "../data/choices";
import { wired } from "@/src/shell/__tests__/wired";

vi.setConfig({ testTimeout: 20_000 });
type H = Awaited<ReturnType<typeof b17Harness>>;
const press = (el: HTMLElement) => fireEvent.click(el);
const calm = (ms = 40) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const open = (h: H, ui: ReactNode) => render(h.wrap(ui));
const yes = (h: H, type: string) => h.deps.api.call("recordConsent", { body: { type: type as never, granted: true, wordingVersion: "v-test", surface: "ios.onboarding" } });
const CONSENT = "POST /me/consents";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("several permissions taken back in a row", () => {
  it("each goes out in its own tap, without waiting for the one before", async () => {
    const h = await b17Harness();
    await yes(h, "location");
    await yes(h, "notifications");
    open(h, <PermissionsPage />);
    await screen.findByTestId("perm-location-off");
    h.api.calls.length = 0;
    const first = h.hold(CONSENT);
    press(screen.getByTestId("perm-location-off"));
    press(screen.getByTestId("perm-notifications-off"));
    await calm();
    const sent = () => h.api.calls.filter((c) => c.method === "POST" && c.path === "/me/consents").map((c) => (c.body as { type: string }).type);
    expect(sent()).toEqual(["notifications"]);
    first.answer();
    await waitFor(() => expect(sent()).toEqual(["notifications", "location"]));
  });
});

/** A withdrawal as Settings sends it, held on its way until the test answers. */
function takeBack(h: H, type: string) {
  const send = h.hold(CONSENT);
  act(() => void choose({
    about: "consent", field: type, value: false, what: "a permission", queue: type, unsure: true,
    run: async () => (await h.deps.api.call("recordConsent", { body: { type: type as never, granted: false, wordingVersion: "v-test", surface: "ios.settings" } })).consent,
  }));
  return send;
}
const inside = (h: H, ui?: (children: ReactNode) => ReactNode) => ({ wrapper: ({ children }: { children: ReactNode }) => h.wrap(ui ? ui(children) : children) });
const phone: DeviceLocation = { allowed: async () => true, ask: async () => true, current: async () => ({ lat: -1.264, lng: 36.803 }) };

describe("a permission on its way off is not used", () => {
  it("Explore stops measuring from the phone at once, and stays off when it is saved", async () => {
    const h = await b17Harness();
    await yes(h, "location");
    const { result } = renderHook(() => useHubLocation(), inside(h, (c) => <HubLocationProvider device={phone}>{c}</HubLocationProvider>));
    await waitFor(() => expect(result.current.state.kind).toBe("device"));
    const send = takeBack(h, "location");
    expect(result.current.state.kind).not.toBe("device");
    expect(result.current.where).toEqual({});
    expect(result.current.canUseDevice).toBe(false);
    await act(async () => result.current.locateMe());
    await calm();
    expect(result.current.state.kind).not.toBe("device");
    send.answer();
    await calm();
    expect(result.current.consent).toBe("no");
    expect(result.current.where).toEqual({});
  });

  it("Explore measures from the phone again when the withdrawal is refused", async () => {
    const h = await b17Harness();
    await yes(h, "location");
    const { result } = renderHook(() => useHubLocation(), inside(h, (c) => <HubLocationProvider device={phone}>{c}</HubLocationProvider>));
    await waitFor(() => expect(result.current.state.kind).toBe("device"));
    const send = takeBack(h, "location");
    await calm();
    send.refuse();
    await waitFor(() => expect(result.current.state.kind).toBe("device"));
  });

  it("the picks are off from the tap, on the tab that stays in view", async () => {
    const h = await b17Harness();
    await yes(h, "personalisation");
    const { result } = renderHook(() => usePersonalisation(), inside(h));
    await waitFor(() => expect(result.current).toBe("on"));
    const send = takeBack(h, "personalisation");
    expect(result.current).toBe("off");
    send.answer();
    await calm();
    expect(result.current).toBe("off");
  });

  const answerOf = (h: H) => aiAnswer({ kv: h.kv, who: "x", api: h.deps.api });
  it("Tilly reads no while it is on its way, and from a read that set out before it was saved", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "ai_assistant", granted: true, wordingVersion: C_AI.version, surface: "ios.ask" } });
    const early = h.hold("GET /me/consents");
    const before = answerOf(h);
    const send = takeBack(h, "ai_assistant");
    expect(await answerOf(h)).toBe("no");
    send.answer();
    await calm();
    early.answer({ consents: [{ type: "ai_assistant", granted: true, wordingVersion: C_AI.version, surface: "ios.ask", at: new Date().toISOString() }] });
    expect(await before).toBe("no");
  });

  it("a Tilly page that stays open asks again instead of sending", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "ai_assistant", granted: true, wordingVersion: C_AI.version, surface: "ios.ask" } });
    const sent = vi.fn();
    function Ask() {
      const gate = useAiGate("ask");
      return <><button onClick={() => gate.run(sent)}>send</button>{gate.card}</>;
    }
    open(h, <Ask />);
    await calm();
    press(screen.getByText("send"));
    expect(sent).toHaveBeenCalledTimes(1);
    const send = takeBack(h, "ai_assistant");
    press(screen.getByText("send"));
    expect(sent).toHaveBeenCalledTimes(1);
    expect(screen.getByText(C_AI.title)).toBeTruthy();
    send.answer();
    await calm();
    press(screen.getByText("send"));
    expect(sent).toHaveBeenCalledTimes(1);
  });
});

describe("a next page that was asked for before a block", () => {
  const words = (n: number) => take({ id: n === 1 ? TAKE : MY_TAKE, mine: false, text: `Words ${n}` });
  const act_ = (n: number) => ({ id: `33333333-3333-4333-8333-00000000001${n}`, type: "take_comment", title: `Words ${n}`, body: "", url: null, at: new Date(Date.now() - n * 60_000).toISOString(), opened: true });
  const seen = (n: number) => ({ kind: "take", id: words(n).id, at: words(n).createdAt, take: words(n), name: "Saffron Yard", category: "food", why: null });
  const mine = (n: number) => take({ id: n === 1 ? TAKE : MY_TAKE, mine: true, text: `Words ${n}` });
  const seenBody = (n: number, more: boolean) => ({ items: [seen(n)], coldStart: false, nextPage: more ? 1 : null });
  const takeBody = (t: ReturnType<typeof take>, more: boolean) => ({ takes: [t], nextBefore: more ? "after-1" : null });

  it.each([
    ["Seen", () => <SeenFeedScreen />, "GET /me/seen", "Show more", (n: number, more: boolean) => seenBody(n, more), /Words 1/, /Words 2/],
    ["Activity", () => <ActivityScreen />, "GET /me/activity", "Show more", (n: number, more: boolean) => ({ items: [act_(n)], nextBefore: more ? "after-1" : null }), /Words 1/, /Words 2/],
    ["a place's Takes", () => <PlaceTakes target={{ kind: "place", id: PLACE, name: "Saffron Yard" }} />, `GET /places/${PLACE}/takes`, "Show more", (n: number, more: boolean) => takeBody(words(n), more), /Words 1/, /Words 2/],
    ["your Takes", () => <MineScreen params={{ list: "takes" }} />, "GET /me/takes", "Show more", (n: number, more: boolean) => takeBody({ ...mine(n), overall: n }, more), /, 1 stars/, /, 2 stars/],
    ["the Takes tab", () => <TakesFeed />, "GET /me/seen", "More Takes", (n: number, more: boolean) => seenBody(n, more), /Words 1/, /Words 2/],
  ])("%s: it adds nothing", async (_what, page, call, button, body, first, late) => {
    const h = await b17Harness();
    // The Takes tab reads on past a page only while it brings no Take, so its first page has one.
    h.hold(call).answer(body(1, true));
    open(h, page());
    const shown = () => screen.queryAllByText(first).length + screen.queryAllByLabelText(first).length;
    const added = () => screen.queryAllByText(late).length + screen.queryAllByLabelText(late).length;
    await waitFor(() => expect(shown()).toBeGreaterThan(0));
    const next = h.hold(call);
    press(screen.getByText(button));
    act(() => forgetRemoved());
    next.answer(body(2, false));
    await calm();
    expect(added()).toBe(0);
  });
});

const chip = (name: string) => within(screen.getByRole("radiogroup", { name: "My Takes" })).getByRole("button", { name });

describe("what the line says after an error", () => {
  it.each([
    [400, /^That wasn't saved: who sees your Takes\./],
    [429, /^That wasn't saved: who sees your Takes\./],
    [500, /^We couldn't confirm that was saved: who sees your Takes\./],
    [502, /^We couldn't confirm that was saved: who sees your Takes\./],
  ])("a %s", async (status, line) => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    const send = h.hold("PATCH /me/profile");
    press(chip("Only me"));
    send.refuse(status);
    expect(await screen.findByText(line)).toBeTruthy();
  });
});

describe("the line about a choice that was not saved", () => {
  it.each([["Today", () => <TonightScreen />], ["Explore", () => <ExploreTab />]])("is on %s, until it is read", async (_tab, page) => {
    const h = await b17Harness();
    const send = takeBack(h, "location");
    open(h, page());
    await calm();
    expect(screen.queryByTestId("choices-lost")).toBeNull();
    send.lose();
    expect(await screen.findByText(/^We couldn't confirm that was saved: a permission\./)).toBeTruthy();
    press(screen.getByTestId("choices-read"));
    expect(screen.queryByTestId("choices-lost")).toBeNull();
  });
});

describe("I'm under 18", () => {
  it("a read from before the newer save does not put the old answer back", async () => {
    const h = await b17Harness();
    open(h, <AccountPage />);
    await screen.findByText("First name");
    const user = (h.deps.session.getState() as unknown as { user: object }).user;
    const sw = () => screen.getByRole("switch", { name: "I'm under 18" });
    const first = h.hold("PATCH /me");
    const read = h.hold("GET /me$");
    press(sw());
    first.refuse(400);
    await screen.findByTestId("choices-lost");
    press(sw());
    await waitFor(() => expect(sw().textContent).not.toContain("Saving…"));
    expect(sw().getAttribute("aria-checked")).toBe("true");
    read.answer({ ...user, saidUnder18: false });
    await calm();
    expect(sw().getAttribute("aria-checked")).toBe("true");
  });
});

/** A dead call is given up after a moment, not after the app's whole limit. */
const shortWait = () => {
  const real = globalThis.setTimeout;
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((f: () => void, ms?: number, ...a: unknown[]) => real(f, ms === CHOICE_TIMEOUT_MS ? 60 : ms, ...(a as []))) as typeof setTimeout);
};

describe("a choice that was given up", () => {
  const PATCH = "PATCH /me/profile";
  it("that fails after a newer one was saved: the page reads what the server has", async () => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    shortWait();
    const dead = h.hold(PATCH);
    press(chip("Friends"));
    await screen.findByTestId("choices-lost");
    press(chip("Only me"));
    await waitFor(() => expect(screen.queryByTestId("saving-takes")).toBeNull());
    await calm();
    // It landed on top of the newer one, and its answer was lost.
    h.world.profilePrivacy.takes = "friends";
    await act(async () => dead.lose());
    await waitFor(() => expect(chip("Friends").getAttribute("aria-pressed") ?? chip("Friends").getAttribute("aria-selected") ?? chip("Friends").getAttribute("aria-checked")).toBe("true"));
  });

  it("answered while the newer one is on its way: its line goes when the newer one is saved", async () => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    shortWait();
    const dead = h.hold(PATCH);
    press(chip("Friends"));
    await screen.findByTestId("choices-lost");
    vi.restoreAllMocks();
    const newer = h.hold(PATCH);
    press(chip("Only me"));
    await act(async () => dead.answer());
    await screen.findByTestId("choices-lost");
    newer.answer();
    await waitFor(() => expect(screen.queryByTestId("saving-takes")).toBeNull());
    expect(screen.queryByTestId("choices-lost")).toBeNull();
  });

  it("an old Saved note does not stay once the food details are deleted", async () => {
    const h = await b17Harness();
    await yes(h, "sensitive_profile");
    await h.deps.api.call("putMySensitive", { body: { diet: ["vegan"], allergies: [], faithRules: [] } as never });
    open(h, <FoodPage />);
    await screen.findByTestId("food-delete");
    shortWait();
    // Deleted, without an answer.
    const dead = h.hold(CONSENT);
    press(screen.getByTestId("food-delete"));
    press(await screen.findByTestId("food-delete-confirm"));
    await screen.findByTestId("choices-lost");
    vi.restoreAllMocks();
    // Edited and saved, then the deletion lands.
    press(await screen.findByTestId("food-edit"));
    press(screen.getByTestId("food-save"));
    await screen.findByText("Saved. We'll filter places with this.");
    await act(async () => dead.answer());
    await waitFor(() => expect(screen.queryByText("Saved. We'll filter places with this.")).toBeNull());
  });
});

describe("a 403 or a 404 that is not from our API", () => {
  it.each([403, 404])("a %s keeps what is on screen", async (status) => {
    const h = await b17Harness();
    const { unmount } = open(h, <PeopleList list="following" />);
    await screen.findByTestId(`person-${FRIEND}`);
    unmount();
    const again = h.hold("GET /me/following");
    open(h, <PeopleList list="following" />);
    again.foreign(status);
    await calm();
    expect(screen.getByTestId(`person-${FRIEND}`)).toBeTruthy();
  });
});

describe("an unfollow on its way", () => {
  const row = () => ({ userId: FRIEND, handle: "wanjiru.ke", firstName: "Wanjiru", photoPath: null, sharedCrews: 1, sharedPlans: 0, following: true });
  async function unfollowing() {
    const h = await b17Harness();
    open(h, <UserProfile userId={FRIEND} />);
    await waitFor(() => expect(screen.getByTestId("follow").textContent).toBe("Following"));
    const send = h.hold(`DELETE /users/${FRIEND}/follow`);
    press(screen.getByTestId("follow"));
    cleanup();
    return { h, send };
  }

  it("Find friends says Saving…, and offers Follow only when the server has it", async () => {
    const { h, send } = await unfollowing();
    h.hold("GET /me/planned-with").answer({ people: [row()] });
    open(h, <FindFriendsScreen />);
    await screen.findByTestId(`friend-${FRIEND}`);
    expect(screen.getByText("Saving…")).toBeTruthy();
    expect(screen.queryByTestId(`follow-${FRIEND}`)).toBeNull();
    send.answer({ ok: true });
    expect(await screen.findByTestId(`follow-${FRIEND}`)).toBeTruthy();
  });

  it("an invite says Saving…, and offers Follow only when the server has it", async () => {
    const { h, send } = await unfollowing();
    const token = `${"a".repeat(27)}.${"b".repeat(22)}`;
    h.hold("GET /seen/invites/").answer({ inviter: { id: FRIEND, handle: "wanjiru.ke", firstName: "Wanjiru", photoPath: null }, expiresAt: new Date(Date.now() + 3_600_000).toISOString(), following: true, mine: false });
    open(h, <InviteScreen token={token} />);
    expect((await screen.findByTestId("invite-saving")).textContent).toBe("Saving…");
    expect(screen.queryByTestId("invite-follow")).toBeNull();
    send.answer({ ok: true });
    expect(await screen.findByTestId("invite-follow")).toBeTruthy();
  });
});

describe("the picks, once the withdrawal is settled", () => {
  /** The shelf as the server fills it: from the person's taste for as long as the server has the yes. */
  async function shelf() {
    const h = await b17Harness();
    await yes(h, "personalisation");
    const personal: boolean[] = [];
    const real = fixturePicksPort();
    const port = { ...real, load: (r: PicksRequest) => { personal.push(h.api.consent("personalisation") === true); return real.load(r); } };
    open(h, <HubLocationProvider device={phone}><TillyPicks port={port} /></HubLocationProvider>);
    await waitFor(() => expect(personal.length).toBeGreaterThan(0));
    await calm();
    return { h, personal };
  }

  it("saved: the shelf is read again, so no card chosen from the person's taste stays", async () => {
    const { h, personal } = await shelf();
    const send = takeBack(h, "personalisation");
    await calm();
    expect(personal.at(-1)).toBe(true);
    send.answer();
    await waitFor(() => expect(personal.at(-1)).toBe(false));
  });

  it("saved, but the answer is lost: also then", async () => {
    const { h, personal } = await shelf();
    const send = takeBack(h, "personalisation");
    await calm();
    // The server has it; only its answer goes missing.
    h.api.lose("POST /me/consents");
    send.answer();
    await waitFor(() => expect(personal.at(-1)).toBe(false));
  });
});

describe("a choice whose older try landed last", () => {
  it("its answer came first: when the newer one is saved, the page reads what the server has", async () => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    shortWait();
    const dead = h.hold("PATCH /me/profile");
    press(chip("Friends"));
    await screen.findByTestId("choices-lost");
    vi.restoreAllMocks();
    const newer = h.hold("PATCH /me/profile");
    press(chip("Only me"));
    await act(async () => dead.answer());
    await screen.findByTestId("choices-lost");
    await calm();
    const read = h.hold("GET /me/profile");
    newer.answer();
    await waitFor(() => expect(screen.queryByTestId("saving-takes")).toBeNull());
    // The older one landed on top of it.
    h.world.profilePrivacy.takes = "friends";
    read.answer();
    await waitFor(() => expect(chip("Friends").getAttribute("aria-pressed") ?? chip("Friends").getAttribute("aria-selected") ?? chip("Friends").getAttribute("aria-checked")).toBe("true"));
  });
});

describe("rows that a block or a deleted Take took away do not come back", () => {
  it("the next comments of a Take add nothing", async () => {
    const h = await b17Harness();
    const comment = (n: number) => ({ id: `44444444-4444-4444-8444-00000000000${n}`, takeId: TAKE, parentId: null, author: { id: FRIEND, handle: null, firstName: "Wanjiru", photoPath: null }, body: `Comment ${n}`, byTakeAuthor: false, up: 0, down: 0, myVote: 0, status: "live", createdAt: new Date().toISOString() });
    h.hold(`GET /takes/${TAKE}/comments`).answer({ comments: [comment(1)], nextAfter: "after-1" });
    open(h, <TakeView takeId={TAKE} />);
    await screen.findByText("Comment 1");
    const next = h.hold(`GET /takes/${TAKE}/comments`);
    press(screen.getByText("More comments"));
    act(() => forgetRemoved());
    next.answer({ comments: [comment(2)], nextAfter: null });
    await calm();
    expect(screen.queryByText("Comment 2")).toBeNull();
  });

  it("a refresh that set out before it is asked for again", async () => {
    const h = await b17Harness();
    const answers: Array<(v: string) => void> = [];
    const { result } = renderHook(() => useLoad(() => new Promise<string>((r) => answers.push(r)), "made-up", true, { remember: true }), inside(h));
    await act(async () => answers[0]!("with the Take"));
    act(() => void result.current.reload());
    act(() => forgetRemoved());
    await act(async () => answers[1]!("with the Take, from before"));
    expect(answers).toHaveLength(3);
    expect(result.current.data).toBe("with the Take");
    await act(async () => answers[2]!("without it"));
    expect(result.current.data).toBe("without it");
  });

  const theirs = (n: number) => take({ id: n === 1 ? TAKE : MY_TAKE, mine: false, text: `Words ${n}` });
  function Tab() {
    const t = useTakesTab({ target: { placeId: PLACE }, on: true });
    return <>{t.head}{t.rows.map((r) => <div key={r.id}>{t.renderRow(r)}</div>)}{t.foot}</>;
  }
  const TAKES = `GET /places/${PLACE}/takes`;

  it("the Takes on a place's page are read again, and a next page from before adds nothing", async () => {
    const h = await b17Harness();
    h.hold(TAKES).answer({ takes: [theirs(1)], nextBefore: "older" });
    open(h, <Tab />);
    await screen.findByText("Words 1");
    const next = h.hold(TAKES);
    press(screen.getByRole("button", { name: "More Takes" }));
    const again = h.hold(TAKES);
    act(() => forgetRemoved());
    next.answer({ takes: [theirs(2)], nextBefore: null });
    again.answer({ takes: [], nextBefore: null });
    await calm();
    expect(screen.queryByText("Words 1")).toBeNull();
    expect(screen.queryByText("Words 2")).toBeNull();
  });

  it("the friends' row on Today is read again", async () => {
    const h = await b17Harness();
    const reads = () => h.api.calls.filter((c) => c.path === "/feeds/friends").length;
    open(h, <TonightScreen />);
    press(await screen.findByText("Seen"));
    await waitFor(() => expect(reads()).toBe(1));
    await calm();
    act(() => forgetRemoved());
    await waitFor(() => expect(reads()).toBe(2));
  });
});

describe("the visit check of a new Take, while location is being turned off", () => {
  const checks = (h: H) => h.api.callsTo("/location-checks").length;
  async function writing(h: H) {
    await yes(h, "location");
    open(h, <Composer target={{ kind: "place", id: PLACE }} />);
    await screen.findByText("How was Saffron Yard?");
    await waitFor(() => expect(screen.getByTestId("check-here").getAttribute("aria-disabled")).not.toBe("true"));
    wired();
    await calm();
  }

  it("does not read the phone's place, on its way or saved", async () => {
    const h = await b17Harness();
    await writing(h);
    const send = takeBack(h, "location");
    press(screen.getByTestId("check-here"));
    expect(await screen.findByText(/the Take just won't say Visited/)).toBeTruthy();
    send.answer();
    await calm();
    press(screen.getByTestId("check-here"));
    expect(await screen.findByTestId("ask-location")).toBeTruthy();
    expect(h.media.locationPermission).not.toHaveBeenCalled();
    expect(h.media.here).not.toHaveBeenCalled();
  });

  it("does not send a place that was being read at the tap", async () => {
    let place!: (at: { lat: number; lng: number; accuracyM: number }) => void;
    const h = await b17Harness({ media: { here: vi.fn(() => new Promise<{ lat: number; lng: number; accuracyM: number }>((r) => { place = r; })) } });
    await writing(h);
    press(screen.getByTestId("check-here"));
    await waitFor(() => expect(h.media.here).toHaveBeenCalledTimes(1));
    takeBack(h, "location");
    await act(async () => place({ lat: -1.26, lng: 36.8, accuracyM: 20 }));
    await calm();
    expect(checks(h)).toBe(0);
    expect(await screen.findByText(/the Take just won't say Visited/)).toBeTruthy();
  });
});

describe("a place asked for before the person left", () => {
  it("is not used for whoever is there afterwards", async () => {
    const h = await b17Harness();
    await yes(h, "location");
    let place!: (at: { lat: number; lng: number }) => void;
    let slow = false;
    const device: DeviceLocation = { ...phone, current: () => (slow ? new Promise((r) => { place = r; }) : Promise.resolve(null)) };
    const { result } = renderHook(() => useHubLocation(), inside(h, (c) => <HubLocationProvider device={device}>{c}</HubLocationProvider>));
    await waitFor(() => expect(result.current.canUseDevice).toBe(true));
    slow = true;
    act(() => void result.current.locateMe());
    await calm();
    await act(async () => h.deps.session.signOut());
    await calm();
    await act(async () => place({ lat: -1.264, lng: 36.803 }));
    await calm();
    expect(result.current.state.kind).not.toBe("device");
    expect(result.current.where).toEqual({});
  });
});

describe("an error that is not from our API", () => {
  it.each([408, 409, 499])("a %s leaves it open whether the choice was saved, in plain words", async (status) => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    const send = h.hold("PATCH /me/profile");
    press(chip("Only me"));
    send.foreign(status);
    const line = await screen.findByText(/who sees your Takes\./);
    expect(line.textContent).toBe("We couldn't confirm that was saved: who sees your Takes. Something went wrong. Try again in a moment.");
  });

  it.each([["no body", ""], ["its own JSON", JSON.stringify({ status: "timeout" })]])("a 408 with %s says the same", async (_what, body) => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    const send = h.hold("PATCH /me/profile");
    press(chip("Only me"));
    send.other(408, body);
    const line = await screen.findByText(/who sees your Takes\./);
    expect(line.textContent).toBe("We couldn't confirm that was saved: who sees your Takes. Something went wrong. Try again in a moment.");
  });

  it.each([
    ["our own refusal", new ApiCallError(400, "bad_request", "Pick one."), "That wasn't saved. Pick one."],
    ["a server error", new ApiCallError(500, "internal", "Oops"), "We couldn't confirm that was saved. That didn't work on our side. Try again in a moment."],
    ["no connection", new ApiCallError(0, "network", "x"), "We couldn't confirm that was saved. We can't reach Plansy right now. Check your connection and try again."],
    ["somebody else's page", new ApiCallError(408, "unavailable", "HTTP 408: not a JSON answer"), "We couldn't confirm that was saved. Something went wrong. Try again in a moment."],
    ["our own refusal with a code that this app does not know yet", new ApiCallError(422, "internal", "Pick one."), "That wasn't saved. Pick one."],
  ])("the other pages say the same after %s", (_what, e, line) => {
    expect(notSaved(e)).toBe(line);
  });
});
