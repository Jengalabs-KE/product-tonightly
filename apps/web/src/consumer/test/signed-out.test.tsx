// @vitest-environment jsdom
// pxsignedout: when the API says a sign-in is over, the web clears it and opens sign-in, from any page. A lost
// connection or a fault on our side signs nobody out. The API is a stub; all data is made up.
import { act, useEffect, type ReactElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => {
  const router = { push: nav.push, replace: nav.replace };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(nav.search), usePathname: () => window.location.pathname };
});

const { useSession } = await import("../session/SessionProvider");
const { signInEnded } = await import("../session/ended");
const { SignIn } = await import("../session/SignIn");
const { callSelf } = await import("../plan/selfBookingCalls");
const { noticeCalls } = await import("../activity/model");
const { tokenGetter } = await import("../../../app/(consumer)/seen/_components/SeenPages");
const { makeSeenApi } = await import("../../../app/(consumer)/seen/_lib/seen-api");
const { default: ConsumerLayout } = await import("../../../app/(consumer)/layout");
const { default: PlansPage } = await import("../../../app/(consumer)/plans/page");
const { default: ActivityPage } = await import("../../../app/(consumer)/activity/page");
const { composeCalls } = await import("../../../app/(consumer)/takes/_lib/compose");
const { DataRights } = await import("../../../app/(consumer)/me/privacy/_parts/DataRights");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = "tn.session.v1";
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const session = (n: number, deleteAt: string | null = null) => ({
  accessToken: `made-up-access-${n}`, refreshToken: `made-up-refresh-${n}`, sessionId: "s1", isNewAccount: false,
  expiresAt: later(900_000), sessionEndsAt: later(86_400_000),
  user: { id: "u-made-up", kind: "member", firstName: "Amani", declared18Plus: true, deleteAt },
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const over = () => json(401, { error: { code: "session_ended", message: "You were signed out. Sign in again." } });

type Answer = (path: string, method: string) => Response | Promise<Response>;
let answer: Answer;
let renewed = 0;
/** Ended elsewhere: every call and the renewal are refused. */
const endedElsewhere: Answer = () => over();
/** Waiting to be deleted: the renewal and the privacy routes still work, everything else is refused. */
const waitingForDeletion: Answer = (path) =>
  path === "/auth/refresh" ? json(200, session(++renewed + 1, later(7 * 86_400_000)))
  : path === "/me/account-deletion" ? json(200, { scheduled: true, deleteAt: later(7 * 86_400_000), keepTakes: false, dueBy: null })
  : over();

let root: Root | null = null;
const settle = () => act(async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0)); });
async function open(path: string, page: ReactElement) {
  window.history.replaceState(null, "", path);
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(<ConsumerLayout>{page}</ConsumerLayout>));
  await settle();
}
let ctx: ReturnType<typeof useSession>;
function Probe({ children }: { children?: ReactNode }) {
  const s = useSession();
  useEffect(() => { ctx = s; });
  return <p data-testid="probe">{s.state.status}{children}</p>;
}
const status = () => document.querySelector('[data-testid="probe"]')!.textContent;
const signInOpened = () => nav.replace.mock.calls.map((c) => String(c[0])).filter((u) => u.startsWith("/sign-in"));
const refusedCall = async () => { await act(async () => { await ctx.api.call("getMe").catch(() => undefined); }); await settle(); };

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production"); // these stubs are smaller than the contract
  localStorage.clear();
  localStorage.setItem(KEY, JSON.stringify(session(1)));
  renewed = 0;
  nav.search = "";
  nav.replace.mockClear();
  nav.push.mockClear();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => answer(new URL(url, "http://web.test").pathname.replace(/^.*?(?=\/(auth|me|plans|activity|seen|notifications)\b)/, ""), init?.method ?? "GET")));
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe.each([["ended elsewhere", endedElsewhere], ["waiting for deletion", waitingForDeletion]])("a sign-in that is over (%s)", (_name, server) => {
  beforeEach(() => { answer = server; });

  it.each([
    ["/plans", <PlansPage key="p" />],
    ["/activity", <ActivityPage key="a" />],
  ])("%s clears it and opens sign-in, to come back here", async (path, page) => {
    await open(path, page);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(signInOpened()).toEqual([`/sign-in?next=${encodeURIComponent(path)}`]);
    expect(document.body.textContent).not.toMatch(/on our side|Sign in again/);
    expect(signInEnded()).toBe(true);
  });

  it("any other page does too, with its whole address, once", async () => {
    await open("/explore?area=westlands", <Probe />);
    expect(status()).toBe("signed-in");
    await refusedCall();
    expect(status()).toBe("signed-out");
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(signInOpened()).toEqual([`/sign-in?next=${encodeURIComponent("/explore?area=westlands")}`]);
  });

  it("many calls refused together open it once", async () => {
    await open("/explore", <Probe />);
    await act(async () => { await Promise.all(Array.from({ length: 5 }, () => ctx.api.call("getMe").catch(() => undefined))); });
    await settle();
    expect(status()).toBe("signed-out");
    expect(signInOpened()).toHaveLength(1);
  });

  it("the calls that do not use the shared client say so too", async () => {
    const raw: [string, () => Promise<unknown>][] = [
      ["notices", () => noticeCalls("http://api.test", ctx.getToken, undefined).appeal("n1", "Please look again")],
      ["self booking", () => callSelf({ getToken: ctx.getToken, baseUrl: "http://api.test" }, "planBooking", { params: { planId: "p1" } })],
      ["seen", () => makeSeenApi({ baseUrl: "http://api.test", getToken: tokenGetter(ctx.api) }).feed(0)],
      ["takes", () => composeCalls("http://api.test", tokenGetter(ctx.api), undefined).deleteTake("t1")],
      ["asked again", async () => ctx.getToken((await ctx.getToken())!)],
    ];
    await open("/explore", <Probe />);
    for (const [name, call] of raw) {
      await act(async () => ctx.signedIn(session(1) as never));
      nav.replace.mockClear();
      await act(async () => { await call().catch(() => undefined); });
      await settle();
      expect(status(), name).toBe("signed-out");
      expect(signInOpened(), name).toHaveLength(1);
    }
  });

  it("sign-in then stays open instead of going back to Today", async () => {
    await open("/plans", <PlansPage />);
    await act(async () => root!.unmount());
    nav.replace.mockClear();
    await open("/sign-in?next=/plans", <SignIn />);
    expect(document.querySelector('input[name="phone"]')).toBeTruthy();
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("at the name step, sign-in starts again at the phone number", async () => {
    localStorage.setItem(KEY, JSON.stringify({ ...session(1), user: { ...session(1).user, firstName: null } }));
    await open("/sign-in", <><Probe /><SignIn /></>);
    expect(document.querySelector('input[name="phone"]')).toBeNull();
    await refusedCall();
    expect(status()).toBe("signed-out");
    expect(document.querySelector('input[name="phone"]')).toBeTruthy();
    expect(signInOpened()).toEqual([]);
  });

  it("Sign out chosen by the person does not open sign-in", async () => {
    await open("/me", <Probe />);
    await act(async () => ctx.signOut());
    await settle();
    expect(status()).toBe("signed-out");
    expect(signInOpened()).toEqual([]);
    expect(signInEnded()).toBe(false);
  });
});

describe("a passing fault signs nobody out", () => {
  const faults: [string, Answer][] = [
    ["no connection", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["a 500", () => json(500, { error: { code: "internal", message: "No." } })],
    ["a 503", () => json(503, { error: { code: "unavailable", message: "No." } })],
    ["a proxy's 401 page", () => new Response("<html>no</html>", { status: 401 })],
    ["too many requests", () => json(429, { error: { code: "rate_limited", message: "Slow down." } })],
  ];
  it.each(faults)("%s on every call", async (_name, fault) => {
    answer = fault;
    await open("/plans", <><Probe /><PlansPage /></>);
    await refusedCall();
    expect(status()).toBe("signed-in");
    expect(localStorage.getItem(KEY)).not.toBeNull();
    expect(signInOpened()).toEqual([]);
  });
  it.each(faults)("%s on the renewal, after a refused call", async (_name, fault) => {
    answer = (path, method) => (path === "/auth/refresh" ? fault(path, method) : over());
    await open("/plans", <><Probe /><PlansPage /></>);
    await refusedCall();
    expect(status()).toBe("signed-in");
    expect(localStorage.getItem(KEY)).not.toBeNull();
    expect(signInOpened()).toEqual([]);
  });
  it("a token refused only because it ran out is renewed, and the sign-in stays", async () => {
    answer = (path) => (path === "/auth/refresh" ? json(200, session(2)) : over());
    await open("/explore", <Probe />);
    await refusedCall();
    expect(status()).toBe("signed-in");
    expect(JSON.parse(localStorage.getItem(KEY)!).accessToken).toMatch(/access-2$/);
    expect(signInOpened()).toEqual([]);
  });
});

describe("the privacy page while the account waits for deletion", () => {
  it("stays open, so Keep my account still works", async () => {
    answer = waitingForDeletion;
    await open("/me/privacy", <><Probe /><DataRights /></>);
    await refusedCall();
    expect(status()).toBe("signed-in");
    expect(document.body.textContent).toContain("Keep my account");
    expect(signInOpened()).toEqual([]);
  });
  it("opens sign-in once that sign-in has ended too", async () => {
    answer = endedElsewhere;
    await open("/me/privacy", <><Probe /><DataRights /></>);
    expect(status()).toBe("signed-out");
    expect(signInOpened()).toEqual([`/sign-in?next=${encodeURIComponent("/me/privacy")}`]);
  });
});
