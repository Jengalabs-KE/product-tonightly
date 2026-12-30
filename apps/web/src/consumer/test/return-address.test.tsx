// @vitest-environment jsdom
// Journey fault F1: the account ask remembered the page before the one the person was on, because it read the
// window while the app was still changing page. Here the window is left on another page, as it is at that moment,
// and every sign-in link must still carry the router's address. All ids are made up.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ path: "/", search: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => nav.path,
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock("../session/SessionProvider", () => ({ useSession: () => ({ state: { status: "signed-out", me: null }, api: { call: vi.fn() }, setMe: vi.fn() }), errorText: () => "" }));

const { RequireSignIn } = await import("../session/RequireSignIn");
const { NewPlanSignedOut } = await import("../plan/NewPlanSignedOut");
const { TopBar } = await import("../components/Nav");
const { AskForm } = await import("../components/AskForm");
const { safeNext } = await import("../session/SignIn");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let box: HTMLDivElement;
let root: Root;
beforeEach(() => {
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
});

const show = (ui: ReactElement) => act(async () => root.render(ui));
/** The router is on `to`; the window still says `stale`. */
function at(to: string, stale: string) {
  const u = new URL(to, "https://tonightly.invalid");
  nav.path = u.pathname;
  nav.search = u.search;
  window.history.replaceState(null, "", stale);
}
/** Where each sign-in link would come back to, after the check the sign-in page runs. */
const returns = (scope: string) =>
  [...box.querySelectorAll<HTMLAnchorElement>(`${scope} a[href^="/sign-in"]`)].map((a) => {
    const q = new URL(a.getAttribute("href")!, "https://tonightly.invalid").searchParams;
    return [q.get("mode") ?? "sign-in", safeNext(q.get("next"))];
  });

const PAGES = [
  ["a place", "/plans/new?placeId=made-up-place"],
  ["an event", "/plans/new?eventId=made-up-event"],
  ["a thing to do", "/plans/new?activityId=made-up-thing"],
  ["a day", "/plans/new?placeId=made-up-place&day=2030-01-05"],
] as const;

const ASKS = [
  ["a page that needs an account", () => <RequireSignIn><p>secret</p></RequireSignIn>],
  ["New plan with no account", () => <NewPlanSignedOut />],
] as const;

describe.each(ASKS)("the account ask on %s", (_name, ask) => {
  it.each(PAGES)("keeps %s after a tap, a reload and Back", async (_what, address) => {
    const want = [["create", address], ["sign-in", address]];
    // A tap inside the app: the window is still on the page before.
    at(address, "/ask?q=dinner");
    await show(ask());
    expect(returns("[data-testid=account-ask]")).toEqual(want);
    // A reload: both agree.
    at(address, address);
    await show(ask());
    expect(returns("[data-testid=account-ask]")).toEqual(want);
    // Away to another page and then Back: the window is still on the page just left.
    at("/plans/new?placeId=made-up-other", address);
    await show(ask());
    at(address, "/plans/new?placeId=made-up-other");
    await show(ask());
    expect(returns("[data-testid=account-ask]")).toEqual(want);
  });
});

describe("the top bar's Sign in", () => {
  it.each(PAGES)("keeps %s", async (_what, address) => {
    at(address, "/explore");
    await show(<TopBar ask={<AskForm id="top-ask" />} />);
    expect(returns(".c-top-end")).toEqual([["sign-in", address]]);
  });
});

describe("the return address stays inside the site", () => {
  it.each(["https://evil.example/plans/new?placeId=x", "//evil.example/x", "/\\evil.example", "/\t/evil.example", "/.//evil.example", "javascript:alert(1)"])(
    "refuses %j",
    (bad) => expect(safeNext(bad)).toBe("/"),
  );

  it("refuses an address the router could give for a hostile page", async () => {
    at("/plans", "/plans");
    nav.path = "//evil.example";
    await show(<RequireSignIn><p>secret</p></RequireSignIn>);
    expect(returns("[data-testid=account-ask]")).toEqual([["create", "/"], ["sign-in", "/"]]);
  });
});
