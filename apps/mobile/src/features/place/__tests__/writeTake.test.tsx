// "Write a Take" from a place page, followed to the end: the composer that exists opens for this place, the Take is
// sent without a plan, once, and going back leads to the place. Signed out it asks for a sign-in and sends nothing.
// Made-up place, person and API.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { wired } from "@/src/shell/__tests__/wired";
import { b17Harness } from "../../me/__tests__/harness";
import { PLACE } from "../../me/__tests__/b17Fake";
import { NewTakeScreen, TakeScreen } from "../../takes";
import { PlaceScreen } from "../PlaceScreen";

vi.setConfig({ testTimeout: 20_000 });

const NAME = "Saffron Yard";
const PAGE = {
  id: PLACE, name: NAME, category: "food", subcategory: "grill", location: { lat: -1.26, lng: 36.8 }, areaId: null, priceBand: 2,
  pricePerHeadMinor: null, currency: "KES", status: "open", isClaimed: false, distanceM: null, address: null, cityId: null, phone: null,
  whatsapp: null, website: null, instagram: null, hours: null, bookingMethod: null, groupCapacity: null, ageLimit: null,
  description: null, opensOn: null, lastVerified: null, lastSeen: null, credits: [], photos: [], vibes: [], buzz: [],
};

const paramsOf = (href: string) => Object.fromEntries(new URL(href, "http://app.test").searchParams);

/** The place page with what it pushes drawn over it, as the app's stack does: push adds, replace swaps the top, back removes it. */
const pages: string[] = [];
function PlaceStack() {
  const [, redraw] = useState(0);
  useEffect(() => {
    const show = () => redraw((n) => n + 1);
    router.push.mockImplementation((href: string) => { pages.push(href); show(); });
    router.replace.mockImplementation((href: string) => { pages.splice(-1, 1, href); show(); });
    router.back.mockImplementation(() => { pages.pop(); show(); });
    return () => { router.push.mockReset(); router.replace.mockReset(); router.back.mockReset(); };
  }, []);
  const top = pages.at(-1);
  const p = top ? paramsOf(top) : null;
  return (
    <>
      <PlaceScreen />
      {p ? <div data-testid="pushed">{p.view === "write" ? <NewTakeScreen params={p} /> : p.view === "take" ? <TakeScreen params={p} /> : null}</div> : null}
    </>
  );
}

async function openPlace(signedIn: boolean) {
  const h = await b17Harness({ signedIn });
  const { searchParams } = await import("@/src/shell/__tests__/setup");
  searchParams.placeId = PLACE;
  const answer = h.hold(`GET /places/${PLACE}$`);
  render(h.wrap(<PlaceStack />));
  await act(async () => answer.answer({ place: PAGE }));
  await screen.findByTestId("place");
  // "Write a Take" is in the Takes tab, its one place on the page (F10).
  await act(async () => void fireEvent.click(screen.getByRole("tab", { name: "Takes" })));
  wired();
  return h;
}

const sent = (h: Awaited<ReturnType<typeof b17Harness>>) => h.world.callsTo("POST", "/takes");
const press = (el: Element) => act(async () => void fireEvent.click(el));

beforeEach(() => {
  vi.clearAllMocks();
  pages.length = 0;
});
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  delete (await import("@/src/shell/__tests__/setup")).searchParams.placeId;
});

describe("Write a Take from a place page", () => {
  it("signed in: opens the composer for this place, sends it once without a plan, and leads back to the place", async () => {
    const h = await openPlace(true);
    await press(screen.getByRole("button", { name: "Write a Take" }));
    expect(pages).toHaveLength(1);
    expect(paramsOf(pages[0]!)).toEqual({ view: "write", kind: "place", id: PLACE, name: NAME });
    expect(await screen.findByText(`How was ${NAME}?`)).toBeTruthy();
    wired();
    await press(screen.getByTestId("star-4"));
    // A double tap: two presses before the first has answered.
    const post = screen.getByTestId("post-take");
    await act(async () => {
      fireEvent.click(post);
      fireEvent.click(post);
    });
    await screen.findByTestId("take-posted");
    expect(sent(h)).toHaveLength(1);
    expect(sent(h)[0]!.body).toEqual({ placeId: PLACE, overall: 4 });
    wired();
    await press(screen.getByRole("button", { name: "See your Take" }));
    // The Take takes the composer's place, so one step back is the place.
    expect(pages).toHaveLength(1);
    expect(paramsOf(pages[0]!).view).toBe("take");
    await screen.findByTestId("take-view");
    await act(async () => router.back());
    await waitFor(() => expect(screen.queryByTestId("pushed")).toBeNull());
    expect(screen.getByTestId("place")).toBeTruthy();
    expect(sent(h)).toHaveLength(1);
  });

  it("signed in: Close leads back to the place and nothing is sent", async () => {
    const h = await openPlace(true);
    await press(screen.getByRole("button", { name: "Write a Take" }));
    await screen.findByText(`How was ${NAME}?`);
    wired();
    await press(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByTestId("pushed")).toBeNull());
    expect(screen.getByTestId("place")).toBeTruthy();
    expect(sent(h)).toHaveLength(0);
  });

  it("signed out: opens the same composer, which asks for a sign-in first and sends nothing", async () => {
    const h = await openPlace(false);
    await press(screen.getByRole("button", { name: "Write a Take" }));
    expect(paramsOf(pages[0]!)).toEqual({ view: "write", kind: "place", id: PLACE, name: NAME });
    expect(await screen.findByText("Sign in to write a Take")).toBeTruthy();
    expect(screen.queryByTestId("post-take")).toBeNull();
    await act(async () => router.back());
    await waitFor(() => expect(screen.queryByTestId("pushed")).toBeNull());
    expect(screen.getByTestId("place")).toBeTruthy();
    expect(sent(h)).toHaveLength(0);
  });
});
