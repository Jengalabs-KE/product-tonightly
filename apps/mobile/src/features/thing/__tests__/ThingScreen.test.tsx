/**
 * The thing-to-do page, one test per state and per promise of UI plan row pui34:
 * loaded (every fact row names its source), thin row (nothing is guessed), loading, not found, offline (with and
 * without a kept copy), a plain error, Directions, Plan this, Save, the place row, how to book, and the kit rules.
 */
import { ApiCallError } from "@tonightly/contracts";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { router } from "@/src/shell/__tests__/setup";
import { SHELL_EXCEPTIONS, scanFolders, scannedFiles } from "@/src/shell/__tests__/kitScan";
import type { Thing, ThingResponse, ThingSource } from "../types";
import { FOREST_WALK, GATE_HIKE, NOW, NO_PRICE_SOURCE } from "./fixtures";

const nav = vi.hoisted(() => ({ params: {} as Record<string, string> }));
const shell = vi.hoisted(() => ({
  session: { status: "signedIn", user: { id: "user-1", kind: "member" } } as { status: string; user?: { id: string; kind: string } },
  track: vi.fn(),
  out: vi.fn(),
}));

vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  const React = await import("react");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => nav.params, usePathname: () => "/", Redirect: () => null, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]) };
});
vi.mock("@/src/shell/Shell", async (orig) => ({
  ...(await orig<typeof import("@/src/shell/Shell")>()),
  useShell: () => ({}),
  useSession: () => shell.session,
  useAnalytics: () => ({ track: shell.track }),
}));
// The map and link helpers are the place page's own and have their own tests: here they only record what was asked.
vi.mock("../../place/sheets", () => ({
  directionsUrl: (lat: number, lng: number, name: string) => `maps:?daddr=${lat},${lng}&q=${encodeURIComponent(name)}`,
  openOut: async (url: string, kind: string, track: (k: string) => void) => {
    track(kind);
    return shell.out(url, kind);
  },
}));

const { ThingScreen, ThingPage, forgetThings, THING_WORDS } = await import("../ThingScreen");
const { default: RouteFile } = await import("../../../../app/thing/[activityId]");

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (ui: ReactNode, theme: "light" | "dark" = "light") => (
  <SafeAreaProvider initialMetrics={metrics}>
    <AppTheme theme={theme} fonts="system">{ui}</AppTheme>
  </SafeAreaProvider>
);

