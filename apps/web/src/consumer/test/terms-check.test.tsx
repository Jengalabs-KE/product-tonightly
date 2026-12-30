// @vitest-environment jsdom
// The website asks the API once whether there is a record of the terms, before it asks the person or lets them through
// with nothing noted in this browser. The API is a stub; all data is made up.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TERMS_VERSION } from "../session/onboarding";

const nav = vi.hoisted(() => ({ search: "", path: "/plans", replace: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => {
  const router = { push: nav.push, replace: nav.replace };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(nav.search), usePathname: () => nav.path };
});

await import("../lib/real-client");
const { SessionProvider } = await import("../session/SessionProvider");
const { SignIn } = await import("../session/SignIn");
const { RequireSignIn } = await import("../session/RequireSignIn");
const { _resetTermsChecks, checkTerms } = await import("../session/termsCheck");
const { mustAskTerms, TERMS_CHECK_MS, TERMS_PAGE_CHECK_MS } = await import("../session/termsNote");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SESSION_KEY = "tn.session.v1";
const ID = "u-made-up";
const NEXT = "u-next";
const keyOf = (id: string) => `tonightly.terms.${id}`;
const TO_SIGN_IN = "/sign-in?next=%2Fplans";
const ASK = { note: "ask" };
const OLD_COPY = { version: TERMS_VERSION, acceptedAt: "2026-12-08T09:00:00.000Z" };
const session = (user: object = {}) => ({
  accessToken: "made-up-access", refreshToken: "made-up-refresh",
  expiresAt: new Date(Date.now() + 900_000).toISOString(), sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
  user: { id: ID, kind: "member", firstName: "Amani", deleteAt: null, ...user },
});
const signedIn = (note: object | null = null, user: object = {}) => {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session(user)));
  if (note) localStorage.setItem(keyOf(ID), JSON.stringify(note));
};
const noted = (id = ID) => JSON.parse(localStorage.getItem(keyOf(id)) ?? "null") as unknown;

const answerOf = (status: number, body: unknown) => () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const says = (agreed: boolean) => answerOf(200, { agreed, version: agreed ? TERMS_VERSION : null });
let record: () => Response | Promise<Response>;
let calls: string[];
const asked = () => calls.filter((c) => c === "GET /me/terms").length;
const recorded = () => calls.filter((c) => c === "POST /me/terms").length;

let root: Root | null = null;
let box: HTMLElement;
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
/** The page is loaded, or loaded again. */
async function opens(path: string, node: ReactElement) {
  if (root) await act(async () => root!.unmount());
  document.body.innerHTML = "";
  _resetTermsChecks();
  nav.replace.mockClear();
  nav.path = path;
  history.replaceState(null, "", path);
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root!.render(<SessionProvider>{node}</SessionProvider>));
  await settle();
}
const page = <RequireSignIn><p>Your plans</p></RequireSignIn>;
const step = () => box.querySelector("form")?.getAttribute("data-step");

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production"); // the client checks whole answers otherwise; these stand-ins are small
  localStorage.clear();
  nav.search = "";
  calls = [];
  record = says(false);
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const call = `${init?.method ?? "GET"} ${new URL(url, "http://web.test").pathname}`;
    calls.push(call);
    if (call === "GET /me/terms") return record();
    return answerOf(404, { error: { code: "not_found", message: "No." } })();
  }));
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("a browser with no note about the terms", () => {
  it.each([["nothing", null], ["a copy from before terms records", OLD_COPY]])("that holds %s: a record is noted, nobody is asked, and the API is not asked again", async (_what, note) => {
    signedIn(note);
    record = says(true);
    await opens("/plans", page);
    expect(nav.replace).not.toHaveBeenCalled();
    expect(box.textContent).toContain("Your plans");
    expect(noted()).toEqual({ note: "has" });
    await opens("/plans", page);
    expect(asked()).toBe(1);
    expect(recorded()).toBe(0);
  });

  it.each([["nothing", null], ["a copy from before terms records", OLD_COPY]])("that holds %s: with no record the terms step comes, and nothing is recorded by itself", async (_what, note) => {
    signedIn(note);
    await opens("/plans", page);
    expect(nav.replace.mock.calls).toEqual([[TO_SIGN_IN]]);
    await opens("/sign-in", <SignIn />);
    expect(step()).toBe("terms");
    expect(nav.replace).not.toHaveBeenCalled();
    expect(recorded()).toBe(0);
  });

  it("asks the API once for all pages of one opening", async () => {
    signedIn();
    record = answerOf(503, { error: { code: "unavailable", message: "Try again." } });
    await opens("/plans", page);
    for (const path of ["/saved", "/me"]) {
      nav.path = path;
      await act(async () => root!.render(<SessionProvider><RequireSignIn><p>{path}</p></RequireSignIn></SessionProvider>));
      await settle();
      expect(box.textContent).toContain(path);
    }
    expect(asked()).toBe(1);
  });

  it("with no name yet: a record is noted first, so the name step does not ask", async () => {
    signedIn(null, { firstName: null });
    record = says(true);
    await opens("/sign-in", <SignIn />);
    expect(step()).toBe("name");
    expect(box.querySelector('[data-testid="terms"]')).toBeNull();
    localStorage.clear();
    signedIn(null, { firstName: null });
    record = says(false);
    await opens("/sign-in", <SignIn />);
    expect(step()).toBe("name");
    expect(box.querySelector('[data-testid="terms"]')).toBeTruthy();
  });
});

