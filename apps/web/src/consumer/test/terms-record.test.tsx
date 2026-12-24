// @vitest-environment jsdom
// pxterms: the terms tick goes to the API; an account from before is asked once, at its next sign-in; a write that
// fails holds nobody up and goes again later. The API is a stub; all data is made up.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TERMS_VERSIONS } from "@tonightly/contracts";
import { TERMS_VERSION } from "../session/onboarding";

const nav = vi.hoisted(() => ({ search: "", path: "/sign-in", replace: vi.fn() }));
vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: nav.replace };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(nav.search), usePathname: () => nav.path };
});

const { SessionProvider, useSession } = await import("../session/SessionProvider");
const { SignIn } = await import("../session/SignIn");
const { TermsLater } = await import("../session/TermsLater");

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
  nav.replace.mockClear();
  routes["GET /me"] = () => ({ body: user("Amani") });
  routes["POST /me/terms"] = took;
  stubFetch();
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  document.body.innerHTML = "";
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