type Fake = ThingSource & { get: ReturnType<typeof vi.fn>; toggleSave: ReturnType<typeof vi.fn> };
function fake(o: { thing?: Thing; get?: () => Promise<ThingResponse>; saved?: string[]; save?: () => Promise<boolean> } = {}): Fake {
  return {
    get: vi.fn(o.get ?? (async () => ({ activity: o.thing ?? FOREST_WALK }))),
    savedIds: vi.fn(async () => new Set(o.saved ?? []) as ReadonlySet<string>),
    toggleSave: vi.fn(o.save ?? (async () => true)),
  };
}
const open = (source: ThingSource, theme: "light" | "dark" = "light") => render(wrap(<ThingScreen source={source} />, theme));
const never = () => new Promise<ThingResponse>(() => undefined);
const text = (id: string) => screen.getByTestId(id).textContent ?? "";
// A price keeps its shilling sign and number together with a non-breaking space; the tests compare with a plain one.
// eslint-disable-next-line no-irregular-whitespace
const plain = (s: string) => s.replace(/ /g, " ");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  nav.params = { activityId: FOREST_WALK.id };
  shell.session = { status: "signedIn", user: { id: "user-1", kind: "member" } };
  shell.track.mockClear();
  shell.out.mockReset().mockResolvedValue(true);
  for (const f of Object.values(router)) f.mockClear();
  forgetThings();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("a thing to do, loaded", () => {
  it("shows the photo, title, meta line and the public reasons; a personal reason stays hidden", async () => {
    open(fake());
    await screen.findByTestId("thing");
    expect(text("thing-title")).toBe("Forest walk");
    expect(plain(text("thing-meta"))).toBe("Outdoors · Gigiri · Under KSh 1,000 a head");
    expect(screen.getByRole("img", { name: "A path through tall trees" })).toBeTruthy();
    const why = text("thing-reasons");
    expect(why).toContain("Good for a Saturday morning");
    expect(why).toContain("Good with kids");
    expect(why).not.toContain("You saved 3 outdoors places");
    expect(why).toContain(THING_WORDS.reasonsFooter);
  });

  it("shows the grouped rows: when it is good, how long, price, kids, the place, how to book", async () => {
    open(fake());
    await screen.findByTestId("thing");
    expect(text("row-when")).toContain("Morning and afternoon");
    expect(text("row-when")).toContain("Best at sunrise");
    expect(text("row-how-long")).toContain("1.5 to 2 hours");
    expect(plain(text("row-price"))).toContain("Under KSh 1,000 a head");
    expect(text("row-kids")).toContain("Yes, good with kids");
    expect(text("row-setting")).toContain("Outdoors. Rain can spoil it");
    expect(text("row-group")).toContain("Groups of 1 to 20");
    expect(text("row-place")).toContain("Example Forest Reserve");
    expect(text("row-booking")).toContain("Book on their website");
  });

  it("every fact row names its source", async () => {
    open(fake());
    await screen.findByTestId("thing");
    for (const id of ["row-when", "row-how-long", "row-price", "row-kids", "row-setting", "row-group", "row-place", "row-booking"]) {
      expect(text(id), id).toMatch(/Source: \S/);
    }
    expect(text("row-price")).toContain("Source: Example Forest fee page");
    expect(text("row-how-long")).toContain("Source: Example Forest fee page, Plansy checks");
    expect(text("row-kids")).toContain("Source: Plansy checks");
  });

  it("a fact the reply gives no source for says 'Source not recorded', never a made-up one", async () => {
    nav.params = { activityId: NO_PRICE_SOURCE.id };
    open(fake({ thing: NO_PRICE_SOURCE }));
    await screen.findByTestId("thing");
    expect(text("row-price")).toContain("Source not recorded");
    expect(text("row-when")).toContain("Source: Example Forest fee page");
  });

  it("lists each source with its link and check time under 'Where this came from'", async () => {
    open(fake());
    await screen.findByTestId("thing");
    const rows = screen.getAllByTestId("source-row");
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain("Example Forest fee page");
    expect(rows[0]!.textContent).toContain("Checked 3 Dec");
    expect(rows[0]!.textContent).toContain("Opens their page");
    expect(rows[1]!.textContent).toContain("Plansy checks");
    expect(rows[1]!.textContent).toContain("Checked 20 Nov");
    expect(rows[1]!.textContent).toContain("No page to open");
    expect(text("thing-sources")).toContain("Where this came from");
    expect(text("thing-sources")).toContain("Last checked: 3 Dec");
    // Only the source with a page is a link.
    expect(within(screen.getByTestId("thing-sources")).getAllByRole("link")).toHaveLength(1);
  });

  it("has Directions, Plan this and Save, with one filled button", async () => {
    open(fake());
    await screen.findByTestId("thing");
    for (const name of ["Directions", "Plan this", "Save"]) expect(screen.getByRole("button", { name })).toBeTruthy();
  });

  it("renders the same words in dark mode", async () => {
    const light = open(fake());
    await screen.findByTestId("thing");
    const lightText = screen.getByTestId("thing").textContent;
    light.unmount();
    open(fake(), "dark");
    await screen.findByTestId("thing");
    expect(screen.getByTestId("thing").textContent).toBe(lightText);
  });

  it("shows a personal reason only when the page is told personalisation is on", () => {
    const base = { thing: FOREST_WALK, now: NOW, saved: false, onBack: vi.fn(), onDirections: vi.fn(), onPlan: vi.fn(), onSave: vi.fn(), onOpenPlace: vi.fn(), onOpenLink: vi.fn() };
    const { unmount } = render(wrap(<ThingPage {...base} personalised />));
    expect(text("thing-reasons")).toContain("You saved 3 outdoors places");
    unmount();
    render(wrap(<ThingPage {...base} />));
    expect(text("thing-reasons")).not.toContain("You saved 3 outdoors places");
  });
});

