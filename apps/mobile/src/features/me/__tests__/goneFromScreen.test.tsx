/**
 * What the server no longer gives, or what was just removed, leaves the screen and the memory: a 403 or a 404, a block,
 * an unblock, a delete and an unfollow. And lists that are refreshed while they read on, or that could not be
 * refreshed. Made-up people only.
 */
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { ApiCallError } from "@tonightly/contracts";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActivityScreen } from "../../activity";
import { MePlus } from "../../plus";
import { SeenFeedScreen } from "../../seen/Feed";
import { TakeView } from "../../takes/TakeView";
import { forgetLoads, keepLoad, recallLoad } from "../data/memory";
import { useB17 } from "../data/client";
import { useLoad } from "../data/load";
import { useMore } from "../data/pages";
import { tappedPerson, tappedTake, tapPerson, tapTake } from "../data/tapped";
import { CrewsList, PeopleList, UserProfile } from "../People";
import { MineScreen } from "..";
import { STALE } from "../ui";
import { FRIEND, ME, MY_TAKE, TAKE, take } from "./b17Fake";
import { b17Harness } from "./harness";

/** A page's focus effects, kept so a test can take the page out of view and bring it back. */
const focus = vi.hoisted(() => ({ pages: new Set<{ run: () => void | (() => void); off?: void | (() => void) }>() }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router } = await import("@/src/shell/__tests__/setup");
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: () => ({}),
    useFocusEffect: (fn: () => void | (() => void)) => React.useEffect(() => {
      const page: { run: typeof fn; off?: void | (() => void) } = { run: fn, off: fn() };
      focus.pages.add(page);
      return () => {
        focus.pages.delete(page);
        if (page.off) page.off();
      };
    }, [fn]),
    usePathname: () => "/",
    Redirect: () => null,
  };
});

vi.setConfig({ testTimeout: 20_000 });
type H = Awaited<ReturnType<typeof b17Harness>>;
const press = (el: HTMLElement) => fireEvent.click(el);
const tid = (id: string) => screen.getByTestId(id);
const calm = (ms = 40) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const open = (h: H, ui: ReactNode) => render(h.wrap(ui));
const inView = () => [...focus.pages];
const away = (pages: ReturnType<typeof inView>) => act(async () => { for (const p of pages) { if (p.off) p.off(); p.off = undefined; } });
const back = (pages: ReturnType<typeof inView>) => act(async () => { for (const p of pages) p.off = p.run(); });

