// @vitest-environment jsdom
// PF27 fix round 1: sessions that end by themselves, kept plans that must not become two, moving only after the
// terms, and opened plans that keep up with the organiser. The API is a stub; all data is made up.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiCallError, type KeptPlan } from "@tonightly/contracts";
import { LINK_PLANS_KEY, rememberLinkPlan, readLinkPlans } from "../../../app/(guest)/_lib/linkPlans";
import { BROWSER_PLANS_KEY, keepPlan, MOVE_CALL_MS, moveBrowserPlans, readKeptPlans } from "../kept/browserPlans";

const nav = vi.hoisted(() => ({ search: "", path: "/plans" }));
vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn() };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(nav.search), usePathname: () => nav.path };
});

const { SessionProvider, useSession } = await import("../session/SessionProvider");
const { SignIn } = await import("../session/SignIn");
const { TERMS_VERSION } = await import("../session/onboarding");
const { RequireSignIn } = await import("../session/RequireSignIn");
const { InvitePage } = await import("../../../app/(consumer)/seen/_components/SeenPages");
const { default: ConsumerLayout } = await import("../../../app/(consumer)/layout");
const { StillInBrowser, NoAccountPlans } = await import("../plan/KeptPlans");
const { NoAccountMe } = await import("../me/NoAccountMe");
const { default: PlansPage } = await import("../../../app/(consumer)/plans/page");
const { NoAccountActivity } = await import("../activity/NoAccountActivity");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SESSION_KEY = "tn.session.v1";
const soon = new Date(Date.now() + 5 * 86_400_000);
const kept = (over: Partial<KeptPlan> = {}): KeptPlan => ({
  id: "k-1111",
  title: "Made-up Friday",
  occasion: "dinner",
  mode: "open",
  tillyPicks: false,
  planDate: soon.toISOString().slice(0, 10),
  window: { start: soon.toISOString(), end: new Date(soon.getTime() + 3 * 3_600_000).toISOString() },
  cards: [],
  savedAt: new Date().toISOString(),
  ...over,
});
const user = (firstName: string | null) => ({ id: "u-made-up", kind: "member", firstName, deleteAt: null });
const session = (over: Record<string, unknown> = {}) => ({
  accessToken: "made-up-access",
  refreshToken: "made-up-refresh",
  expiresAt: new Date(Date.now() + 900_000).toISOString(),
  sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
  user: user("Amani"),
  ...over,
});

type Reply = { status?: number; body?: unknown };
let calls: string[] = [];
let routes: Record<string, (body: unknown) => Reply> = {};
function stubFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, "http://web.test").pathname;
    const key = `${init?.method ?? "GET"} ${path}`;
    calls.push(key);
    const hit = Object.entries(routes).find(([k]) => k === key || (k.endsWith("*") && key.startsWith(k.slice(0, -1))));
    const r = hit ? hit[1](init?.body ? JSON.parse(String(init.body)) : undefined) : { status: 404, body: { error: { code: "not_found", message: "No." } } };
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200, headers: { "content-type": "application/json" } });
  }));
}

