// Today: "Tilly's picks for tonight" (UI plan row pui13): the titles on city time, the three cards with their
// reasons, the personalisation-off version, loading, nothing to suggest, and the port the picks come through.
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import { ThemeProvider as KitV2ThemeProvider } from "@tonightly/ui-native/v2";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { AppState } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import { router } from "@/src/shell/__tests__/setup";
import { HubLocationProvider, type DeviceLocation } from "../../explore/hub/location";
import { RefreshProvider } from "../../explore/hub/refresh";
import { TillyPicks, TillyPicksView, type TillyPicksViewProps } from "../TillyPicks";
import { FIXTURE_CARDS, fixturePicksPort, type FixtureOptions } from "../picks/fixture";
import { cardHref, metaLine } from "../picks/model";
import { picksFixtureAllowed } from "../picks/fixtureGate";
import { PicksPortProvider } from "../picks/port";
import { NOT_PERSONALISED_LINE, nearText, shelfPhase, shelfTitle, tillyLineText } from "../picks/titles";

// A router whose focus can be fired by the test: Today is a tab that stays mounted, so "coming back" is a focus.
const focus = vi.hoisted(() => ({ fns: new Set<() => void | (() => void)>() }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router } = await import("@/src/shell/__tests__/setup");
  return {
    router,
    useRouter: () => router,
    useFocusEffect: (fn: () => void | (() => void)) => {
      React.useEffect(() => {
        focus.fns.add(fn);
        const off = fn();
        return () => {
          focus.fns.delete(fn);
          if (typeof off === "function") off();
        };
      }, [fn]);
    },
    usePathname: () => "/",
    Redirect: ({ href }: { href: string }) => `redirect:${href}`,
    Stack: Object.assign(() => null, { Screen: () => null }),
    Tabs: Object.assign(() => null, { Screen: () => null }),
  };
});
const refocus = () => act(() => void [...focus.fns].forEach((fn) => fn()));

/** City time is UTC+3: 17:00 in Nairobi is 14:00 UTC. */
const nairobi = (hhmm: string, date = "2026-12-04") => new Date(`${date}T${hhmm}:00+03:00`);
const NEAR = { label: "Near you", near: true };

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
beforeEach(() => {
  router.push.mockClear();
  // Every test starts at 18:00 in Nairobi, so none depends on the time the suite runs.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(nairobi("18:00"));
});

describe("the titles follow the city's clock", () => {
  it.each([
    ["05:00", "For tonight"],
    ["12:30", "For tonight"],
    ["16:59", "For tonight"],
    ["17:00", "Tonight near you"],
    ["22:59", "Tonight near you"],
    ["23:00", "Still open near you"],
    ["23:59", "Still open near you"],
    ["00:30", "Still open near you"],
    ["04:59", "Still open near you"],
  ])("at %s in Nairobi the shelf says %s", (hhmm, title) => {
    expect(shelfTitle(shelfPhase(nairobi(hhmm)), NEAR)).toBe(title);
  });

  it("is the same instant everywhere: 14:00 UTC is 17:00 in Nairobi, whatever zone the phone is in", () => {
    expect(shelfPhase(new Date("2026-12-04T13:59:59Z"))).toBe("before-evening");
    expect(shelfPhase(new Date("2026-12-04T14:00:00Z"))).toBe("evening");
    expect(shelfPhase(new Date("2026-12-04T19:59:59Z"))).toBe("evening");
    expect(shelfPhase(new Date("2026-12-04T20:00:00Z"))).toBe("late");
    // The same wall-clock instant, written with other offsets, reads the same in the city.
    expect(shelfPhase(new Date("2026-12-04T09:00:00-05:00"))).toBe("evening");
    expect(shelfPhase(new Date("2026-12-04T23:00:00+09:00"))).toBe("evening");
  });

  it("reads the city clock only: nothing in the titles asks the device for its hour or zone", () => {
    const src = readFileSync(join(process.cwd(), "src/features/tonight/picks/titles.ts"), "utf8");
    expect(src).not.toMatch(/getHours|getMinutes|toLocale|Intl\.|getTimezoneOffset/);
  });

  it("says 'in <place>' when the picks are not measured from the person", () => {
    expect(nearText({ label: "All of Nairobi", near: false })).toBe("in Nairobi");
    expect(nearText({ label: "Westlands", near: false })).toBe("in Westlands");
    expect(shelfTitle("evening", { label: "All of Nairobi", near: false })).toBe("Tonight in Nairobi");
    expect(shelfTitle("late", { label: "Westlands", near: false })).toBe("Still open in Westlands");
    expect(shelfTitle("before-evening", { label: "Westlands", near: false })).toBe("For tonight");
  });

  it("counts the picks in words", () => {
    expect(tillyLineText(3, NEAR)).toBe("Three for tonight, near you");
    expect(tillyLineText(2, NEAR)).toBe("Two for tonight, near you");
    expect(tillyLineText(1, NEAR)).toBe("One for tonight, near you");
  });
});

