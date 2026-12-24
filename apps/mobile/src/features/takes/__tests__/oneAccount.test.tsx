/** Takes lists belong to one account: the place page's Takes, the Takes feed, Seen and a place's Takes. Made-up people only. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Text, View } from "react-native";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { b17Harness } from "../../me/__tests__/harness";
import { FRIEND, PLACE, take } from "../../me/__tests__/b17Fake";
import type { Take } from "../../me/data/types";
import { useTakesTab } from "../../place/ReviewsTab";
import { SeenFeedScreen } from "../../seen/Feed";
import { TakesFeed } from "../Feed";
import { PlaceTakes } from "../PlaceTakes";

vi.setConfig({ testTimeout: 30_000 });

const ANN = "7d4e79da-7d92-406c-b496-ccbc7378f047";
type Name = "Ann" | "Ben";
const id = (n: number) => `ffffffff-0000-4000-8000-${String(n).padStart(12, "0")}`;
/** A person's list: "Ann 1" on the first page, "Ann 2" on the next. */
const row = (who: Name, page: number, o: Partial<Take> = {}) =>
  take({ id: id((who === "Ann" ? 10 : 20) + page), text: `${who} ${page}`, author: { id: FRIEND, handle: null, firstName: "Wanjiru", photoPath: null }, ...o });
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

/** The app with Ann signed in, on an API that gives each person their own two pages. `hold` keeps the next second page waiting. */
async function setup() {
  const h = await b17Harness();
  const { session } = h.deps;
  const next = globalThis.fetch;
  let gate: Promise<void> | null = null;
  const who = (): Name | null => {
    const s = session.getState();
    return s.status !== "signedIn" ? null : s.user.id === ANN ? "Ann" : "Ben";
  };
  vi.stubGlobal("fetch", (async (url: string, init?: RequestInit) => {
    const u = new URL(url, "http://api.test");
    const path = u.pathname.replace(/^\/api/, "");
    const asker = who();
    if (path === `/places/${PLACE}/takes`) {
      // "Everyone": the same Take for all.
      if (u.searchParams.get("view") === "all") return json({ takes: [take({ id: id(1), text: "For all" })], nextBefore: null });
      const second = u.searchParams.has("before");
      if (second) await gate;
      return json(asker ? { takes: [row(asker, second ? 2 : 1)], nextBefore: second ? null : "older" } : { takes: [], nextBefore: null });
    }
    if (path === "/me/seen" && asker) {
      const second = u.searchParams.get("page") === "1";
      if (second) await gate;
      const t = row(asker, second ? 2 : 1);
      return json({ items: [{ kind: "take", id: t.id, at: t.createdAt, take: t, name: "Kiko's Kitchen", category: "food", why: null }], coldStart: false, nextPage: second ? null : 1 });
    }
    if (/\/reactions\//.test(path)) {
      await gate;
      return json({ counts: { yummy: 3 }, mine: ["yummy"] });
    }
    return next(url, init);
  }) as typeof fetch);
  const signOut = () => act(async () => session.signOut());
  /** Ben, on the same phone. */
  const benSignsIn = () => act(async () => {
    h.api.nextPerson();
    await session.startPhone(h.api.phone);
    await session.verifyPhone(h.api.phone, "123456");
  });
  const hold = () => {
    let go = () => {};
    gate = new Promise<void>((r) => (go = r));
    return () => act(async () => {
      go();
      gate = null;
      await new Promise((r) => setTimeout(r, 30));
    });
  };
  return { h, signOut, benSignsIn, hold };
}

/** The Takes tab of a place page, as the page draws it. */
function Tab() {
  const t = useTakesTab({ target: { placeId: PLACE }, on: true });
  return <View>{t.head}{t.rows.map((r) => <View key={r.id}>{t.renderRow(r)}</View>)}{t.foot}<Text>end</Text></View>;
}
const network = () => fireEvent.click(screen.getByText("People I follow"));
const texts = () => [...(document.body.textContent ?? "").matchAll(/(Ann|Ben) \d/g)].map((m) => m[0]);
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const PAGES: Array<[string, () => ReactElement, string, () => void]> = [
  ["a place page's Takes tab", () => <Tab />, "More Takes", network],
  ["the Takes feed", () => <TakesFeed />, "More Takes", () => {}],
  ["Seen", () => <SeenFeedScreen />, "Show more", () => {}],
  ["a place's Takes", () => <PlaceTakes target={{ kind: "place", id: PLACE, name: "Kiko's Kitchen" }} />, "Show more", () => {}],
];

describe.each(PAGES)("%s", (_name, ui, more, open) => {
  it("the next page is added under the first for the same person", async () => {
    const s = await setup();
    render(s.h.wrap(ui()));
    open();
    await waitFor(() => expect(texts()).toEqual(["Ann 1"]));
    press(more);
    await waitFor(() => expect(texts()).toEqual(["Ann 1", "Ann 2"]));
  });

  it("the next person to sign in sees their own list, from its first page", async () => {
    const s = await setup();
    render(s.h.wrap(ui()));
    open();
    await waitFor(() => expect(texts()).toEqual(["Ann 1"]));
    press(more);
    await waitFor(() => expect(texts()).toEqual(["Ann 1", "Ann 2"]));
    await s.signOut();
    await waitFor(() => expect(texts()).toEqual([]));
    await s.benSignsIn();
    await waitFor(() => expect(texts()).toContain("Ben 1"));
    expect(texts()).toEqual(["Ben 1"]);
  });

  it("an answer that comes after the account changed is not added", async () => {
    const s = await setup();
    render(s.h.wrap(ui()));
    open();
    await waitFor(() => expect(texts()).toEqual(["Ann 1"]));
    const answer = s.hold();
    press(more);
    await s.signOut();
    await s.benSignsIn();
    await waitFor(() => expect(texts()).toEqual(["Ben 1"]));
    await answer();
    expect(texts()).toEqual(["Ben 1"]);
    // Ben's own next page still comes.
    press(more);
    await waitFor(() => expect(texts()).toEqual(["Ben 1", "Ben 2"]));
  });

  it("nor with nobody signed in", async () => {
    const s = await setup();
    render(s.h.wrap(ui()));
    open();
    await waitFor(() => expect(texts()).toEqual(["Ann 1"]));
    const answer = s.hold();
    press(more);
    await s.signOut();
    await answer();
    expect(texts()).toEqual([]);
  });
});

describe("reactions on a place page's Takes tab", () => {
  it("are drawn for the person who gave them", async () => {
    const s = await setup();
    render(s.h.wrap(<Tab />));
    fireEvent.click(await screen.findByText("Yummy · 2"));
    expect(await screen.findByText("Yummy · 3")).toBeTruthy();
    await s.signOut();
    await s.benSignsIn();
    expect(await screen.findByText("Yummy · 2")).toBeTruthy();
    expect(screen.queryByText("Yummy · 3")).toBeNull();
  });

  it("an answer that comes after the account changed is not drawn", async () => {
    const s = await setup();
    render(s.h.wrap(<Tab />));
    const chip = await screen.findByText("Yummy · 2");
    const answer = s.hold();
    fireEvent.click(chip);
    await s.signOut();
    await s.benSignsIn();
    expect(await screen.findByText("Yummy · 2")).toBeTruthy();
    await answer();
    expect(screen.queryByText("Yummy · 3")).toBeNull();
  });
});