describe("a thin row: nothing is guessed", () => {
  beforeEach(() => {
    nav.params = { activityId: GATE_HIKE.id };
  });

  it("says 'Price not stated' (never free), 'Not known' for kids, 'Just turn up' for walk-in, and no place row", async () => {
    open(fake({ thing: GATE_HIKE }));
    await screen.findByTestId("thing");
    expect(text("row-price")).toContain("Price not stated");
    expect(text("row-price")).not.toMatch(/free/i);
    expect(text("row-kids")).toContain("Not known");
    expect(text("row-when")).toContain("Not stated");
    expect(text("row-how-long")).toContain("Not stated");
    expect(text("row-booking")).toContain("Just turn up");
    expect(screen.queryByTestId("row-place")).toBeNull();
    expect(screen.queryByTestId("row-setting")).toBeNull();
    expect(screen.queryByTestId("thing-reasons")).toBeNull();
    // Rows with no fact have nothing to cite; the one fact it has names its source.
    expect(text("row-price")).not.toContain("Source");
    expect(text("row-kids")).not.toContain("Source");
    expect(text("row-booking")).toContain("Source: Open map data");
  });

  it("shows the 'No photo yet' tile and the warning that wins", async () => {
    open(fake({ thing: GATE_HIKE }));
    await screen.findByTestId("thing");
    expect(screen.getByTestId("thing").textContent).toContain("No photo yet");
    expect(screen.getByTestId("thing").textContent).toContain("Hours may be out of date");
  });

  it("with no warning from the reply, an old check says 'Not re-checked yet'", async () => {
    open(fake({ thing: { ...GATE_HIKE, flags: [] } }));
    await screen.findByTestId("thing");
    expect(screen.getByTestId("thing").textContent).toContain("Not re-checked yet");
  });

  it("Plan this with no place carries the thing to do, not a place", async () => {
    open(fake({ thing: GATE_HIKE }));
    fireEvent.click(await screen.findByRole("button", { name: "Plan this" }));
    expect(router.push).toHaveBeenCalledWith("/plans?activityId=act-gate-hike");
  });
});

describe("the other states", () => {
  it("loading: skeletons that keep the page's shape, with a spoken label", () => {
    open(fake({ get: never }));
    expect(screen.getByTestId("thing-loading")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: THING_WORDS.loading })).toBeTruthy();
  });

  it("not found: says so, and offers Explore", async () => {
    open(fake({ get: async () => { throw new ApiCallError(404, "not_found", "No such thing to do."); } }));
    await screen.findByTestId("thing-not-found");
    expect(text("thing-not-found")).toContain(THING_WORDS.notFound.title);
    expect(text("thing-not-found")).toContain(THING_WORDS.notFound.body);
    fireEvent.click(screen.getByRole("button", { name: THING_WORDS.notFound.action }));
    expect(router.replace).toHaveBeenCalledWith("/explore");
  });

  it("an ID that is not safe in a path is 'not found' without asking the API", async () => {
    nav.params = { activityId: "../me/saves" };
    const source = fake();
    open(source);
    await screen.findByTestId("thing-not-found");
    expect(source.get).not.toHaveBeenCalled();
  });

  it("offline with nothing kept: the offline words, and Try again loads it", async () => {
    let down = true;
    const source = fake({ get: async () => { if (down) throw new ApiCallError(0, "network", "offline"); return { activity: FOREST_WALK }; } });
    open(source);
    await screen.findByTestId("thing-offline");
    expect(text("thing-offline")).toContain(THING_WORDS.offline.title);
    expect(text("thing-offline")).toContain(THING_WORDS.offline.body);
    down = false;
    fireEvent.click(screen.getByRole("button", { name: THING_WORDS.offline.action }));
    await screen.findByTestId("thing");
    expect(source.get).toHaveBeenCalledTimes(2);
  });

  it("offline after a good visit: shows the kept copy with the offline bar and its clock time", async () => {
    const first = open(fake());
    await screen.findByTestId("thing");
    first.unmount();
    open(fake({ get: async () => { throw new ApiCallError(0, "network", "offline"); } }));
    await screen.findByTestId("thing");
    expect(text("thing-title")).toBe("Forest walk");
    // 10:00 UTC is 13:00 in Nairobi.
    expect(screen.getByRole("status").textContent).toContain("You're offline. Showing what was saved at 13:00.");
    expect(screen.queryByTestId("thing-offline")).toBeNull();
  });

  it("a kept copy is only used for a network failure, not for 'not found'", async () => {
    const first = open(fake());
    await screen.findByTestId("thing");
    first.unmount();
    open(fake({ get: async () => { throw new ApiCallError(404, "not_found", "gone"); } }));
    await screen.findByTestId("thing-not-found");
  });

  it("any other error says what happened, in plain words, with Try again", async () => {
    const source = fake({ get: async () => { throw new ApiCallError(500, "internal", "boom"); } });
    open(source);
    await screen.findByTestId("thing-failed");
    expect(text("thing-failed")).toContain("That didn't work on our side. Try again in a moment.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(source.get).toHaveBeenCalledTimes(2));
  });

  it("Back goes back, or to Explore when there is nothing to go back to", async () => {
    open(fake({ get: async () => { throw new ApiCallError(0, "network", "offline"); } }));
    await screen.findByTestId("thing-offline");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(router.back).toHaveBeenCalled();
    router.canGoBack.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(router.replace).toHaveBeenCalledWith("/explore");
  });
});