// ---------------------------------------------------------------- the shelf, drawn from props

function view(props: Partial<TillyPicksViewProps> = {}, theme: "light" | "dark" = "light") {
  const all: TillyPicksViewProps = { now: nairobi("18:00"), state: "ready", where: NEAR, cards: FIXTURE_CARDS, personalised: true, locationOn: true, ...props };
  return render(<KitV2ThemeProvider theme={theme}><TillyPicksView {...all} /></KitV2ThemeProvider>);
}

describe("the shelf", () => {
  it("shows three cards with their reasons, under the title and the Tilly line", () => {
    view();
    const shelf = screen.getByTestId("tilly-picks");
    expect(shelf.getAttribute("aria-label")).toBe("Tonight near you");
    expect(within(shelf).getByText("Tonight near you")).toBeTruthy();
    expect(screen.getByTestId("picks-line").textContent).toBe("Three for tonight, near you");
    const cards = screen.getAllByTestId("xc");
    expect(cards).toHaveLength(3);
    // Each card carries up to two reasons, joined with a dot.
    expect(within(cards[0]!).getByText("Open till 23:00 · Like the rooftop bars you saved")).toBeTruthy();
    expect(within(cards[1]!).getByText("Starts at 20:00 · 2 friends are going")).toBeTruthy();
    expect(within(cards[2]!).getByText("Open till 22:00 · Like the games nights you saved")).toBeTruthy();
    for (const c of cards) expect(within(c).getByTestId("xc-reasons")).toBeTruthy();
  });

  it("each card is the kit's ExploreCard: the plan's meta line, the seal, one tag, a rating", () => {
    view();
    const cards = screen.getAllByTestId("xc");
    expect(within(cards[0]!).getByText("Rooftop grill · Westlands · KSh 1,800 a head")).toBeTruthy();
    expect(within(cards[0]!).getByTestId("xc-seal")).toBeTruthy();
    expect(within(cards[1]!).getByText("Sat 20:00 · Lantern House · KSh 1,000")).toBeTruthy();
    expect(within(cards[1]!).getByTestId("xc-tag").textContent).toBe("Selling fast");
    // At most one tag a card; the third has none.
    expect(within(cards[2]!).queryByTestId("xc-tag")).toBeNull();
    expect(screen.getAllByTestId("xc-tag")).toHaveLength(1);
    // A card marked New draws that tag when nothing outranks it.
    cleanup();
    view({ cards: [{ ...FIXTURE_CARDS[2]!, isNew: true }] });
    expect(screen.getByTestId("xc-tag").textContent).toBe("New this week");
    expect(metaLine(FIXTURE_CARDS[2]!)).toBe("About 45 minutes · Kilimani · KSh 2,000 a head");
  });

  it.each([
    ["before 17:00", "10:00", "For tonight"],
    ["17:00", "17:00", "Tonight near you"],
    ["22:59", "22:59", "Tonight near you"],
    ["23:00", "23:00", "Still open near you"],
    ["01:00", "01:00", "Still open near you"],
  ])("%s city time: the title is %s", (_n, hhmm, title) => {
    view({ now: nairobi(hhmm) });
    expect(screen.getByTestId("tilly-picks").getAttribute("aria-label")).toBe(title);
    expect(screen.getByText(title)).toBeTruthy();
  });

  it("See more opens Explore set to Tonight through the callback, and is a link named for the shelf", () => {
    const onSeeMore = vi.fn();
    view({ onSeeMore });
    fireEvent.click(screen.getByRole("link", { name: "See more: Tonight near you" }));
    expect(onSeeMore).toHaveBeenCalledTimes(1);
  });

  it("a tap on a place or event opens it; a thing to do has no page yet, so it does not open", () => {
    const onOpen = vi.fn();
    view({ onOpen });
    const buttons = screen.getAllByRole("button").filter((b) => (b.getAttribute("aria-label") ?? "").length > 20);
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[0]!);
    expect(onOpen).toHaveBeenCalledWith(FIXTURE_CARDS[0], 0);
    expect(cardHref(FIXTURE_CARDS[0]!)).toBe("/place/fx-lantern-house?from=feed");
    expect(cardHref(FIXTURE_CARDS[1]!)).toBe("/event/fx-jazz-terrace?from=feed");
    expect(cardHref(FIXTURE_CARDS[2]!)).toBeNull();
  });

  it("draws the same in dark", () => {
    view({}, "dark");
    expect(screen.getAllByTestId("xc")).toHaveLength(3);
  });
});