let root: Root | null = null;
let box: HTMLElement;
async function mount(node: ReactElement) {
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root!.render(node));
  await settle();
}
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); });
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => (el as HTMLElement).click());
  await settle();
};
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
async function type(selector: string, value: string) {
  const el = box.querySelector(selector) as HTMLInputElement;
  expect(el).toBeTruthy();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const submit = async () => {
  await act(async () => box.querySelector("form")!.requestSubmit());
  await settle();
};

beforeEach(() => {
  // The client checks every answer against the whole contract outside production; these stubs are small.
  vi.stubEnv("NODE_ENV", "production");
  localStorage.clear();
  calls = [];
  routes = {};
  nav.search = "";
  nav.path = "/plans";
  stubFetch();
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function seedLists() {
  keepPlan(localStorage, kept());
  rememberLinkPlan({ code: "abcdef12", title: "Made-up dinner", date: null }, localStorage);
}
const listsEmpty = () => localStorage.getItem(BROWSER_PLANS_KEY) === null && localStorage.getItem(LINK_PLANS_KEY) === null;

describe("major 1: a session that ends by itself", () => {
  const provider = <SessionProvider><div /></SessionProvider>;

  it("a refused refresh clears kept plans and opened links, and forgets the guest cookie", async () => {
    seedLists();
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ expiresAt: new Date(Date.now() - 1000).toISOString() })));
    routes["POST /auth/refresh"] = () => ({ status: 401, body: { error: { code: "session_ended", message: "Signed out." } } });
    await mount(provider);
    // The refresh goes through a client that loads on first use, which in a busy run outlasts mount's few ticks.
    await act(() => vi.waitFor(() => {
      expect(localStorage.getItem(SESSION_KEY)).toBeNull();
      expect(listsEmpty()).toBe(true);
      expect(calls).toContain("DELETE /guest-api/abcdef12");
    }, { timeout: 4000 }));
  });

  it("fix 3: a malformed token (400 bad_request) ends it too", async () => {
    seedLists();
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ expiresAt: new Date(Date.now() - 1000).toISOString() })));
    routes["POST /auth/refresh"] = () => ({ status: 400, body: { error: { code: "bad_request", message: "Check it." } } });
    await mount(provider);
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(listsEmpty()).toBe(true);
  });

  it("fix 2: and the saves held in this browser", async () => {
    localStorage.setItem("tonightly.browser.saves", JSON.stringify([{ target: { kind: "place", placeId: "p1" }, name: "Rooftop A", savedAt: "2026-12-20T10:00:00Z" }]));
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ sessionEndsAt: new Date(Date.now() - 1000).toISOString() })));
    await mount(provider);
    expect(localStorage.getItem("tonightly.browser.saves")).toBeNull();
  });

  const html = (status: number) => () => new Response("<html>Made-up proxy page</html>", { status, headers: { "content-type": "text/html" } });
  it.each([
    ["a dropped reply", () => ({ ok: true, status: 200, text: async () => { throw new TypeError("terminated"); } }) as unknown as Response],
    ["a cut-off reply", () => new Response('{"accessToken":"made', { status: 200 })],
    ["a 200 HTML page", html(200)],
    ["a 429 HTML page", html(429)],
    ["a 403 HTML page", html(403)],
    ["a server error", html(502)],
    ["a 401 HTML page", html(401)],
    ["another service's 403 JSON", () => new Response('{"message":"Forbidden"}', { status: 403 })],
    ["an empty 404", () => new Response("", { status: 404 })],
    ["an empty 401", () => new Response("", { status: 401 })],
    ["an empty 403", () => new Response("", { status: 403 })],
    ["another service's 401 JSON", () => new Response('{"error":{"code":"unauthorized","message":"Log in to the network."}}', { status: 401 })],
    ["another service's 404 JSON", () => new Response('{"code":404}', { status: 404 })],
  ])("fix 2: %s on refresh keeps the session and everything in the browser", async (_name, reply) => {
    seedLists();
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ expiresAt: new Date(Date.now() - 1000).toISOString() })));
    const fetched = vi.fn(async () => reply());
    vi.stubGlobal("fetch", fetched);
    await mount(provider);
    await vi.waitFor(() => expect(fetched).toHaveBeenCalled());
    await settle();
    expect(localStorage.getItem(SESSION_KEY)).not.toBeNull();
    expect(readKeptPlans(localStorage)).toHaveLength(1);
    expect(readLinkPlans(localStorage)).toHaveLength(1);
  });

  it("a passed end date does the same", async () => {
    seedLists();
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ sessionEndsAt: new Date(Date.now() - 1000).toISOString() })));
    await mount(provider);
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(listsEmpty()).toBe(true);
    expect(calls).toContain("DELETE /guest-api/abcdef12");
  });

  it("with no session there is nothing to end: the lists stay", async () => {
    seedLists();
    await mount(provider);
    expect(readKeptPlans(localStorage)).toHaveLength(1);
    expect(readLinkPlans(localStorage)).toHaveLength(1);
    expect(calls).toEqual([]);
  });

  it("minor 5: Sign out forgets the guest cookie of each listed link", async () => {
    seedLists();
    localStorage.setItem(SESSION_KEY, JSON.stringify(session()));
    function Out() {
      const { signOut } = useSession();
      return <button onClick={() => void signOut()}>Out</button>;
    }
    await mount(<SessionProvider><Out /></SessionProvider>);
    await click(button("Out"));
    expect(listsEmpty()).toBe(true);
    expect(calls).toContain("DELETE /guest-api/abcdef12");
  });
});