describe("the actions", () => {
  it("Directions opens the map at the thing's point and counts the tap", async () => {
    open(fake());
    fireEvent.click(await screen.findByRole("button", { name: "Directions" }));
    await waitFor(() => expect(shell.out).toHaveBeenCalledWith("maps:?daddr=-1.2406,36.8349&q=Forest%20walk", "directions"));
    expect(shell.track).toHaveBeenCalledWith("outbound_link_tapped", { kind: "directions", affiliate: false });
  });

  it("Directions says so when the phone has no map app", async () => {
    shell.out.mockResolvedValue(false);
    open(fake());
    fireEvent.click(await screen.findByRole("button", { name: "Directions" }));
    await screen.findByText(THING_WORDS.mapFailed);
  });

  it("Plan this with a place starts the plan from that place", async () => {
    open(fake());
    fireEvent.click(await screen.findByRole("button", { name: "Plan this" }));
    expect(router.push).toHaveBeenCalledWith("/plans?placeId=place-forest");
  });

  it("the place row opens the place page", async () => {
    open(fake());
    await screen.findByTestId("thing");
    fireEvent.click(screen.getByRole("link", { name: /The place it belongs to: Example Forest Reserve/ }));
    expect(router.push).toHaveBeenCalledWith("/place/place-forest");
  });

  it("Book opens their page, and a source link opens its page", async () => {
    open(fake());
    await screen.findByTestId("thing");
    fireEvent.click(screen.getByRole("button", { name: "Book" }));
    await waitFor(() => expect(shell.out).toHaveBeenCalledWith("https://example.org/forest/book", "venue_site"));
    fireEvent.click(screen.getByRole("link", { name: /Example Forest fee page.*Open the page/ }));
    await waitFor(() => expect(shell.out).toHaveBeenCalledWith("https://example.org/forest/fees", "venue_site"));
  });

  it("a link that is not http or https is never opened", async () => {
    const odd: Thing = { ...FOREST_WALK, booking: { method: "link", url: "javascript:alert(1)" }, sources: [{ id: "s1", name: "Odd page", href: "tel:+254000", checkedAt: null }], factSources: {} };
    open(fake({ thing: odd }));
    await screen.findByTestId("thing");
    expect(screen.queryByRole("button", { name: "Book" })).toBeNull();
    expect(within(screen.getByTestId("thing-sources")).queryAllByRole("link")).toHaveLength(0);
    expect(shell.out).not.toHaveBeenCalled();
  });

  it("Save saves, shows 'Saved', and Save again unsaves", async () => {
    const source = fake();
    open(source);
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    await screen.findByRole("button", { name: "Saved" });
    expect(source.toggleSave).toHaveBeenCalledWith("act-forest-walk", false);
    source.toggleSave.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "Saved" }));
    await screen.findByRole("button", { name: "Save" });
    expect(source.toggleSave).toHaveBeenLastCalledWith("act-forest-walk", true);
  });

  it("a thing already saved starts as Saved", async () => {
    open(fake({ saved: [FOREST_WALK.id] }));
    await screen.findByRole("button", { name: "Saved" });
  });

  it("Save that the API cannot take yet goes back and says so, and Plan this still works", async () => {
    const source = fake({ save: async () => { throw new ApiCallError(400, "bad_request","activityId is not accepted"); } });
    open(source);
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    await screen.findByText(THING_WORDS.saveNotYet);
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Plan this" }));
    expect(router.push).toHaveBeenCalledWith("/plans?placeId=place-forest");
  });

  it("Save while offline says the connection is the problem", async () => {
    open(fake({ save: async () => { throw new ApiCallError(0, "network", "offline"); } }));
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    await screen.findByText("We can't reach Plansy right now. Check your connection and try again.");
  });

  it("signed out, Save asks the person to sign in first and saves nothing", async () => {
    shell.session = { status: "signedOut" };
    const source = fake();
    open(source);
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    expect(router.push).toHaveBeenCalledWith("/welcome");
    expect(source.toggleSave).not.toHaveBeenCalled();
    expect(source.savedIds).not.toHaveBeenCalled();
  });
});

