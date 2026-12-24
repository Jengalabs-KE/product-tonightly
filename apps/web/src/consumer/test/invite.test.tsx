// @vitest-environment jsdom
// pt1: the test group's sign-in on the web, in all three places it happens (the app, a plan link, a venue page):
// the API says "invite", so the screen asks for the person's own code and shows the API's reason when it is refused.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignIn as GuestSignIn } from "../../../app/(guest)/_components/SignIn";
import { SignIn as VenueSignIn } from "../../../app/(venue)/_components/SignIn";
import { SESSION_KEY as VENUE_KEY, VenueSessionProvider } from "../../../app/(venue)/_lib/session";
import { forgetDemoSession, loadDemoPlans } from "../viewas/demoPlans.server";
import { signInAs, VIEW_AS_CLOSED } from "../viewas/viewas";

vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn() };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(""), usePathname: () => "/sign-in" };
});
const { SessionProvider, useSession } = await import("../session/SessionProvider");
const { SignIn } = await import("../session/SignIn");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CODE = "ABCDE-23456";
const session = () => ({
  accessToken: "made-up-access", refreshToken: "made-up-refresh", sessionId: "s1", isNewAccount: false,
  expiresAt: new Date(Date.now() + 900_000).toISOString(), sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
  user: { id: "u-made-up", kind: "member", firstName: "Amani", deleteAt: null },
});
const refusal = (status: number, code: string, message: string) => ({ status, body: { error: { code, message } } });

let calls: { path: string; body: Record<string, unknown> | undefined }[] = [];
let verify: () => { status: number; body: unknown };
let me: () => { status: number; body: unknown };
let root: Root | null = null;

const fakeFetch = async (url: string, init?: RequestInit) => {
  const path = new URL(url, "http://web.test").pathname.replace(/^.*(?=\/(auth|me|plans))/, "");
  calls.push({ path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
  const r = path === "/auth/otp/start" ? { status: 202, body: { sent: true, expiresInSeconds: 300, resendAfterSeconds: 0, codeKind: "invite" } }
    : path === "/auth/otp/verify" ? verify()
    : path === "/auth/refresh" ? refusal(401, "session_ended", "You were signed out. Sign in again.")
    : path === "/me" ? me()
    : refusal(404, "not_found", "No.");
  return new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } });
};
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
async function mount(node: ReactElement) {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(node));
  await settle();
}
async function type(selector: string, value: string) {
  const el = document.querySelector<HTMLInputElement>(selector)!;
  expect(el, selector).toBeTruthy();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function submit() {
  await act(async () => submitButton().click());
  await settle();
}
const page = () => document.body.textContent ?? "";
const submitButton = () => document.querySelector<HTMLButtonElement>('button[type="submit"]')!;
const tries = () => calls.filter((c) => c.path === "/auth/otp/verify");

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production"); // these stubs are smaller than the contract
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
  localStorage.clear();
  calls = [];
  verify = () => ({ status: 200, body: session() });
  me = () => ({ status: 200, body: session().user });
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const done = vi.fn();
const places = [
  { name: "the app", node: <SessionProvider><SignIn /></SessionProvider>, phone: 'input[name="phone"]', code: 'input[name="invite"]', signedIn: () => localStorage.getItem("tn.session.v1") !== null },
  { name: "a plan link", node: <GuestSignIn title="Join" intro="" submitLabel="Send" onSignedIn={done} />, first: 'input[name="given-name"]', phone: 'input[name="tel"]', code: 'input[name="invite"]', signedIn: () => localStorage.getItem("tn.guest.session.v1") !== null },
  { name: "a venue page", node: <VenueSessionProvider mockOn={false} claimsOpen><VenueSignIn title="Venue" intro="" /></VenueSessionProvider>, phone: 'input[type="tel"]', code: "#v-code", signedIn: () => localStorage.getItem(VENUE_KEY) !== null },
];

describe.each(places)("invite code on $name", (p) => {
  async function atCode() {
    await mount(p.node);
    if (p.first) await type(p.first, "Amani");
    await type(p.phone, "0700000001");
    await submit();
    await vi.waitFor(() => expect(page()).toContain("Enter your invite code"), 5000);
  }

  it("asks for the person's own code, not a texted one", async () => {
    await atCode();
    expect(page()).toContain("We don't text you one.");
    expect(page()).not.toMatch(/six digits|6-digit|new code/i);
    expect(submitButton().disabled).toBe(true);
    await type(p.code, "abcde23");
    await submit();
    expect(tries()).toHaveLength(0);
  });

  it("the right code signs in, typed in small letters and without the dash", async () => {
    await atCode();
    await type(p.code, "abcde23456");
    expect(submitButton().disabled).toBe(false);
    await submit();
    expect(tries()[0]!.body).toMatchObject({ code: CODE });
    expect(p.signedIn()).toBe(true);
  });

  it.each([
    [400, "code_wrong", "That code isn't right for this number. Check both and try again."],
    [400, "code_used_up", "Someone else is already using that code. Each code works for one person."],
    [400, "code_expired", "That code has ended. Ask the person who invited you for a new one."],
    [429, "rate_limited", "Too many tries."],
  ])("%s %s: shows the reason, keeps what was typed and signs nobody in", async (status, code, message) => {
    verify = () => refusal(status, code, message);
    await atCode();
    await type(p.code, "ABCDE-23457");
    await submit();
    expect(page()).toContain(message);
    expect(page()).not.toMatch(/SMS|last text/);
    expect(document.querySelector<HTMLInputElement>(p.code)!.value).toBe("ABCDE-23457");
    expect(p.signedIn()).toBe(false);
  });
});

it("a cancelled tester's browser signs out on the next call, not when the token runs out", async () => {
  localStorage.setItem("tn.session.v1", JSON.stringify(session()));
  let call: () => Promise<unknown> = async () => undefined;
  function Probe() {
    const s = useSession();
    call = () => s.api.call("getMe");
    return <p>{s.state.status}</p>;
  }
  await mount(<SessionProvider><Probe /></SessionProvider>);
  expect(page()).toBe("signed-in");
  me = () => refusal(401, "session_ended", "You were signed out. Sign in again.");
  await act(async () => expect(call()).rejects.toMatchObject({ code: "session_ended" }));
  await settle();
  expect(page()).toBe("signed-out");
  expect(localStorage.getItem("tn.session.v1")).toBeNull();
});

it("the demo people's switch stops before sending its made-up digits, which would count as a wrong try", async () => {
  const api = { call: vi.fn(async () => ({ sent: true, codeKind: "invite" })) };
  await expect(signInAs("organiser", { api: api as never, signOut: async () => undefined, signedIn: vi.fn(), save: vi.fn() })).rejects.toThrow(VIEW_AS_CLOSED);
  expect(api.call).toHaveBeenCalledTimes(1);
  forgetDemoSession();
  await expect(loadDemoPlans("http://api.test", fakeFetch as typeof fetch)).rejects.toThrow(VIEW_AS_CLOSED);
  expect(tries()).toHaveLength(0);
});