/** An account that gets the plan, and can lose its reply. */
function server(o: { loseReply?: boolean } = {}) {
  const plans: Array<{ title: string | null; occasion: string; planDate: string | null }> = [];
  let lose = o.loseReply ?? false;
  const call = vi.fn(async (route: string, opts?: { body?: Record<string, unknown> }) => {
    if (route === "listPlans") return { plans };
    const b = opts!.body as { title?: string; occasion: string; planDate?: string };
    plans.push({ title: b.title ?? null, occasion: b.occasion, planDate: b.planDate ?? null });
    if (lose) {
      lose = false;
      throw new ApiCallError(0, "network", "No reply.");
    }
    return { plan: { id: `p${plans.length}` } };
  });
  return { plans, call, api: { call: call as never } };
}

describe("major 2: a kept plan does not become two", () => {
  it("after a lost reply it is not made again without asking", async () => {
    keepPlan(localStorage, kept());
    const s = server({ loseReply: true });
    await moveBrowserPlans(s.api, localStorage);
    await moveBrowserPlans(s.api, localStorage);
    expect(s.plans).toHaveLength(1);
    expect(readKeptPlans(localStorage)).toHaveLength(1);
  });

  it("a clear refusal clears the mark, so it is tried again with no look-up", async () => {
    keepPlan(localStorage, kept());
    const call = vi.fn().mockRejectedValueOnce(new ApiCallError(429, "rate_limited", "Slow down.")).mockResolvedValue({ plan: { id: "p1" } });
    await moveBrowserPlans({ call: call as never }, localStorage);
    await moveBrowserPlans({ call: call as never }, localStorage);
    expect(call.mock.calls.map((c) => c[0])).toEqual(["createPlan", "createPlan"]);
    expect(readKeptPlans(localStorage)).toEqual([]);
  });

  it("two tabs adding it at once make one plan", async () => {
    let queue: Promise<unknown> = Promise.resolve();
    Object.defineProperty(navigator, "locks", { configurable: true, value: { request: (_n: string, fn: () => Promise<unknown>) => (queue = queue.then(fn, fn)) } });
    keepPlan(localStorage, kept());
    const s = server();
    await Promise.all([moveBrowserPlans(s.api, localStorage), moveBrowserPlans(s.api, localStorage)]);
    expect(s.plans).toHaveLength(1);
    delete (navigator as { locks?: unknown }).locks;
  });

  it("Plans says it could not tell, then asks before making another", async () => {
    keepPlan(localStorage, kept());
    localStorage.setItem(SESSION_KEY, JSON.stringify(session()));
    const plans: unknown[] = [];
    let lose = true;
    routes["POST /plans"] = (b) => {
      const body = b as { title: string; occasion: string; planDate: string };
      plans.push({ title: body.title, occasion: body.occasion, planDate: body.planDate });
      if (lose) { lose = false; throw new TypeError("connection lost"); }
      return { status: 201, body: { plan: { id: "p2" } } };
    };
    routes["GET /plans"] = () => ({ body: { plans } });
    const onUnsure = vi.fn();
    await mount(<SessionProvider><StillInBrowser onUnsure={onUnsure} /></SessionProvider>);
    await click(button("Add Made-up Friday to my account"));
    expect(box.textContent).toContain("We couldn't tell if that plan was added. Check your plans first.");
    expect(onUnsure).toHaveBeenCalledTimes(1);
    await click(button("Add Made-up Friday to my account"));
    expect(plans).toHaveLength(1);
    expect(document.body.textContent).toContain("It may already be in your plans");
    await click(button("Add it again"));
    expect(plans).toHaveLength(2);
    expect(readKeptPlans(localStorage)).toEqual([]);
  });
});

