// @vitest-environment jsdom
// pxterms: the terms tick goes to the API; an account from before is asked once, at its next sign-in; a write that
// fails holds nobody up and goes again later. The API is a stub; all data is made up.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TERMS_VERSIONS } from "@tonightly/contracts";
import { TERMS_VERSION } from "../session/onboarding";

const nav = vi.hoisted(() => ({ search: "", path: "/sign-in", replace: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => {
  const router = { push: nav.push, replace: nav.replace };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(nav.search), usePathname: () => nav.path };
});

// The API client loads with the first call. Loaded here, so that the first test does not wait for it on a busy machine.
await import("../lib/real-client");
const { SessionProvider, useSession } = await import("../session/SessionProvider");
const { SignIn } = await import("../session/SignIn");
const { TermsLater } = await import("../session/TermsLater");
const { RequireSignIn } = await import("../session/RequireSignIn");
const { DataRights } = await import("../../../app/(consumer)/me/privacy/_parts/DataRights");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SESSION_KEY = "tn.session.v1";
const ID = "u-made-up";
const KEY = `tonightly.terms.${ID}`;
const user = (firstName: string | null) => ({ id: ID, kind: "member", firstName, deleteAt: null });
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
let sent: unknown[] = [];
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
  sent = [];
  nav.search = "";
  nav.path = "/sign-in";
  history.replaceState(null, "", "/");
  nav.replace.mockClear();
  nav.push.mockClear();
  routes["GET /me"] = () => ({ body: user("Amani") });
  routes["POST /me/terms"] = took;
  stubFetch();
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.restoreAllMocks(); // also the full browser of a test that failed half-way
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const took = (body: unknown): Reply => {
  sent.push(body);
  return { status: 201, body: { record: { ...(body as object), at: "2026-12-24T09:00:00.000Z" } } };
};
const down = (): Reply => ({ status: 503, body: { error: { code: "unavailable", message: "Try again." } } });
const TERMS = { document: "terms_of_use", version: TERMS_VERSION };
const kept = () => JSON.parse(localStorage.getItem(KEY) ?? "null") as { sent?: boolean } | null;
const step = () => box.querySelector("form")?.getAttribute("data-step");
const box1 = () => box.querySelector('[data-testid="terms"] input') as HTMLInputElement;

async function signIn(over: Record<string, unknown>, mode = "") {
  nav.search = mode;
  routes["POST /auth/otp/start"] = () => ({ body: { sent: true, resendAfter: 30 } });
  routes["POST /auth/otp/verify"] = () => ({ body: session(over) });
  await mount(<SessionProvider><TermsLater /><SignIn /></SessionProvider>);
  await type('input[name="phone"]', "0700000000");
  if (mode) await click(box1());
  await submit();
  await type("input", "123456");
  // The sixth digit may send the code by itself.
  if (!calls.includes("POST /auth/otp/verify")) await submit();
  await until(() => expect(nav.replace.mock.calls.length + Number(["name", "terms", "done"].includes(step() ?? ""))).toBeGreaterThan(0));
}
/** The API client loads on first use, which in a busy run outlasts a few ticks. */
const until = async (check: () => void) => {
  await act(() => vi.waitFor(check, 5000));
  await settle();
};

describe("the tick at sign-up", () => {
  it("is sent to the API once, and marked as taken", async () => {
    await signIn({ user: user(null), isNewAccount: true, askTerms: true }, "mode=create");
    await until(() => expect(sent).toEqual([TERMS]));
    expect(kept()).toMatchObject({ version: TERMS_VERSION, sent: true });
  });

  it("a write that fails holds nobody up, and goes again when the connection is back", async () => {
    routes["POST /me/terms"] = down;
    await signIn({ askTerms: true }, "mode=create");
    expect(nav.replace).toHaveBeenCalled();
    expect(kept()?.sent).toBe(false);
    routes["POST /me/terms"] = took;
    await act(async () => void window.dispatchEvent(new Event("online")));
    await settle();
    await until(() => expect(sent).toEqual([TERMS]));
    expect(kept()?.sent).toBe(true);
    await act(async () => void window.dispatchEvent(new Event("online")));
    await settle();
    expect(sent).toHaveLength(1);
  });
});

describe("an account from before", () => {
  it("is asked after the code, and goes on once it has ticked", async () => {
    await signIn({ askTerms: true });
    expect(step()).toBe("terms");
    expect(nav.replace).not.toHaveBeenCalled();
    expect((button("Next") as HTMLButtonElement).disabled).toBe(true);
    expect(sent).toEqual([]);
    await click(box1());
    await submit();
    await until(() => expect(sent).toEqual([TERMS]));
    expect(nav.replace).toHaveBeenCalledTimes(1);
  });

  it("goes on even when the API cannot take the answer", async () => {
    routes["POST /me/terms"] = down;
    await signIn({ askTerms: true });
    await click(box1());
    await submit();
    expect(nav.replace).toHaveBeenCalledTimes(1);
    expect(kept()?.sent).toBe(false);
  });

  it("with a record at the API is not asked, and the ask is not kept with the session", async () => {
    await signIn({});
    expect(step()).not.toBe("terms");
    expect(nav.replace).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([]);
    expect(localStorage.getItem(SESSION_KEY)).not.toContain("askTerms");
  });
});

describe("somebody who left the terms step without an answer", () => {
  const ASK = JSON.stringify({ note: "ask" });
  const TO_SIGN_IN = "/sign-in?next=%2Fplans%3Ftab%3Dpast";
  /** The page is closed, and another one opens in the same browser. */
  const opens = async (path: string, node: ReactElement) => {
    if (root) await act(async () => root!.unmount());
    document.body.innerHTML = "";
    nav.replace.mockClear();
    nav.path = path.split("?")[0]!;
    history.replaceState(null, "", path);
    await mount(<SessionProvider><TermsLater />{node}</SessionProvider>);
  };
  const Page = () => <RequireSignIn><p>Your plans</p></RequireSignIn>;
  const signedIn = () => localStorage.setItem(SESSION_KEY, JSON.stringify(session()));

  it("is asked when the page is loaded again, and goes on after the tick", async () => {
    await signIn({ askTerms: true });
    await opens("/sign-in", <SignIn />);
    expect(step()).toBe("terms");
    expect(nav.replace).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
    await click(box1());
    await submit();
    await until(() => expect(sent).toEqual([TERMS]));
    await opens("/plans?tab=past", <Page />);
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("is asked from any page that needs an account, and comes back to it", async () => {
    await signIn({ askTerms: true });
    await opens("/plans?tab=past", <Page />);
    expect(nav.replace.mock.calls).toEqual([[TO_SIGN_IN]]);
    expect(sent).toEqual([]);
  });

  it("is asked in a tab that was open already", async () => {
    await opens("/plans?tab=past", <Page />);
    expect(nav.replace).not.toHaveBeenCalled();
    localStorage.setItem(KEY, ASK);
    signedIn();
    await act(async () => void window.dispatchEvent(new StorageEvent("storage", { key: SESSION_KEY })));
    expect(nav.replace.mock.calls).toEqual([[TO_SIGN_IN]]);
  });

  it("the note is there before the sign-in is, for other tabs", async () => {
    const order: string[] = [];
    const set = Storage.prototype.setItem;
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) { order.push(k); set.call(this, k, v); });
    await signIn({ askTerms: true });
    spy.mockRestore();
    expect(order.indexOf(KEY)).toBeGreaterThanOrEqual(0);
    expect(order.indexOf(KEY)).toBeLessThan(order.indexOf(SESSION_KEY));
  });

  it("can reach the privacy page all the same", async () => {
    signedIn();
    localStorage.setItem(KEY, ASK);
    await opens("/me/privacy", <Page />);
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("gets on with no answer from the API, and is not sent round in a circle by a full browser", async () => {
    signedIn();
    localStorage.setItem(KEY, ASK);
    routes["POST /me/terms"] = down;
    await opens("/sign-in", <SignIn />);
    const set = Storage.prototype.setItem;
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === KEY) throw new Error("full");
      set.call(this, k, v);
    });
    await click(box1());
    await submit();
    expect(nav.replace).toHaveBeenCalledTimes(1);
    await opens("/plans?tab=past", <Page />);
    spy.mockRestore();
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it.each([["from before the note", null], ["with a record", { note: "has" }], ["who ticked", { version: TERMS_VERSION, acceptedAt: "x", sent: true }]])("somebody signed in %s goes on as before", async (_who, note) => {
    signedIn();
    if (note) localStorage.setItem(KEY, JSON.stringify(note));
    localStorage.setItem("tonightly.terms.u-someone-else", ASK);
    await opens("/plans?tab=past", <Page />);
    expect(nav.replace).not.toHaveBeenCalled();
    await opens("/sign-in", <SignIn />);
    expect(step()).not.toBe("terms");
  });

  it("signing out takes the note", async () => {
    routes["POST /auth/sign-out"] = () => ({ body: {} });
    signedIn();
    localStorage.setItem(KEY, ASK);
    await opens("/sign-in", <SignIn />);
    await click(button("Use another number"));
    await until(() => expect(localStorage.getItem(SESSION_KEY)).toBeNull());
    expect(kept()).toBeNull();
    expect(sent).toEqual([]);
  });
});

it("names a version the API knows", () => {
  expect(TERMS_VERSIONS.terms_of_use).toContain(TERMS_VERSION);
});

describe("later", () => {
  const signedIn = () => localStorage.setItem(SESSION_KEY, JSON.stringify(session()));
  const waiting = (over: object = { sent: false }) => localStorage.setItem(KEY, JSON.stringify({ version: TERMS_VERSION, acceptedAt: "2026-12-08T09:00:00.000Z", ...over }));

  it("an answer that waits is sent when a page opens", async () => {
    signedIn();
    waiting();
    await mount(<SessionProvider><TermsLater /></SessionProvider>);
    await until(() => expect(sent).toEqual([TERMS]));
  });

  it("a copy from before, with no mark, is never sent; nor is another person's", async () => {
    signedIn();
    waiting({});
    localStorage.setItem("tonightly.terms.u-someone-else", JSON.stringify({ version: TERMS_VERSION, acceptedAt: "x", sent: false }));
    await mount(<SessionProvider><TermsLater /></SessionProvider>);
    expect(sent).toEqual([]);
  });

  it("an answer that comes back after a sign-out leaves nothing behind", async () => {
    signedIn();
    waiting();
    let answer = () => {};
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith("/me/terms")) await new Promise<void>((r) => (answer = r));
      return real(url, init);
    }));
    routes["POST /auth/sign-out"] = () => ({ body: {} });
    const Out = () => { const { signOut } = useSession(); return <button onClick={() => void signOut()}>Out</button>; };
    await mount(<SessionProvider><TermsLater /><Out /></SessionProvider>);
    await until(() => expect(vi.mocked(fetch).mock.calls.some(([u]) => String(u).endsWith("/me/terms"))).toBe(true));
    await click(button("Out"));
    await act(() => vi.waitFor(() => expect(localStorage.getItem(SESSION_KEY)).toBeNull()));
    await act(async () => answer());
    await settle();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});

