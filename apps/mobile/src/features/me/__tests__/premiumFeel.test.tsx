/**
 * The feel of Me, Seen, Takes, Activity, Settings and Plus: lists that recycle and load on, presses that answer,
 * swipes, pushed pages, shared faces, changes shown at once and taken back when the server says no, kept rows and
 * shaped waits. jsdom has no finger and no layout: the star gesture is caught and driven by hand. How it all feels,
 * and how smooth it is, can only be judged on a phone. Made-up people only.
 */
import { HapticsProvider, type HapticKind } from "@tonightly/ui-native/v2";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { ActivityScreen } from "../../activity";
import { PlusUpgrade } from "../../plus";
import { FindFriendsScreen } from "../../seen/FindFriends";
import { ConsentsPage } from "../../settings/ConsentsPage";
import { NotificationsPage } from "../../settings/Notifications";
import { DotsInput, StarInput } from "../../takes/inputs";
import { starAt } from "../../takes/model";
import { PlaceTakes } from "../../takes/PlaceTakes";
import { TakeView } from "../../takes/TakeView";
import { addNew, readUpTo } from "../data/pages";
import { Button, Chip } from "../kit";
import { PeopleList, UserProfile } from "../People";
import { MeProfile } from "../Profile";
import { FRIEND, MY_TAKE, PLACE, TAKE } from "./b17Fake";
import { b17Harness } from "./harness";
import { MeStack } from "./meStack";

type Pan = Partial<Record<"onActivate" | "onUpdate" | "onFinalize", (e?: unknown) => void>> & { activeOffsetX?: number[]; failOffsetY?: number[] };
const pans: Pan[] = [];
vi.mock("react-native-gesture-handler", async (load) => ({
  ...(await load<object>()),
  usePanGesture: (c: Pan) => { pans.push(c); return c; },
  GestureDetector: ({ children }: { children: ReactNode }) => children,
}));

vi.setConfig({ testTimeout: 20_000 });

const press = (el: HTMLElement) => fireEvent.click(el);
const tid = (id: string) => screen.getByTestId(id);
const felt: HapticKind[] = [];
const Felt = ({ children }: { children: ReactNode }) => <HapticsProvider engine={(k) => felt.push(k)}>{children}</HapticsProvider>;

type Harness = Awaited<ReturnType<typeof b17Harness>>;
const draw = (h: Harness, ui: ReactNode) => render(h.wrap(<Felt>{ui}</Felt>));