describe("fix 2: a move call has a time limit", () => {
  afterEach(() => vi.useRealTimers());

  it("no answer is unsure: the plan is kept with its mark, and the next move gets its turn", async () => {
    vi.useFakeTimers();
    keepPlan(localStorage, kept());
    const call = vi.fn(() => new Promise(() => undefined));
    const moving = moveBrowserPlans({ call: call as never }, localStorage);
    await vi.advanceTimersByTimeAsync(MOVE_CALL_MS);
    const r = await moving;
    expect(r.unsure).toHaveLength(1);
    expect(readKeptPlans(localStorage)[0]!.sentAt).toBeTruthy();
    // Marked, so it is looked for first; the look-up is limited too.
    const again = moveBrowserPlans({ call: call as never }, localStorage);
    await vi.advanceTimersByTimeAsync(MOVE_CALL_MS);
    expect((await again).unsure).toHaveLength(1);
    expect(call.mock.calls.map((c) => (c as unknown[])[0])).toEqual(["createPlan", "listPlans"]);
  });
});

describe("fix 2: left at the name step", () => {
  const signedInUnnamed = () => localStorage.setItem(SESSION_KEY, JSON.stringify(session({ user: user(null) })));
  const routesForMove = () => {
    routes["PATCH /me"] = () => ({ body: user("Amani") });
    routes["POST /plans"] = () => ({ status: 201, body: { plan: { id: "p1" } } });
  };

  it.each([
    ["no name, a page that needs an account", null, "/plans", true, true],
    ["no name, the privacy settings", null, "/me/privacy", true, false],
    ["no name, a public page", null, "/explore", false, false],
    ["a name, a page that needs an account", "Amani", "/plans", true, false],
  ])("fix 3: %s", async (_name, firstName, path, needsAccount, sent) => {
    const { useRouter } = await import("next/navigation");
    const replace = vi.mocked(useRouter().replace);
    replace.mockClear();
    nav.path = path;
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ user: user(firstName) })));
    const page = <p>Made-up page</p>;
    // In the real layout, so a gate put back there for every page fails this.
    await mount(<ConsumerLayout>{needsAccount ? <RequireSignIn>{page}</RequireSignIn> : page}</ConsumerLayout>);
    expect(box.textContent).toContain("Made-up page");
    expect(replace.mock.calls).toEqual(sent ? [[`/sign-in?next=${encodeURIComponent("/")}`]] : []);
  });

  it("fix 3: Use another number signs out, and the next person starts at an empty phone step", async () => {
    signedInUnnamed();
    localStorage.setItem("tonightly.terms.u-made-up", JSON.stringify({ version: TERMS_VERSION, acceptedAt: "2026-12-01T09:00:00.000Z", sent: true }));
    routes["POST /auth/sign-out"] = () => ({ body: { ok: true } });
    routes["POST /auth/otp/start"] = () => ({ body: { resendAfterSeconds: 30, expiresInSeconds: 300 } });
    routes["POST /auth/otp/verify"] = () => ({ body: { ...session({ user: { ...user(null), id: "u-second" } }), isNewAccount: true } });
    await mount(<SessionProvider><SignIn /></SessionProvider>);
    await type("input[name=firstName]", "Amani");
    await click(button("Use another number"));
    expect(calls).toContain("POST /auth/sign-out");
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(box.querySelector("[data-step=phone]")).toBeTruthy();
    expect(box.querySelector<HTMLInputElement>("input[name=phone]")!.value).toBe("");
    // The second account answers for itself: no name carried over, and the terms are asked.
    await type("input[name=phone]", "0700 000 001");
    await submit();
    expect(box.querySelector<HTMLInputElement>("input[name=code]")!.value).toBe("");
    await type("input[name=code]", "123456");
    await submit();
    expect(box.querySelector<HTMLInputElement>("input[name=firstName]")!.value).toBe("");
    expect(box.querySelector<HTMLInputElement>("[data-testid=terms] input")!.checked).toBe(false);
  });

  it("fix 3: with the API out of reach, Use another number still signs this browser out", async () => {
    signedInUnnamed();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("connection lost"); }));
    await mount(<SessionProvider><SignIn /></SessionProvider>);
    await click(button("Use another number"));
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(box.querySelector("[data-step=phone]")).toBeTruthy();
  });

  it("sign-in opens at the name step, asks for the terms, then moves what waited", async () => {
    keepPlan(localStorage, kept());
    signedInUnnamed();
    routesForMove();
    await mount(<SessionProvider><SignIn /></SessionProvider>);
    expect(box.querySelector("[data-step=name]")).toBeTruthy();
    expect(calls).toEqual([]);
    await type("input[name=firstName]", "Amani");
    await click(box.querySelector("[data-testid=terms] input"));
    await submit();
    expect(calls).toContain("POST /plans");
    expect(readKeptPlans(localStorage)).toEqual([]);
  });

  it("with the terms already accepted there is no box, and it still moves", async () => {
    keepPlan(localStorage, kept());
    signedInUnnamed();
    localStorage.setItem("tonightly.terms.u-made-up", JSON.stringify({ version: TERMS_VERSION, acceptedAt: "2026-12-01T09:00:00.000Z", sent: true }));
    routesForMove();
    await mount(<SessionProvider><SignIn /></SessionProvider>);
    expect(box.querySelector("[data-testid=terms]")).toBeNull();
    await type("input[name=firstName]", "Amani");
    await submit();
    expect(readKeptPlans(localStorage)).toEqual([]);
  });
});

