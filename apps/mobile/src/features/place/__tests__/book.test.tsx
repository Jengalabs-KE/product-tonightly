/** The place page's bar and words (F4, F8, F10, F19), for a visitor, a member, and a member with an open plan. */
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { AppTheme } from "@/src/shell/AppTheme";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { hubFake } from "../../explore/__tests__/hubFake";
import { saveStore } from "../../explore/hub/saves";

const params = vi.hoisted(() => ({ value: {} as Record<string, string> }));
vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  const React = await import("react");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => params.value, usePathname: () => "/", Redirect: () => null, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]) };
});
vi.mock("expo-location", () => ({
  getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  requestForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  getLastKnownPositionAsync: vi.fn(async () => null),
  getCurrentPositionAsync: vi.fn(async () => null),
  Accuracy: { Balanced: 3 },
}));
const { PlaceScreen } = await import("../PlaceScreen");
const { EventScreen } = await import("../../event/EventScreen");
vi.setConfig({ testTimeout: 20_000 });

let restore: (() => void) | null = null;
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
  saveStore.reset();
});

type Who = "visitor" | "member" | "member with an open plan";
async function open(kind: "place" | "event", who: Who, over: Record<string, unknown> = {}, o: { fail?: boolean; noRatings?: boolean; ratings?: () => Promise<Response | null> } = {}) {
  const api = hubFake({});
  const row = kind === "place" ? api.places[1]! : api.events[0]!;
  const fetch = (async (url: string, init?: RequestInit) => {
    const u = new URL(String(url).replace(/^\/api/, ""), "http://api.test");
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
    if (u.pathname.endsWith("/plans") && who === "member" && (init?.method ?? "GET") === "GET") return json({ plans: [] });
    if (o.fail && u.pathname.endsWith(`/${kind}s/${row.id}`)) return json({ error: { code: "internal", message: "no" } }, 500);
    if (o.ratings && u.pathname.endsWith("/ratings")) {
      const own = await o.ratings();
      if (own) return own;
    }
    const r = await api.fetch(u.href, init);
    if (!r.ok) return r;
    if (u.pathname.endsWith(`/${kind}s/${row.id}`)) {
      const b = (await r.json()) as Record<string, object>;
      return json({ [kind]: { ...b[kind], ...over } });
    }
    return r;
  }) as typeof globalThis.fetch;
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  if (who !== "visitor") {
    await session.startPhone(api.phone);
    await session.verifyPhone(api.phone, "123456");
  }
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics: createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true }), prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const real = globalThis.fetch;
  globalThis.fetch = fetch;
  restore = () => void (globalThis.fetch = real);
  params.value = kind === "place" ? { placeId: row.id } : { eventId: row.id };
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <AppTheme theme="light" fonts="system"><ShellProvider deps={deps}>{kind === "place" ? <PlaceScreen /> : <EventScreen />}</ShellProvider></AppTheme>
    </SafeAreaProvider>,
  );
  if (!o.fail) await screen.findByTestId(kind);
  if (!o.fail) await screen.findByTestId(who === "member with an open plan" ? "pitch" : "plan-this");
}

const COBALT = "rgb(36, 87, 245)";
/** The buttons drawn filled in Cobalt: a page has one. */
const filled = () => screen.getAllByRole("button").filter((b) => [b, b.firstElementChild].some((e) => e && getComputedStyle(e).backgroundColor === COBALT)).map((b) => b.getAttribute("data-testid"));

const WAYS = [
  { method: "whatsapp", book: true, line: null },
  { method: "call", book: true, line: null },
  { method: "partner", book: true, line: null },
  { method: "walk_in", book: false, line: "Walk-ins only: just turn up." },
  { method: "tickets", book: false, line: "Entry by ticket" },
  { method: null, book: false, line: "We don't know yet how this place takes bookings." },
];
const PEOPLE: Who[] = ["visitor", "member", "member with an open plan"];

describe("the place page's bar, for each way of booking and each person (F4)", () => {
  for (const who of PEOPLE) {
    it.each(WAYS)(`${who}: $method`, async ({ method, book, line }) => {
      await open("place", who, { status: "open", bookingMethod: method, bookingNote: null });
      expect(screen.queryByTestId("book") !== null).toBe(book);
      expect(screen.queryByTestId("booking-way")?.textContent ?? null).toBe(line);
      expect(filled()).toEqual([who === "member with an open plan" ? "pitch" : "plan-this"]);
    });
  }
});

describe("the place page's words", () => {
  it("leaves out what is not known, and says the check and the source once, at the end of the Overview (F8)", async () => {
    await open("place", "visitor", { status: "open", isClaimed: false, lastVerified: null, lastSeen: null, credits: [], hours: null });
    const text = document.body.textContent!;
    for (const w of ["Not claimed", "Source not recorded", "—", "Opening hours not checked"]) expect(text).not.toContain(w);
    expect(screen.getByTestId("place-proof").textContent).toBe("");
    expect(screen.getByTestId("claim-page").textContent).toBe("Run this place? Claim it");
    cleanup();
    restore?.();
    await open("place", "visitor", { status: "open", lastVerified: "2026-11-02T09:00:00.000Z", credits: [{ source: "web", licence: "", attribution: "the venue's website" }] });
    expect(screen.getByTestId("place-proof").textContent).toBe("Checked 2 Nov 2026· Source: the venue's website");
    expect(screen.getAllByText(/^Checked /)).toHaveLength(1);
    expect(screen.getByTestId("overview-tab").contains(screen.getByTestId("place-proof"))).toBe(true);
  });
});