afterEach(() => {
  cleanup();
  felt.length = 0;
  pans.length = 0;
  router.push.mockReset();
  router.back.mockReset();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("M3-07: the screens' own kit presses like the app kit", () => {
  it("a plain row is silent, a filled button taps light, a chip ticks and a delete warns", async () => {
    const h = await b17Harness();
    draw(h, <MeProfile />);
    press(await screen.findByTestId("me-appearance"));
    expect(felt).toEqual([]);
    cleanup();
    render(h.wrap(<Felt><Button onPress={() => undefined}>Go</Button><Chip selected={false} onPress={() => undefined}>Chill</Chip></Felt>));
    press(screen.getByRole("button", { name: "Go" }));
    press(screen.getByText("Chill"));
    expect(felt).toEqual(["light", "selection"]);
    cleanup();
    felt.length = 0;
    draw(h, <TakeView takeId={MY_TAKE} />);
    press(await screen.findByLabelText("More"));
    press(await screen.findByTestId("take-delete"));
    expect(felt).toContain("warning");
  });
});

describe("M3-16: what can be pressed answers the press", () => {
  it("Plus choices and the composer's dots tick", async () => {
    const h = await b17Harness();
    draw(h, <PlusUpgrade />);
    press(await screen.findByTestId("plus-year"));
    expect(tid("plus-year").getAttribute("aria-checked")).toBe("true");
    expect(felt).toEqual(["selection"]);
    cleanup();
    felt.length = 0;
    const change = vi.fn();
    render(h.wrap(<Felt><DotsInput label="Food" value={2} onChange={change} /></Felt>));
    press(tid("dot-Food-4"));
    expect(change).toHaveBeenCalledWith(4);
    expect(felt).toEqual(["selection"]);
  });
});

describe("M5-08: long lists recycle and load on", () => {
  it("a place's Takes and Activity are the kit's list, not rows in a scroll view", async () => {
    const h = await b17Harness();
    draw(h, <PlaceTakes target={{ kind: "place", id: PLACE }} />);
    expect(await screen.findByTestId("place-takes-list")).toBeTruthy();
    cleanup();
    draw(h, <ActivityScreen />);
    expect(await screen.findByTestId("activity-list")).toBeTruthy();
  });

  it("a refresh reads as far as was read before, and a page never repeats a row", async () => {
    const pages: Record<string, { rows: number[]; next: string | null }> = { "": { rows: [1, 2], next: "a" }, a: { rows: [3, 4], next: "b" }, b: { rows: [5], next: null } };
    const read = vi.fn(async (cursor?: string) => pages[cursor ?? ""]!);
    const got = await readUpTo(read, (p) => p.next, (p) => p.rows.length, (p, more) => ({ rows: [...p.rows, ...more.rows], next: more.next }), 4);
    expect(got).toEqual({ rows: [1, 2, 3, 4], next: "b" });
    expect(addNew([{ id: "1" }], [{ id: "1" }, { id: "2" }])).toEqual([{ id: "1" }, { id: "2" }]);
  });
});

describe("M6-08: your Takes, saves and lists are pushed pages", () => {
  it("a Me row pushes, Me stays as it was underneath, and Back pops", async () => {
    const h = await b17Harness();
    draw(h, <MeStack />);
    const me = await screen.findByTestId("me-name");
    press(tid("open-spots"));
    expect(router.push).toHaveBeenCalledWith("/seen?view=mine&list=spots");
    expect(await screen.findByTestId("me-spots")).toBeTruthy();
    expect(tid("me-name")).toBe(me);
    press(screen.getByLabelText("Back to Me"));
    expect(router.back).toHaveBeenCalled();
    expect(screen.queryByTestId("me-spots")).toBeNull();
  });
});

describe("M6-09: a face carries from the row to the profile", () => {
  it("the profile draws the tapped name and face before the server answers", async () => {
    const h = await b17Harness();
    draw(h, <PeopleList list="following" />);
    press(await screen.findByTestId(`person-${FRIEND}`));
    expect(router.push).toHaveBeenCalled();
    cleanup();
    const held = h.hold(`GET /users/${FRIEND}$`);
    draw(h, <UserProfile userId={FRIEND} />);
    // Looked at before any answer can have come, so the name is the tapped one.
    expect(screen.getByRole("heading", { name: "Wanjiru" })).toBeTruthy();
    expect(screen.getByLabelText("Loading")).toBeTruthy();
    held.answer();
    expect(await screen.findByText("Out most Fridays.")).toBeTruthy();
  });
});

describe("M7-05: swipes on rows and across the stars", () => {
  it("an unread Activity row has a Read swipe action", async () => {
    const h = await b17Harness();
    draw(h, <ActivityScreen />);
    const first = h.world.activity[0]!;
    await screen.findByTestId(`activity-${first.id}`);
    press(screen.getByRole("button", { name: "Read", hidden: true }));
    await waitFor(() => expect(tid(`activity-${first.id}`).getAttribute("aria-label")).not.toContain("New."));
  });

  it("a saved row has a Remove swipe action: it goes at once, and comes back with a line if the server refuses", async () => {
    const h = await b17Harness();
    draw(h, <MeStack />);
    press(await screen.findByTestId("open-spots"));
    expect(await screen.findByText("Saffron Yard")).toBeTruthy();
    const held = h.hold("DELETE /me/saves");
    press(screen.getByRole("button", { name: "Remove", hidden: true }));
    await waitFor(() => expect(screen.queryByText("Saffron Yard")).toBeNull());
    held.refuse(400);
    expect(await screen.findByText("Saffron Yard")).toBeTruthy();
    expect(await screen.findByText(/That wasn't saved/)).toBeTruthy();
  });

  it("a finger slides across the stars, sideways only, and each half step ticks once", async () => {
    const h = await b17Harness();
    const change = vi.fn();
    render(h.wrap(<Felt><StarInput value={null} onChange={change} /></Felt>));
    const pan = pans.at(-1)!;
    expect(pan.activeOffsetX).toEqual([-6, 6]);
    expect(pan.failOffsetY).toEqual([-10, 10]);
    act(() => { pan.onActivate!({ x: 10 }); });
    await waitFor(() => expect(change).toHaveBeenLastCalledWith(1));
    act(() => { pan.onUpdate!({ x: 250 }); pan.onUpdate!({ x: 251 }); });
    await waitFor(() => expect(change).toHaveBeenLastCalledWith(5));
    expect(change.mock.calls.length).toBe(2);
    expect(felt).toEqual(["selection", "selection"]);
    act(() => { pan.onFinalize!(); });
  });

  it("works out the star under a point", () => {
    expect(starAt(-20, 44, 8)).toBe(1);
    expect(starAt(30, 44, 8)).toBe(1);
    expect(starAt(60, 44, 8)).toBe(1.5);
    expect(starAt(900, 44, 8)).toBe(5);
  });
});

describe("M8-06: the screen changes first, then sends", () => {
  it("a reaction counts at once, and a refused one is taken back with a line", async () => {
    const h = await b17Harness();
    draw(h, <TakeView takeId={TAKE} />);
    const chips = await screen.findByRole("group", { name: "React to this Take" });
    const chip = () => within(chips).getAllByRole("button")[0]!;
    const was = chip().textContent;
    const send = h.hold(`PUT /takes/${TAKE}/reactions`);
    press(chip());
    expect(chip().textContent).not.toBe(was);
    expect(felt).toEqual(["light"]);
    send.refuse(400);
    await waitFor(() => expect(chip().textContent).toBe(was));
    expect(screen.getByText(/That wasn't saved/)).toBeTruthy();
  });

  it("Follow back goes at once, and a refusal says so and puts it back", async () => {
    const h = await b17Harness();
    // Someone who follows you and whom you do not follow yet.
    h.hold("GET /me/following").answer({ users: [] });
    // The read after the refusal: the server has no such follow.
    h.hold("GET /me/following").answer({ users: [] });
    draw(h, <PeopleList list="followers" />);
    const back = await screen.findByText("Follow back");
    const send = h.hold(`POST /users/${FRIEND}/follow`);
    press(back);
    expect(screen.queryByText("Follow back")).toBeNull();
    expect(felt).toEqual(["light"]);
    send.refuse(400);
    expect(await screen.findByText(/That wasn't saved/)).toBeTruthy();
    expect(screen.getByText("Follow back")).toBeTruthy();
  });

  it.each([["Followers", () => <PeopleList list="followers" />, "We couldn't check who you follow already."], ["a profile", () => <UserProfile userId={FRIEND} />, "We couldn't check if you follow Wanjiru already."]] as const)("%s: no Follow button until the list of who you follow is in; a refusal says so, with Try again", async (_n, page, words) => {
    const h = await b17Harness();
    const list = h.hold("GET /me/following");
    draw(h, page());
    await screen.findAllByText("Wanjiru");
    await act(async () => void (await new Promise((r) => setTimeout(r, 50))));
    expect(screen.queryByText(/^Follow( back)?$/)).toBeNull();
    list.refuse();
    expect(await screen.findByText(words)).toBeTruthy();
    expect(screen.queryByText(/^Follow( back)?$/)).toBeNull();
    h.hold("GET /me/following").answer({ users: [] });
    fireEvent.click(screen.getByTestId("follows-again"));
    expect(await screen.findByText("Follow back")).toBeTruthy();
    expect(screen.queryByText(words)).toBeNull();
  });

  it("Find friends says Following before the answer, and puts Follow back if refused", async () => {
    const h = await b17Harness();
    const listed = h.hold("GET /me/planned-with");
    draw(h, <FindFriendsScreen />);
    listed.answer({ people: [{ userId: FRIEND, handle: "wanjiru.ke", firstName: "Wanjiru", photoPath: null, sharedCrews: 1, sharedPlans: 0, following: false }] });
    const button = await screen.findByTestId(`follow-${FRIEND}`);
    const send = h.hold(`POST /users/${FRIEND}/follow`);
    press(button);
    expect(screen.queryByTestId(`follow-${FRIEND}`)).toBeNull();
    expect(screen.getByText("Following")).toBeTruthy();
    send.refuse(400);
    expect(await screen.findByTestId(`follow-${FRIEND}`)).toBeTruthy();
    expect(screen.getByText(/That wasn't saved/)).toBeTruthy();
  });

  it("one notification switch never locks the others, and a refused one goes back with a line", async () => {
    const h = await b17Harness();
    // A phone that gets notifications: the yes is kept, the phone allows them and the account lists it.
    await h.deps.api.call("recordConsent", { body: { type: "notifications" as never, granted: true, wordingVersion: "v-test", surface: "ios.onboarding" } });
    draw(h, <NotificationsPage push={{ allowed: async () => true, request: async () => "ExponentPushToken[made-up-0003]" }} />);
    const row = () => screen.getByRole("switch", { name: /Thursday weekend ideas/ });
    await screen.findByRole("switch", { name: /Thursday weekend ideas/ });
    const was = row().getAttribute("aria-checked");
    const send = h.hold("PUT /me/notification-settings");
    press(row());
    expect(row().getAttribute("aria-checked")).not.toBe(was);
    for (const other of screen.getAllByRole("switch")) expect(other.getAttribute("aria-disabled")).not.toBe("true");
    send.refuse(400);
    expect(await screen.findByText(/That wasn't saved/)).toBeTruthy();
    expect(row().getAttribute("aria-checked")).toBe(was);
  });

  it("a consent turned off says it is saving until the server has it, and never looks given early", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "location" as never, granted: true, wordingVersion: "v-test", surface: "ios.onboarding" } });
    draw(h, <ConsentsPage />);
    const row = () => screen.getByRole("switch", { name: /[Ll]ocation/ });
    await waitFor(() => expect(row().getAttribute("aria-checked")).toBe("true"));
    const send = h.hold("POST /me/consents");
    press(row());
    press(await screen.findByTestId("turn-off-confirm"));
    expect(row().getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText(/Saving…/)).toBeTruthy();
    send.refuse();
    expect(await screen.findByText(/We couldn't confirm that was saved/)).toBeTruthy();
  });

  it("mark all read empties the unread at once and says if some could not be saved", async () => {
    const h = await b17Harness();
    draw(h, <ActivityScreen />);
    const all = await screen.findByTestId("mark-read");
    const send = h.hold("POST /me/notifications");
    press(all);
    await waitFor(() => expect(screen.queryByTestId("mark-read")).toBeNull());
    send.refuse();
    expect(await screen.findByText(/couldn't be marked read/)).toBeTruthy();
  });
});

describe("M9-06: what was on screen stays", () => {
  it("a page shown again draws its last answer at once, while the new one is on its way", async () => {
    const h = await b17Harness();
    draw(h, <PeopleList list="following" />);
    await screen.findByTestId(`person-${FRIEND}`);
    cleanup();
    const held = h.hold("GET /me/following");
    draw(h, <PeopleList list="following" />);
    expect(tid(`person-${FRIEND}`)).toBeTruthy();
    held.answer();
  });
});

describe("M9-07: a wait has the shape of the page", () => {
  it("shows row shapes with a spoken label, not a bare spinner", async () => {
    const h = await b17Harness();
    const held = h.hold("GET /me/following");
    draw(h, <PeopleList list="following" />);
    const wait = screen.getByLabelText("Loading");
    // Rows of shapes, and no turning circle inside or around them.
    expect(wait.querySelectorAll("div").length).toBeGreaterThan(8);
    expect(wait.querySelector("circle")).toBeNull();
    held.answer();
    expect(await screen.findByTestId(`person-${FRIEND}`)).toBeTruthy();
  });
});