describe("major 3: a new person's plans and saves move after the terms", () => {
  it("signing in with a new number moves nothing until the name step, with the box ticked, is saved", async () => {
    keepPlan(localStorage, kept());
    localStorage.setItem("tonightly.browser.saves", JSON.stringify([{ target: { kind: "place", placeId: "p1" }, name: "Rooftop A", savedAt: "2026-12-20T10:00:00Z" }]));
    routes["POST /auth/otp/start"] = () => ({ body: { resendAfterSeconds: 30, expiresInSeconds: 300 } });
    routes["POST /auth/otp/verify"] = () => ({ body: { ...session({ user: user(null) }), isNewAccount: true } });
    routes["PATCH /me"] = () => ({ body: user("Amani") });
    routes["POST /plans"] = () => ({ status: 201, body: { plan: { id: "p1" } } });
    routes["PUT /me/saves"] = () => ({ body: {} });
    routes["POST /me/saves"] = () => ({ body: {} });
    await mount(<SessionProvider><SignIn /></SessionProvider>);
    await type("input[name=phone]", "0700 000 000");
    await submit();
    await type("input[name=code]", "123456");
    await submit();
    expect(box.querySelector("[data-step=name]")).toBeTruthy();
    expect(calls.filter((c) => c.includes("/plans") || c.includes("/saves"))).toEqual([]);
    expect(readKeptPlans(localStorage)).toHaveLength(1);
    await type("input[name=firstName]", "Amani");
    await click(box.querySelector("[data-testid=terms] input"));
    await submit();
    expect(calls.filter((c) => c.endsWith("/plans"))).toEqual(["POST /plans"]);
    expect(calls.some((c) => c.endsWith("/me/saves"))).toBe(true);
    expect(readKeptPlans(localStorage)).toEqual([]);
  });
});