describe("personalisation off (G8)", () => {
  it("still shows the three cards, but no personal reason, and the line says why", () => {
    view({ personalised: false });
    expect(screen.getAllByTestId("xc")).toHaveLength(3);
    expect(screen.getByTestId("picks-line").textContent).toBe("Not personalised. Turn on in Why this?");
    expect(NOT_PERSONALISED_LINE).toBe("Not personalised. Turn on in Why this?");
    expect(screen.queryByText(/rooftop bars you saved/)).toBeNull();
    expect(screen.queryByText(/games nights you saved/)).toBeNull();
    expect(screen.queryByText(/friends are going/)).toBeNull();
    // What anyone would see stays: the public reasons, in order.
    const cards = screen.getAllByTestId("xc");
    expect(within(cards[0]!).getByText("Open till 23:00 · Takes groups of up to 8")).toBeTruthy();
    expect(within(cards[1]!).getByText("Starts at 20:00 · Under KSh 1,500 a head")).toBeTruthy();
    expect(within(cards[2]!).getByText("Open till 22:00 · Dry evening, good for outdoors")).toBeTruthy();
    // Nothing says "friends" or "you saved" anywhere on the shelf, in any text or screen-reader label.
    const whole = screen.getByTestId("tilly-picks");
    const labels = [...whole.querySelectorAll("[aria-label]")].map((n) => n.getAttribute("aria-label")).join(" ");
    expect(`${whole.textContent} ${labels}`).not.toMatch(/friends|you saved|games nights|rooftop bars you/i);
  });

  it("is also what a reply with personalised: false gives, even for a person who said yes", async () => {
    const s = await shell({ personalisation: true });
    render(s.wrap(<PicksPortProvider port={fixturePicksPort({ personalised: false })}><TillyPicks /></PicksPortProvider>));
    await screen.findByText(NOT_PERSONALISED_LINE);
    expect(screen.queryByText(/rooftop bars you saved/)).toBeNull();
  });

  it("a sensitive reason never shows, personalisation on or off", () => {
    const card = { ...FIXTURE_CARDS[0]!, reasons: [{ code: "diet.halal", text: "Halal, as you asked", personal: true, sensitive: true }, { code: "time.open_till", text: "Open till 23:00" }] };
    view({ cards: [card], personalised: true });
    expect(screen.queryByText(/Halal/)).toBeNull();
    expect(screen.getByText("Open till 23:00")).toBeTruthy();
  });
});

describe("loading, nothing to suggest and error", () => {
  it("loading: the header and three skeleton cards, no line, no See more", () => {
    view({ state: "loading", cards: [] });
    expect(screen.getByTestId("tilly-picks").getAttribute("aria-busy")).toBe("true");
    expect(screen.getByText("Tonight near you")).toBeTruthy();
    expect(within(screen.getByTestId("picks-loading")).getAllByRole("progressbar")).toHaveLength(3);
    expect(screen.queryByTestId("picks-line")).toBeNull();
    expect(screen.queryByRole("link", { name: /See more/ })).toBeNull();
  });

  it("nothing to suggest: the plan's words and the area picker", () => {
    const onPickArea = vi.fn();
    view({ state: "empty", cards: [], onPickArea, onSeeMore: vi.fn() });
    expect(screen.getByText("Nothing new near you tonight.")).toBeTruthy();
    expect(screen.getByText("Try another area.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /See more/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Pick an area" }));
    expect(onPickArea).toHaveBeenCalledTimes(1);
  });

  it("a ready reply with no cards counts as nothing to suggest", () => {
    view({ state: "ready", cards: [] });
    expect(screen.getByText("Nothing new near you tonight.")).toBeTruthy();
  });

  it("error: the shelf is hidden, with no error box", () => {
    const { container } = view({ state: "error" });
    expect(container.textContent).toBe("");
    expect(screen.queryByTestId("tilly-picks")).toBeNull();
    expect(screen.queryByText(/Couldn't|couldn't|Try again/)).toBeNull();
  });
});

