// @vitest-environment jsdom
// A browser that blocks site storage has no number of its own. It must send none, in the body or the header:
// one fixed text for all of them would put every such browser under one shared sign-in limit. The API then
// counts the address, as it does for everyone. Real pages and sessions; the network is a fixture, data is made up.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn() };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(), usePathname: () => "/sign-in" };
});

const { SessionProvider, deviceId } = await import("../src/consumer/session/SessionProvider");
const { SignIn } = await import("../src/consumer/session/SignIn");
const venue = await import("../app/(venue)/_lib/session");
const { SignIn: VenueSignIn } = await import("../app/(venue)/_components/SignIn");
const { composeCalls } = await import("../app/(consumer)/takes/_lib/compose");
const { didYouGoCalls } = await import("../app/(consumer)/takes/_lib/takes");
const { noticeCalls } = await import("../src/consumer/activity/model");
const { joinPlan } = await import("../src/consumer/plan/joinPlan");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Sent = { path: string; headers: Headers; body: Record<string, unknown> };
let sent: Sent[] = [];
let root: Root;
let box: HTMLElement;

const blockStorage = () => vi.stubGlobal("localStorage", new Proxy({}, { get: () => { throw new DOMException("blocked", "SecurityError"); } }));
/** Reading works and keeping does not, as in some private windows. */
const refuseWrites = () => vi.stubGlobal("localStorage", { getItem: () => null, removeItem: () => undefined, setItem: () => { throw new DOMException("full", "QuotaExceededError"); } });

const until = async (ok: () => unknown) => {
  for (let i = 0; i < 400 && !ok(); i++) await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
  expect(ok()).toBeTruthy();
};
const type = (el: HTMLInputElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
});
const submit = () => act(async () => { box.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
const to = (path: string) => sent.find((s) => s.path === path);

/** Asks for a code and types it, as a person would. */
async function signInOn(page: ReactNode) {
  await act(async () => root.render(page));
  await until(() => box.querySelector("form input"));
  await type(box.querySelector<HTMLInputElement>('form input:not([type="checkbox"])')!, "0712 000 000");
  await submit();
  await until(() => box.querySelector('input[autocomplete="one-time-code"]'));
  await type(box.querySelector<HTMLInputElement>('input[autocomplete="one-time-code"]')!, "123456");
  if (!to("/auth/otp/verify")) await submit();
  await until(() => to("/auth/otp/verify"));
  return [to("/auth/otp/start")!, to("/auth/otp/verify")!];
}

beforeEach(() => {
  localStorage.clear();
  sent = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname;
    sent.push({ path, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body ?? "{}")) });
    return path === "/auth/otp/start"
      ? new Response(JSON.stringify({ sent: true, expiresInSeconds: 300, resendAfterSeconds: 30 }), { status: 200 })
      : new Response(JSON.stringify({ error: { code: "code_wrong", message: "No." } }), { status: 400 });
  }));
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
  vi.unstubAllGlobals();
});

describe.each([
  ["the consumer sign-in", () => <SessionProvider><SignIn /></SessionProvider>, () => deviceId()],
  ["the venue sign-in", () => <venue.VenueSessionProvider mockOn={false} claimsOpen><VenueSignIn title="T" intro="I" /></venue.VenueSessionProvider>, () => venue.deviceId()],
])("%s", (_name, page, id) => {
  it.each([["blocks storage", blockStorage], ["cannot keep anything", refuseWrites]])("sends no device number when the browser %s", async (_how, block) => {
    block();
    for (const s of await signInOn(page())) {
      expect(s.body).not.toHaveProperty("deviceId");
      expect(s.headers.has("x-device-id")).toBe(false);
    }
  });

  it("sends this browser's own number, the same each time, when storage works", async () => {
    const own = id();
    expect(own).toMatch(/^web-/);
    for (const s of await signInOn(page())) {
      expect(s.body.deviceId).toBe(own);
      expect(s.headers.get("x-device-id")).toBe(own);
    }
  });
});

describe("the calls outside the shared client", () => {
  const token = async () => "made-up-access";
  it.each([
    ["a Take", (d?: string) => composeCalls("http://api.test", token, d).criteria("place" as never)],
    ["Did you go", (d?: string) => didYouGoCalls("http://api.test", token, d).get()],
    ["a notice", (d?: string) => noticeCalls("http://api.test", token, d).list()],
  ])("%s: no number, no header; a number is sent as it is", async (_name, call) => {
    await call(undefined).catch(() => undefined);
    await call("web-made-up").catch(() => undefined);
    expect(sent.map((s) => s.headers.get("x-device-id"))).toEqual([null, "web-made-up"]);
  });
});

describe("joining a plan as yourself, through this site", () => {
  const join = () => joinPlan(async () => "made-up-access", { linkCode: "FRIDINNER" }).catch(() => undefined);
  beforeEach(() => vi.stubGlobal("fetch", vi.fn(async (path: string, init?: RequestInit) => {
    sent.push({ path, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body ?? "{}")) });
    return Response.json({ planId: "p-made-up", joinApproved: true, state: "in" });
  })));

  it.each([["blocks storage", blockStorage], ["cannot keep anything", refuseWrites]])("no header when the browser %s, and the join still goes", async (_how, block) => {
    block();
    await expect(join()).resolves.toMatchObject({ planId: "p-made-up" });
    expect(sent.map((s) => [s.path, s.headers.has("x-device-id")])).toEqual([["/guest-api/join", false]]);
  });

  it("this browser's own number when storage works", async () => {
    await join();
    expect(sent[0]!.headers.get("x-device-id")).toBe(deviceId());
  });
});