describe("somebody who left the terms step here and agreed on another device", () => {
  it.each(["/plans", "/sign-in"])("is not asked again on %s", async (path) => {
    signedIn(ASK);
    record = says(true);
    nav.search = "next=%2Fsaved";
    await opens(path, path === "/plans" ? page : <SignIn />);
    expect(noted()).toEqual({ note: "has" });
    expect(step()).not.toBe("terms");
    expect(nav.replace.mock.calls).toEqual(path === "/plans" ? [] : [["/saved"]]);
  });

  it("is not asked again by a browser that keeps nothing new", async () => {
    signedIn(ASK);
    record = says(true);
    const set = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === keyOf(ID)) throw new Error("full");
      set.call(this, k, v);
    });
    await opens("/plans", page);
    expect(nav.replace).not.toHaveBeenCalled();
  });
});

describe("no clear answer is neither a yes nor a no", () => {
  const FAILS: [string, () => Response][] = [
    ["an API from before", answerOf(404, { error: { code: "not_found", message: "No." } })],
    ["an API that is down", answerOf(503, { error: { code: "unavailable", message: "Try again." } })],
    ["a refusal", answerOf(403, { error: { code: "forbidden", message: "No." } })],
    ["no connection", () => { throw new TypeError("Failed to fetch"); }],
    ["an answer that is not ours", answerOf(200, { hello: "wifi" })],
  ];

  it.each(FAILS)("%s: on as before, nothing is noted or recorded, and the next opening asks again", async (_what, answer) => {
    signedIn();
    record = answer;
    await opens("/plans", page);
    expect(asked()).toBe(1);
    expect(nav.replace).not.toHaveBeenCalled();
    expect(box.textContent).toContain("Your plans");
    expect(noted()).toBeNull();
    expect(recorded()).toBe(0);
    record = says(false);
    await opens("/plans", page);
    expect(nav.replace.mock.calls).toEqual([[TO_SIGN_IN]]);
  });

  it.each(FAILS)("%s, for somebody who left the terms step here: asked, as before", async (_what, answer) => {
    signedIn(ASK);
    record = answer;
    await opens("/plans", page);
    expect(nav.replace.mock.calls).toEqual([[TO_SIGN_IN]]);
    await opens("/sign-in", <SignIn />);
    expect(step()).toBe("terms");
    expect(noted()).toEqual(ASK);
  });

  it.each([false, true])("a slow answer holds nobody up for long; it is noted when it comes and counts from the next opening (a record: %s)", async (agreed) => {
    signedIn();
    let answer!: () => void;
    record = () => new Promise<Response>((done) => (answer = () => done(says(agreed)())));
    nav.search = "next=%2Fsaved";
    await opens("/sign-in", <SignIn />);
    expect(nav.replace).not.toHaveBeenCalled();
    expect(step()).toBeUndefined(); // no form that asks somebody signed in for their number
    await vi.waitFor(async () => {
      await settle();
      expect(nav.replace.mock.calls).toEqual([["/saved"]]);
    }, 6000);
    await act(async () => answer());
    await settle();
    expect(noted()).toEqual({ note: agreed ? "has" : "ask" });
    expect(step()).not.toBe("terms");
    // Another page of the same opening does not ask either.
    nav.replace.mockClear();
    nav.path = "/saved";
    await act(async () => root!.render(<SessionProvider>{page}</SessionProvider>));
    await settle();
    expect(nav.replace).not.toHaveBeenCalled();
    expect(box.textContent).toContain("Your plans");
    // The next opening does, also when no answer comes.
    record = answerOf(503, { error: { code: "unavailable", message: "Try again." } });
    await opens("/plans", page);
    expect(nav.replace.mock.calls).toEqual(agreed ? [] : [[TO_SIGN_IN]]);
    expect(recorded()).toBe(0);
  }, 15_000);
});

describe("how long the answer is waited for", () => {
  afterEach(() => void vi.useRealTimers());

  it("is 3 seconds on a plan or party link and 4.5 on the pages of a signed-in person", () => {
    expect([TERMS_CHECK_MS, TERMS_PAGE_CHECK_MS]).toEqual([3000, 4500]);
  });

  // On a slow line the API client and its schemas come first, so the answer can take more than 3 seconds.
  it.each([[4300, true], [5000, false]])("an answer after %i ms is in time for the terms step on this page: %s", async (after, inTime) => {
    vi.useFakeTimers();
    _resetTermsChecks();
    const api = { call: () => new Promise((done) => setTimeout(() => done({ agreed: false, version: null }), after)) };
    let wentOn = false;
    void checkTerms(api as never, ID, () => true).then(() => (wentOn = true));
    await vi.advanceTimersByTimeAsync(Math.min(after, TERMS_PAGE_CHECK_MS) - 1);
    expect(wentOn).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(wentOn).toBe(true);
    await vi.advanceTimersByTimeAsync(after);
    expect(noted()).toEqual(ASK);
    expect(mustAskTerms(ID)).toBe(inTime);
  });

  it("is the caller's own, where the caller gives one", async () => {
    vi.useFakeTimers();
    _resetTermsChecks();
    const api = { call: () => new Promise(() => undefined) };
    let wentOn = false;
    void checkTerms(api as never, ID, () => true, TERMS_CHECK_MS).then(() => (wentOn = true));
    await vi.advanceTimersByTimeAsync(TERMS_CHECK_MS - 1);
    expect(wentOn).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(wentOn).toBe(true);
  });
});