describe("the route and the kit", () => {
  it("app/thing/[activityId].tsx is the page", () => {
    expect(RouteFile).toBe(ThingScreen);
    expect(readFileSync(join(__dirname, "..", "..", "..", "..", "app", "thing", "[activityId].tsx"), "utf8")).toContain("@/src/features/thing");
  });

  it("the page draws only from kit v2: no old kit, hex, raw type size, raw radius or off-scale spacing", () => {
    const src = join(__dirname, "..", "..", "..");
    // The scan must really see the page's files, or "clean" would mean nothing.
    expect(scannedFiles(["features/thing"], src)).toEqual(expect.arrayContaining(["features/thing/ThingScreen.tsx", "features/thing/words.ts", "features/thing/data.ts"]));
    expect(scanFolders(["features/thing"], { root: src, exceptions: SHELL_EXCEPTIONS })).toEqual([]);
  });
});

/**
 * Shots. Off unless THING_SHOTS names a folder: then each state, light and dark, is written there as a page of its own
 * (the markup and the style rules react-native-web made), for a browser to photograph at 390 wide. See .shots/pui34/README.md.
 */
describe.skipIf(!process.env.THING_SHOTS)("shots of the states", () => {
  const out = process.env.THING_SHOTS ?? "";
  // A plain picture so the photo shows without a network: a forest-green sky-to-ground wash.
  const PICTURE = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="780" height="560"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9CC7E8"/><stop offset="0.55" stop-color="#5E9B6B"/><stop offset="1" stop-color="#2F5E3B"/></linearGradient></defs><rect width="780" height="560" fill="url(#g)"/></svg>').toString("base64")}`;
  const withPicture: Thing = { ...FOREST_WALK, photo: { url: PICTURE, alt: "A path through tall trees" } };

  function dump(name: string, theme: "light" | "dark") {
    const css = Array.from(document.styleSheets).flatMap((s) => Array.from(s.cssRules).map((r) => r.cssText)).join("\n");
    const bg = theme === "dark" ? "#17181C" : "#FFFFFF";
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=390"><style>${css}\nhtml,body{margin:0;height:100%;background:${bg}}body>div{display:flex;flex-direction:column;min-height:100%}body>div:empty{display:none}</style></head><body>${document.body.innerHTML}</body></html>`;
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, `${name}-${theme}.html`), html);
  }

  const states: Array<{ name: string; ready: string; source: () => ThingSource; warm?: boolean }> = [
    { name: "loaded", ready: "thing", source: () => fake({ thing: withPicture }) },
    { name: "thin", ready: "thing", source: () => fake({ thing: GATE_HIKE }) },
    { name: "loading", ready: "thing-loading", source: () => fake({ get: never }) },
    { name: "not-found", ready: "thing-not-found", source: () => fake({ get: async () => { throw new ApiCallError(404, "not_found", "gone"); } }) },
    { name: "offline", ready: "thing-offline", source: () => fake({ get: async () => { throw new ApiCallError(0, "network", "offline"); } }) },
    { name: "offline-kept", ready: "thing", warm: true, source: () => fake({ get: async () => { throw new ApiCallError(0, "network", "offline"); } }) },
  ];
  for (const theme of ["light", "dark"] as const) {
    for (const s of states) {
      it(`${s.name}, ${theme}`, async () => {
        nav.params = { activityId: s.name === "thin" ? GATE_HIKE.id : FOREST_WALK.id };
        if (s.warm) {
          const warm = open(fake({ thing: withPicture }));
          await screen.findByTestId("thing");
          warm.unmount();
        }
        open(s.source(), theme);
        await screen.findByTestId(s.ready);
        await new Promise((r) => setTimeout(r, 50));
        dump(s.name, theme);
      });
    }
  }
});