afterEach(() => {
  cleanup();
  focus.pages.clear();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const PERSON = `GET /users/${FRIEND}$`;

describe("a 403 or a 404 takes away what is on screen", () => {
  it.each([404, 403])("a profile seen before: after a %s nothing of the person is drawn, and the page's own error shows", async (status) => {
    const h = await b17Harness();
    open(h, <UserProfile userId={FRIEND} />);
    await screen.findByText("Out most Fridays.");
    cleanup();
    tapPerson({ id: FRIEND, name: "Wanjiru" });
    const gone = h.hold(PERSON);
    open(h, <UserProfile userId={FRIEND} />);
    gone.refuse(status, "There is no such person.");
    expect(await screen.findByText("There is no such person.")).toBeTruthy();
    for (const theirs of [/Wanjiru/, /wanjiru\.ke/, /Out most Fridays/]) expect(screen.queryByText(theirs)).toBeNull();
    expect(screen.queryByTestId("follow")).toBeNull();
    // Nor from memory: not while it is tried again, and not on the next visit.
    const again = h.hold(PERSON);
    press(screen.getByText("Try again"));
    expect(screen.queryByText(/Wanjiru/)).toBeNull();
    again.refuse(status, "There is no such person.");
    await screen.findByText("There is no such person.");
    cleanup();
    const next = h.hold(PERSON);
    open(h, <UserProfile userId={FRIEND} />);
    expect(screen.queryByText(/Wanjiru/)).toBeNull();
    next.refuse(status);
    await calm();
  });

  const others: Array<[string, () => ReactNode, string, RegExp]> = [
    // "a Take" stays green if the reader keeps the old copy after a 404: the Take page shows the error
    // in its place, so nobody sees the copy. The other four cases turn red then.
    ["a Take", () => <TakeView takeId={TAKE} />, `GET /takes/${TAKE}$`, /vegan menu is short/],
    ["Following", () => <PeopleList list="following" />, "GET /me/following", /Wanjiru/],
    ["Crews", () => <CrewsList />, "GET /crews", /Friday crew/],
    ["Seen", () => <SeenFeedScreen />, "GET /me/seen", /vegan menu is short/],
    ["Activity", () => <ActivityScreen />, "GET /me/activity", /pitched Kiko's/],
  ];
  it.each(others)("%s: the old copy goes, and the error shows", async (_what, page, call, old) => {
    const h = await b17Harness();
    open(h, page());
    await screen.findAllByText(old);
    // The first visit reads more than what shows first: none of it may still be on its way when the next read is held.
    await h.answered();
    cleanup();
    const gone = h.hold(call);
    open(h, page());
    expect(screen.getAllByText(old).length).toBeGreaterThan(0);
    gone.refuse(404, "Not here any more.");
    expect(await screen.findByText("Not here any more.")).toBeTruthy();
    expect(screen.queryByText(old)).toBeNull();
  });

  it("the reader itself: also without a memory, and any other failure keeps what was read", async () => {
    const h = await b17Harness();
    let fail: ApiCallError | null = null;
    const read = async () => {
      if (fail) throw fail;
      return "the answer";
    };
    const { result } = renderHook(() => useLoad(read, "made-up"), { wrapper: ({ children }) => h.wrap(children) });
    await waitFor(() => expect(result.current.data).toBe("the answer"));
    fail = new ApiCallError(500, "internal", "Down.");
    await act(() => result.current.reload());
    expect(result.current.data).toBe("the answer");
    fail = new ApiCallError(403, "forbidden", "Not yours.");
    await act(() => result.current.reload());
    expect([result.current.data, result.current.error]).toEqual([null, "Not yours."]);
  });
});

describe("the memory is emptied", () => {
  const fill = () => {
    keepLoad(`${ME}:made-up`, { of: "Wanjiru" });
    tapPerson({ id: FRIEND, name: "Wanjiru" });
    tapTake(take({ id: TAKE }));
  };
  const left = () => [recallLoad(`${ME}:made-up`), tappedPerson(FRIEND), tappedTake(TAKE)];
  const EMPTY = [null, null, null];

  it.each([
    ["a block", "blockUser", { params: { userId: FRIEND } }],
    ["an unblock", "unblockUser", { params: { userId: FRIEND } }],
    ["a deleted Take", "deleteTake", { params: { takeId: MY_TAKE } }],
  ])("after %s", async (_what, name, req) => {
    const h = await b17Harness();
    const { result } = renderHook(() => useB17(), { wrapper: ({ children }) => h.wrap(children) });
    fill();
    expect(left()).not.toContain(null);
    await act(async () => void (await result.current.call(name as "blockUser", req as never)));
    expect(left()).toEqual(EMPTY);
  });

  it.each([403, 404])("after a %s: that page's copy, and what was tapped", async (status) => {
    const h = await b17Harness();
    open(h, <PeopleList list="following" />);
    await screen.findByTestId(`person-${FRIEND}`);
    expect(recallLoad(`${ME}:following`)).not.toBeNull();
    cleanup();
    tapPerson({ id: FRIEND, name: "Wanjiru" });
    h.hold("GET /me/following").refuse(status);
    open(h, <PeopleList list="following" />);
    await waitFor(() => expect(recallLoad(`${ME}:following`)).toBeNull());
    expect(tappedPerson(FRIEND)).toBeNull();
  });

  it("at an unfollow, and again when it is saved: nothing read on the way is kept", async () => {
    const h = await b17Harness();
    open(h, <UserProfile userId={FRIEND} />);
    await waitFor(() => expect(tid("follow").textContent).toBe("Following"));
    fill();
    const send = h.hold(`DELETE /users/${FRIEND}/follow`);
    press(tid("follow"));
    expect(left()).toEqual(EMPTY);
    // Read, or tapped, while it is on its way.
    fill();
    send.answer({ ok: true });
    await waitFor(() => expect(screen.queryByTestId("follow-saving")).toBeNull());
    expect(left()).toEqual(EMPTY);
  });

  it("a read that set out before it was emptied does not put its answer back", async () => {
    const h = await b17Harness();
    const read = h.hold("GET /crews");
    open(h, <CrewsList />);
    forgetLoads();
    read.answer();
    await screen.findByText("Friday crew");
    expect(recallLoad(`${ME}:crews`)).toBeNull();
  });
});

describe("the list underneath, after a block or a deleted Take", () => {
  it.each([
    ["a block", "blockUser", { params: { userId: FRIEND } }],
    ["a deleted Take", "deleteTake", { params: { takeId: TAKE } }],
  ])("%s: its rows are gone before it comes back, and stay gone when it can't be read", async (_what, name, req) => {
    const h = await b17Harness();
    open(h, <SeenFeedScreen />);
    await screen.findByText(/vegan menu is short/);
    const list = inView();
    await away(list);
    const { result } = renderHook(() => useB17(), { wrapper: ({ children }) => h.wrap(children) });
    await act(async () => void (await result.current.call(name as "blockUser", req as never)));
    expect(screen.queryByText(/vegan menu is short/)).toBeNull();
    h.hold("GET /me/seen").refuse();
    await back(list);
    expect(await screen.findByText("Try again")).toBeTruthy();
    expect(screen.queryByText(/vegan menu is short/)).toBeNull();
    expect(screen.queryByText(STALE)).toBeNull();
  });

  it("a list that does not read on coming back does so after a block", async () => {
    const h = await b17Harness();
    open(h, <PeopleList list="followers" />);
    await screen.findByTestId(`person-${FRIEND}`);
    const list = inView();
    await away(list);
    const { result } = renderHook(() => useB17(), { wrapper: ({ children }) => h.wrap(children) });
    await act(async () => void (await result.current.call("blockUser", { params: { userId: FRIEND } })));
    expect(screen.queryByTestId(`person-${FRIEND}`)).toBeNull();
    h.hold("GET /me/followers").answer({ users: [] });
    await back(list);
    expect(await screen.findByText("No followers yet.")).toBeTruthy();
  });

  it("the page in view keeps what it draws", async () => {
    const h = await b17Harness();
    open(h, <CrewsList />);
    await screen.findByText("Friday crew");
    const { result } = renderHook(() => useB17(), { wrapper: ({ children }) => h.wrap(children) });
    await act(async () => void (await result.current.call("blockUser", { params: { userId: FRIEND } })));
    expect(screen.getByText("Friday crew")).toBeTruthy();
  });
});

describe("lists", () => {
  const item = (n: number) => ({ id: `33333333-3333-4333-8333-00000000001${n}`, type: "take_comment", title: `Row ${n}`, body: "", url: null, at: new Date(Date.now() - n * 60_000).toISOString(), opened: true });

  it("a refresh while the next page loads leaves no gap", async () => {
    const h = await b17Harness();
    h.hold("GET /me/activity").answer({ items: [item(3), item(4)], nextBefore: "after-4" });
    open(h, <ActivityScreen />);
    await screen.findByText("Row 4");
    const page = h.hold("GET /me/activity");
    press(screen.getByText("Show more"));
    // Two new rows at the top: the list now ends at row 2.
    h.hold("GET /me/activity").answer({ items: [item(1), item(2)], nextBefore: "after-2" });
    h.hold("GET /me/activity").answer({ items: [item(3), item(4)], nextBefore: "after-4" });
    const list = inView();
    await away(list);
    await back(list);
    await screen.findByText("Row 1");
    page.answer({ items: [item(5)], nextBefore: null });
    await calm();
    // Row 5 comes under row 4, which this list no longer reaches: the late page is dropped, not put under row 2.
    expect(screen.queryByText("Row 5")).toBeNull();
    press(screen.getByText("Show more"));
    await screen.findByText("Row 4");
    expect(screen.getAllByText(/^Row \d$/).map((r) => r.textContent)).toEqual(["Row 1", "Row 2", "Row 3", "Row 4"]);
  });

  it("the end of the list asks by itself once for each place, and again when a refresh brings it back there", async () => {
    const load = vi.fn(async () => undefined);
    const { result, rerender } = renderHook(({ end }) => useMore(end, load, () => undefined), { initialProps: { end: "a" } });
    await act(async () => result.current.nearEnd());
    await act(async () => result.current.nearEnd());
    expect(load).toHaveBeenCalledTimes(1);
    rerender({ end: "b" });
    rerender({ end: "a" });
    await act(async () => result.current.nearEnd());
    expect(load).toHaveBeenCalledTimes(2);
  });

  const stale: Array<[string, () => ReactNode, string, RegExp]> = [
    ["a profile", () => <UserProfile userId={FRIEND} />, PERSON, /Out most Fridays/],
    ["their Takes", () => <UserProfile userId={FRIEND} />, `GET /users/${FRIEND}/takes`, /vegan menu is short/],
    ["Followers", () => <PeopleList list="followers" />, "GET /me/followers", /Wanjiru/],
    ["Following", () => <PeopleList list="following" />, "GET /me/following", /Wanjiru/],
    ["Crews", () => <CrewsList />, "GET /crews", /Friday crew/],
    ["the Plansy plan", () => <MePlus />, "GET /me/plan", /8 of 20/],
  ];
  it.each(stale)("%s: a refresh that fails says that the rows are from before", async (_what, page, call, old) => {
    const h = await b17Harness();
    open(h, page());
    await screen.findByText(old);
    await calm();
    expect(screen.queryByText(STALE)).toBeNull();
    cleanup();
    const gone = h.hold(call);
    open(h, page());
    gone.refuse();
    expect(await screen.findByText(STALE)).toBeTruthy();
    expect(screen.getByText(old)).toBeTruthy();
  });

  it("the reason for a refused tap is outside the list, at the bottom of the screen", async () => {
    const h = await b17Harness();
    open(h, <MineScreen params={{ list: "spots" }} />);
    await screen.findByText("Saffron Yard");
    h.hold("DELETE /me/saves").refuse(400);
    press(screen.getByLabelText("Remove from saved"));
    const line = await screen.findByText(/That wasn't saved/);
    expect(tid("saves-list").contains(line)).toBe(false);
  });
});