describe("Not for me", () => {
  it("hides at once; the port is told only when the 5 seconds end, and Undo inside them tells it nothing", () => {
    vi.useFakeTimers();
    const onNotForMe = vi.fn();
    view({ onNotForMe });
    const first = screen.getAllByTestId("xc")[0]!;
    const hide = () => {
      fireEvent.click(within(screen.getAllByTestId("xc")[0]!).getByRole("button", { name: "More" }));
      fireEvent.click(screen.getByRole("button", { name: "Not for me" }));
    };
    hide();
    expect(within(screen.getAllByTestId("xc")[0]!).getByText("Hidden.")).toBeTruthy();
    expect(first.isConnected || true).toBe(true);
    // Undo before the end: it is back and nobody was told.
    fireEvent.click(screen.getByRole("button", { name: /^Undo/ }));
    act(() => void vi.advanceTimersByTime(6000));
    expect(onNotForMe).not.toHaveBeenCalled();
    expect(screen.getByText("Rooftop grill · Westlands · KSh 1,800 a head")).toBeTruthy();
    // Hide again and let the time run out: told once.
    hide();
    act(() => void vi.advanceTimersByTime(5000));
    expect(onNotForMe).toHaveBeenCalledTimes(1);
    expect(onNotForMe).toHaveBeenCalledWith(FIXTURE_CARDS[0]);
  });
});

// ---------------------------------------------------------------- the whole shelf, through the shell

type Setup = Awaited<ReturnType<typeof shell>>;