describe("nothing that somebody typed is taken away", () => {
  const field = <RequireSignIn><input aria-label="Title" /></RequireSignIn>;
  const waits = () => {
    let answer!: () => void;
    const gate = new Promise<void>((done) => (answer = done));
    record = async () => { await gate; return says(agreed)(); };
    let agreed = false;
    return (yes: boolean) => { agreed = yes; answer(); };
  };

  it.each([["nothing noted", null], ["the terms step left before", ASK]])("a page is not drawn while the API is asked about somebody with a name and %s", async (_what, note) => {
    for (const yes of [true, false]) {
      localStorage.clear();
      signedIn(note);
      const answer = waits();
      await opens("/plans", field);
      expect(box.querySelector("input")).toBeNull();
      expect(box.querySelector('[aria-busy="true"]')).toBeTruthy();
      expect(nav.replace).not.toHaveBeenCalled();
      await act(async () => answer(yes));
      await settle();
      // With a record the page is there; without one they go, and it never was.
      expect(box.querySelector("input") !== null).toBe(yes);
      expect(nav.replace.mock.calls).toEqual(yes ? [] : [[TO_SIGN_IN]]);
    }
  });

  it("the page is drawn when no answer comes in time", async () => {
    signedIn();
    waits();
    await opens("/plans", field);
    expect(box.querySelector("input")).toBeNull();
    await vi.waitFor(async () => {
      await settle();
      expect(box.querySelector("input")).toBeTruthy();
    }, 6000);
    expect(nav.replace).not.toHaveBeenCalled();
  }, 15_000);

  it("an account with no name goes at once, and the sign-in page asks", async () => {
    signedIn(null, { firstName: null });
    waits();
    await opens("/plans", field);
    expect(nav.replace.mock.calls).toEqual([[TO_SIGN_IN]]);
    expect(asked()).toBe(0);
  });

  it("the privacy page is drawn at once", async () => {
    signedIn();
    waits();
    await opens("/me/privacy", field);
    expect(box.querySelector("input")).toBeTruthy();
  });
});

describe("the answer counts for the one who was signed in", () => {
  it("somebody else who signs in meanwhile gets their own", async () => {
    signedIn();
    let answer!: () => void;
    record = () => new Promise<Response>((done) => (answer = () => done(says(false)())));
    await opens("/plans", page);
    expect(asked()).toBe(1);
    const first = answer;
    record = says(true);
    localStorage.setItem(SESSION_KEY, JSON.stringify({ ...session({ id: NEXT, firstName: "Wanjiru" }), accessToken: "other", refreshToken: "other" }));
    await act(async () => void window.dispatchEvent(new StorageEvent("storage", { key: SESSION_KEY })));
    await settle();
    await act(async () => first());
    await settle();
    expect(asked()).toBe(2);
    expect(noted(NEXT)).toEqual({ note: "has" });
    expect(noted()).toBeNull();
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("a tick made in another tab while the question is out stands", async () => {
    signedIn();
    let answer!: () => void;
    record = () => new Promise<Response>((done) => (answer = () => done(says(false)())));
    await opens("/plans", page);
    const tick = { ...OLD_COPY, sent: false };
    localStorage.setItem(keyOf(ID), JSON.stringify(tick));
    await act(async () => answer());
    await settle();
    expect(noted()).toEqual(tick);
    expect(nav.replace).not.toHaveBeenCalled();
  });
});

describe("the API is not asked", () => {
  it.each<[string, object | null, object, string]>([
    ["for an account that waits to be deleted", null, { deleteAt: "2030-01-05T09:00:00.000Z" }, "/plans"],
    ["for somebody with a record noted", { note: "has" }, {}, "/plans"],
    ["for somebody who ticked here", { ...OLD_COPY, sent: true }, {}, "/plans"],
    ["on the privacy page", null, {}, "/me/privacy"],
  ])("%s", async (_who, note, user, path) => {
    signedIn(note, user);
    await opens(path, page);
    expect(asked()).toBe(0);
    expect(nav.replace).not.toHaveBeenCalled();
    if (path === "/me/privacy") return;
    await opens("/sign-in", <SignIn />);
    expect(asked()).toBe(0);
    expect(step()).not.toBe("terms");
  });

  it("for somebody signed out", async () => {
    await opens("/plans", page);
    await opens("/sign-in", <SignIn />);
    expect(step()).toBe("phone");
    expect(asked()).toBe(0);
  });
});