describe("major 4: an opened plan shows its current day and time", () => {
  const card = {
    planId: "x", status: "voting", mode: "open", shape: "pick_place", title: "Dinner", area: null, date: "2026-12-26",
    window: { start: "2026-12-26T17:00:00Z", end: "2026-12-26T20:00:00Z" }, cutoff: null, organiser: null, inCount: 1,
    options: [], winner: null, you: null, names: null, plusGuests: 0,
  };
  const opened = () => {
    rememberLinkPlan({ code: "abcdef12", title: "Dinner, Friday 8pm", date: "2026-12-25" }, localStorage);
    rememberLinkPlan({ code: "ghijkl34", title: "Made-up drinks", date: null }, localStorage);
    routes["GET /guest-api/abcdef12"] = () => ({ body: { card } });
  };
  const check = () => {
    expect(box.textContent).toContain("Dinner, Saturday 8pm");
    expect(box.textContent).not.toContain("Friday 8pm");
    const list = readLinkPlans(localStorage);
    expect(list.map((p) => p.code)).toEqual(["ghijkl34", "abcdef12"]);
    expect(list[1]).toMatchObject({ title: "Dinner, Saturday 8pm", date: "2026-12-26" });
  };

  it("on Activity", async () => {
    opened();
    await mount(<NoAccountActivity />);
    check();
  });

  it("on Plans", async () => {
    opened();
    await mount(<NoAccountPlans />);
    check();
  });
});

describe("a kept plan that names a listing taken down since (pxdrill)", () => {
  const PLACE = "00000000-0000-4000-8000-0000000000a1";
  const named = () => keepPlan(localStorage, kept({ title: undefined, targetName: "Made-up Gone Bar", cards: [{ placeId: PLACE }] }));
  const clean = () => {
    expect(calls.some((c) => c.endsWith(`/places/${PLACE}`))).toBe(true);
    expect(readKeptPlans(localStorage)).toHaveLength(1);
    expect(localStorage.getItem(BROWSER_PLANS_KEY)).not.toContain("Gone Bar");
    expect(box.textContent).not.toContain("Gone Bar");
  };

  it("loses the name when Plans opens without an account", async () => {
    named();
    await mount(<SessionProvider><PlansPage /></SessionProvider>);
    clean();
  });
  it("loses it when Me opens without an account", async () => {
    named();
    await mount(<SessionProvider><NoAccountMe /></SessionProvider>);
    clean();
  });
  it("loses it where it waits beside an account's plans", async () => {
    named();
    localStorage.setItem(SESSION_KEY, JSON.stringify(session()));
    await mount(<SessionProvider><StillInBrowser onUnsure={() => undefined} /></SessionProvider>);
    clean();
  });
});