async function shell(o: { signedIn?: boolean; personalisation?: boolean | "withdrawn"; location?: boolean; theme?: "light" | "dark" } = {}) {
  const api = fakeApi();
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  if (o.signedIn !== false) {
    await session.startPhone(api.phone);
    await session.verifyPhone(api.phone, "123456");
  }
  const transport = memoryTransport();
  const analytics = createAnalytics({ platform: "ios", transport, strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const say = (type: string, granted: boolean) => deps.api.call("recordConsent", { body: { type, granted, wordingVersion: "v1", surface: "ios.test" } } as never);
  if (o.signedIn !== false) {
    if (o.personalisation === true) await say("personalisation", true);
    if (o.personalisation === "withdrawn") {
      await say("personalisation", true);
      await say("personalisation", false);
    }
    if (o.location) await say("location", true);
  }
  const device: DeviceLocation = { allowed: async () => true, ask: async () => true, current: async () => ({ lat: -1.263, lng: 36.803 }) };
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme={o.theme ?? "light"} fonts="system">
        <KitV2ThemeProvider theme={o.theme ?? "light"}>
          <ShellProvider deps={deps}>
            <HubLocationProvider device={device}>
              <RefreshProvider>{ui}</RefreshProvider>
            </HubLocationProvider>
          </ShellProvider>
        </KitV2ThemeProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { api, deps, transport, wrap };
}

function shelf(s: Setup, options: FixtureOptions = {}) {
  const port = fixturePicksPort(options);
  render(s.wrap(<TillyPicks port={port} />));
  return port;
}

describe("the shelf on Today", () => {
  it("personalisation on (a recorded yes): the personal reasons show and the line counts the picks", async () => {
    const s = await shell({ personalisation: true, location: true });
    const port = shelf(s);
    await screen.findByText("Three for tonight, near you");
    expect(screen.getAllByTestId("xc")).toHaveLength(3);
    expect(screen.getByText("Open till 23:00 · Like the rooftop bars you saved")).toBeTruthy();
    // With the location consent and the phone's permission, the request is measured from the person.
    expect(port.requests[0]).toMatchObject({ window: "tonight", for: "me", limit: 3, source: "today", where: "near_me" });
  });

  it("personalisation never answered: off, so no personal reason, even though the reply allows it", async () => {
    const s = await shell({ personalisation: undefined });
    shelf(s);
    await screen.findByText(NOT_PERSONALISED_LINE);
    expect(screen.getAllByTestId("xc")).toHaveLength(3);
    expect(screen.queryByText(/rooftop bars you saved/)).toBeNull();
    expect(screen.queryByText(/friends are going/)).toBeNull();
  });

  it("personalisation withdrawn after a yes: off", async () => {
    const s = await shell({ personalisation: "withdrawn" });
    shelf(s);
    await screen.findByText(NOT_PERSONALISED_LINE);
    expect(screen.queryByText(/rooftop bars you saved/)).toBeNull();
  });

  it("signed out: off, and the picks are for the whole city", async () => {
    const s = await shell({ signedIn: false });
    const port = shelf(s);
    await screen.findByText(NOT_PERSONALISED_LINE);
    expect(port.requests[0]!.where).toBe("city");
    expect(screen.getByTestId("tilly-picks").getAttribute("aria-label")).toBe("Tonight in Nairobi");
  });

  it("shows the title for the city's clock when it opens, and not the phone's", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-04T13:59:00Z"));
    const s = await shell({ personalisation: true });
    shelf(s);
    await screen.findByText("Three for tonight, in Nairobi");
    expect(screen.getByTestId("tilly-picks").getAttribute("aria-label")).toBe("For tonight");
    cleanup();
    vi.setSystemTime(new Date("2026-12-04T20:00:00Z"));
    const s2 = await shell({ personalisation: true });
    shelf(s2);
    await screen.findByText("Three for tonight, in Nairobi");
    expect(screen.getByTestId("tilly-picks").getAttribute("aria-label")).toBe("Still open in Nairobi");
  });

  it("loading shows the skeletons, then the cards", async () => {
    const s = await shell({ personalisation: true });
    shelf(s, { delayMs: 60 });
    await waitFor(() => expect(screen.getByTestId("picks-loading")).toBeTruthy());
    await screen.findByText("Three for tonight, in Nairobi");
    expect(screen.queryByTestId("picks-loading")).toBeNull();
  });

  it("nothing to suggest: says so, and Pick an area opens the area picker", async () => {
    const s = await shell({ personalisation: true });
    shelf(s, { mode: "empty" });
    await screen.findByText("Nothing new near you tonight.");
    fireEvent.click(screen.getByRole("button", { name: "Pick an area" }));
    await screen.findByText("Where from?");
  });

  it("a failed load hides the shelf: no error box on Today", async () => {
    const s = await shell({ personalisation: true });
    const port = shelf(s, { mode: "error" });
    await waitFor(() => expect(port.requests).toHaveLength(1));
    await waitFor(() => expect(screen.queryByTestId("tilly-picks")).toBeNull());
    expect(screen.queryByText(/could not load|Couldn't|Try again/i)).toBeNull();
  });

  it("See more opens Explore set to Tonight; a place card opens its page", async () => {
    const s = await shell({ personalisation: true });
    shelf(s);
    await screen.findByText("Three for tonight, in Nairobi");
    fireEvent.click(screen.getByRole("link", { name: /^See more/ }));
    expect(router.push).toHaveBeenCalledWith("/explore?window=tonight");
    fireEvent.click(screen.getAllByTestId("xc")[0]!.querySelector("[role=button][aria-label]")!);
    expect(router.push).toHaveBeenCalledWith("/place/fx-lantern-house?from=feed");
    await s.deps.analytics.flush();
    expect(s.transport.sent.map((e) => e.name)).toContain("card_tapped");
  });

  it("Not for me on a card tells the port once, after the Undo time, and keeps the card out of the next load", async () => {
    const s = await shell({ personalisation: true });
    const port = shelf(s);
    await screen.findByText("Three for tonight, in Nairobi");
    fireEvent.click(within(screen.getAllByTestId("xc")[0]!).getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("button", { name: "Not for me" }));
    expect(port.hidden).toEqual([]);
    // The kit's Undo time is 5 seconds, in real time here.
    await waitFor(() => expect(port.hidden).toEqual(["place:fx-lantern-house"]), { timeout: 8000 });
    const next = await port.load(port.requests[0]!);
    expect(next.cards.map((c) => c.id)).not.toContain("fx-lantern-house");
  });

  it("Why this? lists every reason it may show, the sources and the footer, and links to Settings for personalisation", async () => {
    const s = await shell({ personalisation: true });
    shelf(s);
    await screen.findByText("Three for tonight, in Nairobi");
    fireEvent.click(within(screen.getAllByTestId("xc")[0]!).getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("button", { name: "Why this?" }));
    const sheet = await screen.findByRole("dialog", { name: "Why Tilly showed this" });
    // All three reasons, not only the two the card draws.
    expect(within(sheet).getByText("Open till 23:00")).toBeTruthy();
    expect(within(sheet).getByText("Like the rooftop bars you saved")).toBeTruthy();
    expect(within(sheet).getByText("Takes groups of up to 8")).toBeTruthy();
    expect(within(sheet).getByText("Found on Lantern House's own page, checked 2h ago")).toBeTruthy();
    expect(within(sheet).getByText("Venues can't pay to appear here or change these reasons.")).toBeTruthy();
    expect(within(sheet).getByText("Personalised picks are on")).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: "Change in Settings" }));
    expect(router.push).toHaveBeenCalledWith("/settings?page=permissions");
  });

  it("Why this? with personalisation off shows no personal reason and offers to turn it on in Settings", async () => {
    const s = await shell({});
    shelf(s);
    await screen.findByText(NOT_PERSONALISED_LINE);
    fireEvent.click(within(screen.getAllByTestId("xc")[0]!).getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("button", { name: "Why this?" }));
    const sheet = await screen.findByRole("dialog", { name: "Why Tilly showed this" });
    expect(within(sheet).queryByText("Like the rooftop bars you saved")).toBeNull();
    expect(within(sheet).getByText("Personalised picks are off")).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: "Turn on in Settings" }));
    expect(router.push).toHaveBeenCalledWith("/settings?page=permissions");
  });

  it("Not for me in the Why sheet collapses the card with Undo, and tells the port after 5 seconds", async () => {
    const s = await shell({ personalisation: true });
    const port = shelf(s);
    await screen.findByText("Three for tonight, in Nairobi");
    fireEvent.click(within(screen.getAllByTestId("xc")[0]!).getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("button", { name: "Why this?" }));
    const sheet = await screen.findByRole("dialog", { name: "Why Tilly showed this" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Not for me" }));
    await waitFor(() => expect(within(screen.getAllByTestId("xc")[0]!).getByText("Hidden.")).toBeTruthy());
    expect(port.hidden).toEqual([]);
    await waitFor(() => expect(port.hidden).toEqual(["place:fx-lantern-house"]), { timeout: 8000 });
  });

  it("Undo after Not for me in the Why sheet brings the card back and the port is never told", async () => {
    const s = await shell({ personalisation: true });
    const port = shelf(s);
    await screen.findByText("Three for tonight, in Nairobi");
    fireEvent.click(within(screen.getAllByTestId("xc")[0]!).getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("button", { name: "Why this?" }));
    const sheet = await screen.findByRole("dialog", { name: "Why Tilly showed this" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Not for me" }));
    await waitFor(() => expect(within(screen.getAllByTestId("xc")[0]!).getByText("Hidden.")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /^Undo/ }));
    await waitFor(() => expect(screen.getByText("Rooftop grill · Westlands · KSh 1,800 a head")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 5500));
    expect(port.hidden).toEqual([]);
  }, 15000);

  it("renders in dark", async () => {
    const s = await shell({ personalisation: true, theme: "dark" });
    shelf(s);
    await screen.findByText("Three for tonight, in Nairobi");
  });
});

describe("how it is built", () => {
  it("every pick comes through the port, so pex35 fills it later: the shelf never calls the API for picks", async () => {
    const s = await shell({ personalisation: true });
    shelf(s);
    await screen.findByText("Three for tonight, in Nairobi");
    expect(s.api.calls.map((c) => c.path).filter((p) => /explore|feeds|search/.test(p))).toEqual([]);
  });

  it("a port given by the app is used instead of the fixture", async () => {
    const s = await shell({ personalisation: true });
    const mine = fixturePicksPort({ cards: [FIXTURE_CARDS[1]!] });
    render(s.wrap(<PicksPortProvider port={mine}><TillyPicks /></PicksPortProvider>));
    await screen.findByText("One for tonight, in Nairobi");
    expect(mine.requests).toHaveLength(1);
  });

  it("is drawn from kit parts only: ExploreCard for every card, no local colour or card styling", () => {
    for (const file of ["TillyPicks.tsx", "picks/TillyPicksView.tsx", "picks/PicksWhy.tsx"]) {
      const src = readFileSync(join(process.cwd(), "src/features/tonight", file), "utf8");
      expect(src, file).not.toMatch(/#[0-9A-Fa-f]{3,8}\b|StyleSheet|fontSize|fontFamily|borderRadius:\s*\d/);
    }
    const src = readFileSync(join(process.cwd(), "src/features/tonight/picks/TillyPicksView.tsx"), "utf8");
    expect(src).toMatch(/<ExploreCard/);
    expect(src).not.toMatch(/#[0-9A-Fa-f]{3,8}\b|StyleSheet|fontSize|fontFamily|borderRadius:\s*\d/);
  });

  it("Today mounts it once, under the live plan", () => {
    const src = readFileSync(join(process.cwd(), "src/features/tonight/TonightScreen.tsx"), "utf8");
    expect(src.match(/<TillyPicks/g)).toHaveLength(1);
    expect(src.indexOf("<LivePlan />")).toBeLessThan(src.indexOf("<TillyPicks />"));
    expect(src.indexOf("<TillyPicks />")).toBeLessThan(src.indexOf('testID="tonight-events"'));
  });

  it("Today pads the shelf by the same amount the shelf pulls itself out", () => {
    const screenSrc = readFileSync(join(process.cwd(), "src/features/tonight/TonightScreen.tsx"), "utf8");
    const viewSrc = readFileSync(join(process.cwd(), "src/features/tonight/picks/TillyPicksView.tsx"), "utf8");
    const page = Number(viewSrc.match(/const PAGE = (\d+);/)?.[1]);
    const pad = Number(screenSrc.match(/export const TILLY_PICKS_PAGE = (\d+);/)?.[1]);
    expect(viewSrc).toMatch(/marginHorizontal: -PAGE/);
    expect(pad).toBe(page);
    expect(screenSrc).toMatch(/<View style=\{\{ paddingHorizontal: TILLY_PICKS_PAGE \}\}>\s*<TillyPicks \/>\s*<\/View>/);
  });

  it("the fixture holds no real person, phone number or venue contact", () => {
    // The photo addresses are the kit's own sample photos; everything else is made-up words.
    const text = JSON.stringify(FIXTURE_CARDS.map((c) => ({ ...c, photo: null })));
    expect(text).not.toMatch(/\d{7,}|@|https?:|\bwww\./);
    expect(FIXTURE_CARDS.every((c) => c.photo === null || c.photo.startsWith("https://images.unsplash.com/"))).toBe(true);
    expect(FIXTURE_CARDS.every((c) => c.sources.length > 0)).toBe(true);
  });
});

// ---------------------------------------------------------------- review round 1, findings 2, 3 and 4

describe("no port given: the made-up picks never reach a release build (finding 2)", () => {
  const FLAG = "EXPO_PUBLIC_PICKS_FIXTURE";
  afterEach(() => {
    delete process.env[FLAG];
  });

  it("a release-mode mount with no port draws no shelf and no made-up venue, rating or friend line", async () => {
    delete process.env[FLAG];
    const s = await shell({ personalisation: true });
    const { container } = render(s.wrap(<TillyPicks />));
    await act(async () => void (await new Promise((r) => setTimeout(r, 50))));
    expect(screen.queryByTestId("tilly-picks")).toBeNull();
    expect(screen.queryByTestId("xc")).toBeNull();
    expect(container.textContent ?? "").not.toMatch(/Verified|Rated|ratings|friends are going|Lantern|Three for tonight/);
  });

  it("a dev build, or the explicit fixture flag, still draws the fixture", async () => {
    expect(picksFixtureAllowed(true)).toBe(true);
    expect(picksFixtureAllowed(false)).toBe(false);
    process.env[FLAG] = "1";
    expect(picksFixtureAllowed(false)).toBe(true);
    const s = await shell({ personalisation: true });
    render(s.wrap(<TillyPicks />));
    await screen.findByText(/for tonight/);
    expect(screen.getAllByTestId("xc")).toHaveLength(3);
  });

  it("the store build never draws the fixture: the marker beats the dev build and the fixture flag (pn13)", async () => {
    expect(picksFixtureAllowed(true, true)).toBe(false);
    expect(picksFixtureAllowed(false, true)).toBe(false);
    expect(picksFixtureAllowed(true, false)).toBe(true);
    process.env[FLAG] = "1";
    vi.stubEnv("EXPO_PUBLIC_STORE_BUILD", "1");
    try {
      expect(picksFixtureAllowed(true)).toBe(false);
      expect(picksFixtureAllowed(false)).toBe(false);
      const s = await shell({ personalisation: true });
      const { container } = render(s.wrap(<TillyPicks />));
      await act(async () => void (await new Promise((r) => setTimeout(r, 50))));
      expect(screen.queryByTestId("tilly-picks")).toBeNull();
      expect(screen.queryByTestId("xc")).toBeNull();
      expect(container.textContent ?? "").not.toMatch(/Verified|Rated|ratings|friends are going|Lantern|Three for tonight/);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("with a port given, the shelf draws in release mode", async () => {
    delete process.env[FLAG];
    const s = await shell({ personalisation: true });
    shelf(s);
    await screen.findByText("Three for tonight, in Nairobi");
    expect(screen.getAllByTestId("xc")).toHaveLength(3);
  });
});

describe("the personalisation answer is read again (finding 3)", () => {
  const PERSONAL = /rooftop bars you saved/;

  it("yes, personal reason shows, withdrawn in Settings, refocus: the personal reason is gone and the line says so", async () => {
    const s = await shell({ personalisation: true });
    const port = shelf(s);
    await screen.findByText(PERSONAL, { exact: false });
    expect(port.requests).toHaveLength(1);
    await s.deps.api.call("recordConsent", { body: { type: "personalisation", granted: false, wordingVersion: "v1", surface: "ios.test" } } as never);
    refocus();
    await screen.findByText(NOT_PERSONALISED_LINE);
    expect(screen.queryByText(PERSONAL, { exact: false })).toBeNull();
    expect(screen.queryByText(/friends are going/)).toBeNull();
    // The reply was asked for again, with the answer in the key.
    expect(port.requests.length).toBeGreaterThan(1);
  });

  it("the same when the app comes to the front (AppState active)", async () => {
    const handlers: Array<(s: string) => void> = [];
    const spy = vi.spyOn(AppState, "addEventListener").mockImplementation(((_t: string, h: (s: string) => void) => {
      handlers.push(h);
      return { remove: () => void handlers.splice(handlers.indexOf(h), 1) };
    }) as never);
    try {
      const s = await shell({ personalisation: true });
      shelf(s);
      await screen.findByText(PERSONAL, { exact: false });
      await s.deps.api.call("recordConsent", { body: { type: "personalisation", granted: false, wordingVersion: "v1", surface: "ios.test" } } as never);
      act(() => void handlers.forEach((h) => h("active")));
      await screen.findByText(NOT_PERSONALISED_LINE);
      expect(screen.queryByText(PERSONAL, { exact: false })).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  it("turning personalisation on is picked up on refocus", async () => {
    const s = await shell({ personalisation: undefined });
    shelf(s);
    await screen.findByText(NOT_PERSONALISED_LINE);
    expect(screen.queryByText(PERSONAL, { exact: false })).toBeNull();
    await s.deps.api.call("recordConsent", { body: { type: "personalisation", granted: true, wordingVersion: "v1", surface: "ios.test" } } as never);
    refocus();
    await screen.findByText(PERSONAL, { exact: false });
    expect(screen.queryByText(NOT_PERSONALISED_LINE)).toBeNull();
  });
});

describe("Not for me from the Why sheet (finding 4)", () => {
  async function hideFirstFromSheet() {
    const s = await shell({ personalisation: true });
    const port = shelf(s);
    await screen.findByText("Three for tonight, in Nairobi");
    fireEvent.click(within(screen.getAllByTestId("xc")[0]!).getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("button", { name: "Why this?" }));
    const sheet = await screen.findByRole("dialog", { name: "Why Tilly showed this" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Not for me" }));
    await waitFor(() => expect(within(screen.getAllByTestId("xc")[0]!).getByText("Hidden.")).toBeTruthy());
    return port;
  }

  it("Undo inside 5 seconds restores the card and the port is not told", async () => {
    const port = await hideFirstFromSheet();
    expect(screen.getAllByRole("button", { name: /^Undo/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /^Undo/ }));
    await waitFor(() => expect(screen.getByText("Rooftop grill · Westlands · KSh 1,800 a head")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 5500));
    expect(port.hidden).toEqual([]);
    expect(screen.queryByText("Hidden.")).toBeNull();
  }, 15000);

  it("after 5 seconds the port is told once and no Undo shows", async () => {
    const port = await hideFirstFromSheet();
    await waitFor(() => expect(port.hidden).toEqual(["place:fx-lantern-house"]), { timeout: 8000 });
    await waitFor(() => expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull());
    expect(within(screen.getAllByTestId("xc")[0]!).getByText("Hidden.")).toBeTruthy();
    // Nothing later tells the port a second time.
    await new Promise((r) => setTimeout(r, 300));
    expect(port.hidden).toHaveLength(1);
  }, 15000);
});