describe("a page that could not be read says what happened and what is safe (F19)", () => {
  it.each([["place", "member"], ["event", "member"], ["place", "visitor"], ["event", "visitor"]] as const)("%s, %s", async (kind, who) => {
    await open(kind, who, {}, { fail: true });
    const box = await screen.findByTestId("load-failed");
    // A visitor has no votes or plans to be safe.
    expect(box.textContent).toBe(`We couldn't load this ${kind}That didn't work on our side. Try again in a moment.${who === "member" ? "Your votes and plans are safe." : ""}Try again`);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });
});

describe("the event page (F13)", () => {
  const SOON = { startsAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), endsAt: new Date(Date.now() + 5.1 * 86_400_000).toISOString() };
  const TICKET = "https://tickets.example/7";
  for (const who of PEOPLE) {
    it.each([TICKET, null])(`${who}: one filled button, tickets %s`, async (ticketUrl) => {
      await open("event", who, { ...SOON, ticketUrl, status: "scheduled", label: "verified" });
      expect(filled()).toEqual([who === "member with an open plan" ? "pitch" : "plan-this"]);
      // With large letters the price goes under the word, never into it.
      expect(getComputedStyle(screen.getByTestId("ticket-row")).flexWrap).toBe("wrap");
      expect(screen.queryByTestId("get-tickets") !== null).toBe(!!ticketUrl);
    });
  }
  it("says Unconfirmed once, then what to do, and keeps the age limit", async () => {
    await open("event", "visitor", { ...SOON, label: "unconfirmed", ageLimit: 18, status: "scheduled" });
    await waitFor(() => expect(screen.getAllByText(/nconfirmed/)).toHaveLength(1));
    expect(screen.getByText("Check the organiser's page before you go.")).toBeTruthy();
    expect(document.body.textContent).toContain("18+");
  });
});

describe("asking a place that has no Book", () => {
  const ALL = { phone: "+254000000111", whatsapp: "+254000000112", website: "https://venue.example", instagram: "@madeup" };
  const LINKS = { "reach-call": "tel:+254000000111", "reach-whatsapp": "https://wa.me/254000000112", "reach-site": "https://venue.example", "reach-instagram": "https://www.instagram.com/madeup/" };
  it.each([null, "walk_in", "tickets"])("%s: every way we have stands under the sentence", async (bookingMethod) => {
    await open("place", "visitor", { status: "open", bookingNote: null, bookingMethod, ...ALL });
    const line = await screen.findByTestId("booking-way");
    const opened = vi.spyOn((await import("react-native")).Linking, "openURL").mockResolvedValue(true as never);
    for (const [t, url] of Object.entries(LINKS)) {
      const b = screen.getByTestId(t);
      expect(line.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      fireEvent.click(b);
      await waitFor(() => expect(opened).toHaveBeenLastCalledWith(url));
    }
    expect(screen.queryByTestId("book")).toBeNull();
    opened.mockRestore();
  });
  it("only what we have is offered, and nothing for a place that is held back", async () => {
    await open("place", "visitor", { status: "open", bookingNote: null, bookingMethod: null, ...ALL, phone: null, website: null, instagram: null });
    expect(screen.getAllByTestId(/^reach-/).map((b) => b.getAttribute("data-testid"))).toEqual(["reach-whatsapp"]);
    cleanup();
    restore?.();
    await open("place", "visitor", { bookingMethod: null, ...ALL, status: "open", bookingNote: "No bookings in the test." });
    expect(screen.queryByTestId("reach")).toBeNull();
  });
});

describe("ratings that are late or fail", () => {
  const no = () => new Response(JSON.stringify({ error: { code: "internal", message: "no" } }), { status: 500, headers: { "content-type": "application/json" } });
  it("late: their room is held from the first drawing until the answer is in, and after it", async () => {
    let answer!: (r: Response | null) => void;
    await open("place", "visitor", {}, { ratings: () => new Promise((r) => { answer = r; }) });
    const room = parseFloat(getComputedStyle(screen.getByTestId("ratings-reading")).minHeight);
    expect(room).toBeGreaterThanOrEqual(112);
    answer(no());
    const failed = await screen.findByTestId("ratings-failed");
    expect(parseFloat(getComputedStyle(failed).minHeight)).toBe(room);
  });
  it("failed: one line and Try again, which brings them", async () => {
    let down = true;
    await open("place", "visitor", {}, { ratings: async () => (down ? no() : null) });
    expect((await screen.findByTestId("ratings-failed")).textContent).toBe("We couldn't load the ratings.Try again");
    down = false;
    fireEvent.click(screen.getByTestId("ratings-again"));
    await waitFor(() => expect(screen.queryByTestId("ratings-failed")).toBeNull());
    expect(await screen.findByTestId("place")).toBeTruthy();
  });
});