describe("pxname: Use another number says what it deletes, and does not wait for ever", () => {
  afterEach(() => vi.useRealTimers());
  const atNameStep = async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ user: user(null) })));
    routes["POST /auth/sign-out"] = () => ({ body: { ok: true } });
    await mount(<SessionProvider><SignIn /></SessionProvider>);
  };
  const WARNING = "This also clears the plans and saves kept in this browser.";

  it.each([
    ["a kept plan", () => keepPlan(localStorage, kept())],
    ["a kept plan whose time has passed", () => keepPlan(localStorage, kept({ window: { start: "2025-01-01T17:00:00Z", end: "2025-01-01T20:00:00Z" }, planDate: "2025-01-01" }))],
    ["a kept save", () => localStorage.setItem("tonightly.browser.saves", JSON.stringify([{ target: { kind: "place", placeId: "p1" }, name: "Rooftop A", savedAt: "2026-12-20T10:00:00Z" }]))],
  ])("with %s: says so, asks once, and only then signs out", async (_name, seed) => {
    seed();
    await atNameStep();
    expect(box.textContent).toContain(WARNING);
    await click(button("Use another number"));
    expect(calls).not.toContain("POST /auth/sign-out");
    await click(button("Keep them"));
    expect(localStorage.getItem(SESSION_KEY)).not.toBeNull();
    await click(button("Use another number"));
    await click(button("Clear them and use another number"));
    expect(calls).toContain("POST /auth/sign-out");
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(box.querySelector("[data-step=phone]")).toBeTruthy();
  });

  it("with nothing kept there is no line and one tap is enough", async () => {
    await atNameStep();
    expect(box.textContent).not.toContain(WARNING);
    await click(button("Use another number"));
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("on a hanging line it signs out here after 5 seconds", async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ user: user(null) })));
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
    await mount(<SessionProvider><SignIn /></SessionProvider>);
    vi.useFakeTimers();
    await act(async () => button("Use another number")!.click());
    await act(async () => { await vi.advanceTimersByTimeAsync(4_000); });
    expect(localStorage.getItem(SESSION_KEY)).not.toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(1_100); });
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(box.querySelector("[data-step=phone]")).toBeTruthy();
  });
});

describe("pxname: a friend's invite page and an account with no name", () => {
  const token = `${"a".repeat(27)}.${"b".repeat(22)}`;
  it.each([
    ["no name: sent to finish sign-up, not offered Follow", null, "Sign in to follow", "Follow Zawadi"],
    ["a name: offered Follow", "Amani", "Follow Zawadi", "Sign in to follow"],
  ])("%s", async (_name, firstName, shown, hidden) => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ user: user(firstName) })));
    routes["GET /seen/invites/*"] = () => ({ body: { inviter: { userId: "u-friend", firstName: "Zawadi" }, mine: false, following: false } });
    await mount(<SessionProvider><InvitePage token={token} /></SessionProvider>);
    expect(box.textContent).toContain(shown);
    expect(box.textContent).not.toContain(hidden);
  });
});

describe("pxname: a wrong code gives its advice once", () => {
  const wrong = async (code: string, message: string) => {
    routes["POST /auth/otp/start"] = () => ({ body: { resendAfterSeconds: 30, expiresInSeconds: 300 } });
    routes["POST /auth/otp/verify"] = () => ({ status: 400, body: { error: { code, message } } });
    await mount(<SessionProvider><SignIn /></SessionProvider>);
    await type("input[name=phone]", "0700 000 000");
    await submit();
    await type("input[name=code]", "123456");
    await submit();
  };
  const API_WORDS = "That code isn't right or has run out. Check the SMS, or ask for a new one.";

  it("code_wrong: the page's own words only", async () => {
    await wrong("code_wrong", API_WORDS);
    expect(box.textContent).toContain("That code didn't work.");
    expect(box.textContent).not.toContain(API_WORDS);
    expect(box.textContent!.match(/ask for a new one/g)).toHaveLength(1);
  });

  it("any other refusal still says what it is", async () => {
    await wrong("forbidden", "This account is suspended.");
    expect(box.textContent).toContain("This account is suspended.");
  });
});