describe("someone stopped at the name step", () => {
  const back = async (copy: object | null) => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ user: user(null) })));
    if (copy) localStorage.setItem(KEY, JSON.stringify(copy));
    routes["PATCH /me"] = () => ({ body: user("Amani") });
    await mount(<SessionProvider><TermsLater /><SignIn /></SessionProvider>);
    expect(step()).toBe("name");
  };
  const OLD = { version: TERMS_VERSION, acceptedAt: "2026-12-08T09:00:00.000Z" };

  it("from before terms records is asked there, and the answer goes to the API", async () => {
    await back(OLD);
    expect(box1()).toBeTruthy();
    await type('input[name="firstName"]', "Amani");
    expect((button("Next") as HTMLButtonElement).disabled).toBe(true);
    expect(sent).toEqual([]);
    await click(box1());
    await submit();
    await until(() => expect(sent).toEqual([TERMS]));
    await until(() => expect(step()).toBe("taste"));
  });

  it.each([true, false])("who ticked the box is not asked again (taken by the API: %s)", async (taken) => {
    await back({ ...OLD, sent: taken });
    expect(box1()).toBeNull();
    await type('input[name="firstName"]', "Amani");
    await submit();
    await until(() => expect(step()).toBe("taste"));
    expect(sent).toHaveLength(taken ? 0 : 1);
  });

  it("with a record at the API from another device is not asked, also after a reload, and nothing is sent", async () => {
    await signIn({ user: user(null), isNewAccount: false, askTerms: false });
    expect(step()).toBe("name");
    expect(box1()).toBeNull();
    await act(async () => root!.unmount());
    box.remove();
    await mount(<SessionProvider><TermsLater /><SignIn /></SessionProvider>);
    expect(step()).toBe("name");
    expect(box1()).toBeNull();
    expect(sent).toEqual([]);
  });

  it("is asked when the API says nothing about a record: one from before the terms step", async () => {
    await signIn({ user: user(null), isNewAccount: false });
    expect(step()).toBe("name");
    expect(box1()).toBeTruthy();
  });

  it("with no record at the API is asked, a new account or not", async () => {
    await signIn({ user: user(null), isNewAccount: false, askTerms: true });
    expect(step()).toBe("name");
    expect(box1()).toBeTruthy();
  });
});