// PXNAME review 1, finding 2. Tabs share the storage and nothing else, so what is stored when a renewal answers says
// whether the sign-in it began with still stands. This page is the tab that renews; the other tab is its storage.
describe("pxname fix 1: a sign-out in one tab is not undone by a renewal in another", () => {
  afterEach(() => vi.useRealTimers());
  const whoNow = () => document.querySelector("[data-testid=who]")?.textContent;
  let answer!: (r: Response) => void;
  let auth: Array<[string, string | null]> = [];
  let ctx!: ReturnType<typeof useSession>;
  function Who() {
    const s = useSession();
    ctx = s;
    return <p data-testid="who">{s.state.me?.firstName ?? s.state.status}</p>;
  }
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const renewed = () => json(200, session({ accessToken: "made-up-access-2", refreshToken: "made-up-refresh-2" }));
  /** A tab whose sign-in is near its end, with the renewal on its way. */
  const renewing = async () => {
    auth = [];
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ expiresAt: new Date(Date.now() + 5_000).toISOString() })));
    vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => {
      const path = new URL(url, "http://web.test").pathname;
      auth.push([path, (init?.headers as Record<string, string>)?.authorization ?? null]);
      return path === "/auth/refresh" ? new Promise<Response>((r) => { answer = r; }) : Promise.resolve(json(200, { ok: true }));
    }));
    await mount(<SessionProvider><Who /></SessionProvider>);
    await vi.waitFor(() => expect(auth.map(([p]) => p)).toEqual(["/auth/refresh"]));
    expect(whoNow()).toBe("Amani");
  };
  const otherTab = async (value: unknown) => {
    if (value) localStorage.setItem(SESSION_KEY, JSON.stringify(value));
    else localStorage.removeItem(SESSION_KEY);
    await act(async () => { window.dispatchEvent(new StorageEvent("storage", { key: SESSION_KEY })); });
  };
  const late = async (r: Response) => {
    await act(async () => answer(r));
    await settle();
  };

  it("an answer after the sign-out is dropped, and the API is told to end what it renewed", async () => {
    await renewing();
    await otherTab(null);
    keepPlan(localStorage, kept());
    await late(renewed());
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(whoNow()).toBe("signed-out");
    await vi.waitFor(() => expect(auth.at(-1)).toEqual(["/auth/sign-out", "Bearer made-up-access-2"]));
    // Something kept since then is the next person's: the late answer does not clear it.
    expect(readKeptPlans(localStorage)).toHaveLength(1);
  });

  it("the next person, signed in meanwhile, stays signed in, and nobody's session is ended", async () => {
    await renewing();
    const next = session({ accessToken: "made-up-b", refreshToken: "made-up-b-refresh", user: { ...user("Baraka"), id: "u-made-up-b" } });
    await otherTab(next);
    await late(renewed());
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)!)).toEqual(next);
    expect(whoNow()).toBe("Baraka");
    expect(auth.map(([p]) => p)).toEqual(["/auth/refresh"]);
  });

  it.each([["for a passing reason", 503, "unavailable"], ["because the token is refused", 401, "session_ended"]])("a renewal that fails %s does not hand the old sign-in back", async (_why, status, code) => {
    await renewing();
    await otherTab(null);
    keepPlan(localStorage, kept());
    await late(json(status, { error: { code, message: "No." } }));
    expect(whoNow()).toBe("signed-out");
    await act(async () => ctx.setMe(user("Amani") as never));
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(readKeptPlans(localStorage)).toHaveLength(1);
  });

  it("in this tab too: signed out after 5 seconds on a hanging line, a late answer changes nothing", async () => {
    await renewing();
    vi.useFakeTimers();
    let out!: Promise<void>;
    await act(async () => { out = ctx.signOut(); await vi.advanceTimersByTimeAsync(5_000); await out; });
    vi.useRealTimers();
    expect(whoNow()).toBe("signed-out");
    await late(renewed());
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(whoNow()).toBe("signed-out");
  });

  it("with nobody signed out, a renewal is stored, and a passing failure keeps the sign-in", async () => {
    await renewing();
    await late(renewed());
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)!).refreshToken).toBe("made-up-refresh-2");
    expect(whoNow()).toBe("Amani");
    await act(async () => root!.unmount());
    root = null;
    document.body.innerHTML = "";
    await renewing();
    await late(json(503, { error: { code: "unavailable", message: "No." } }));
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)!).refreshToken).toBe("made-up-refresh");
    expect(whoNow()).toBe("Amani");
  });
});