describe("an account waiting to be deleted", () => {
  const leaving = { ...user("Amani"), deleteAt: "2030-01-05T09:00:00.000Z" };
  const status = (scheduled: boolean) => ({ body: { scheduled, deleteAt: scheduled ? leaving.deleteAt : null, keepTakes: false, dueBy: scheduled ? "2030-01-12" : null } });
  const next = async (node: ReactElement) => {
    await act(async () => root!.unmount());
    box.remove();
    nav.replace.mockClear();
    await mount(<SessionProvider><TermsLater />{node}</SessionProvider>);
  };
  /** Signed in, sent to the privacy page, and there "Keep my account". */
  async function keep(over: Record<string, unknown>, mode = "") {
    routes["GET /me/account-deletion"] = () => status(true);
    routes["DELETE /me/account-deletion"] = () => status(false);
    await signIn({ user: leaving, ...over }, mode);
    expect(nav.replace).toHaveBeenCalledWith("/me/privacy#rights");
    // Nothing is asked, or sent, before the account is kept.
    expect(step()).not.toBe("terms");
    expect(sent).toEqual([]);
    await next(<DataRights />);
    await until(() => expect(button("Keep my account")).toBeTruthy());
    await click(button("Keep my account"));
    await until(() => expect(calls).toContain("DELETE /me/account-deletion"));
  }

  it("with no record is asked once it is kept, with sign-in's own step", async () => {
    await keep({ askTerms: true });
    await until(() => expect(nav.push).toHaveBeenCalledWith("/sign-in?next=%2Fme%2Fprivacy%23rights"));
    expect(sent).toEqual([]);
    nav.search = "next=%2Fme%2Fprivacy%23rights";
    await next(<SignIn />);
    expect(step()).toBe("terms");
    expect(nav.replace).not.toHaveBeenCalled();
    await click(box1());
    await submit();
    await until(() => expect(sent).toEqual([TERMS]));
    expect(nav.replace).toHaveBeenCalledWith("/me/privacy#rights");
    // Answered: not asked again.
    await next(<SignIn />);
    expect(step()).not.toBe("terms");
  });

  it("with a record is not asked", async () => {
    await keep({ askTerms: false });
    await settle();
    expect(nav.push).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it("with a record and no name yet is not asked at the name step once it is kept", async () => {
    await keep({ user: { ...leaving, firstName: null }, askTerms: false });
    await next(<SignIn />);
    expect(step()).toBe("name");
    expect(box1()).toBeNull();
    expect(sent).toEqual([]);
  });

  it("whose box was ticked at sign-in is not asked again: that tick is sent once the account is kept", async () => {
    await keep({ askTerms: true }, "mode=create");
    await until(() => expect(sent).toEqual([TERMS]));
    expect(nav.push).not.toHaveBeenCalled();
  });
});
