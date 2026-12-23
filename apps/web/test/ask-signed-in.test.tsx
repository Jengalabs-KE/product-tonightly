// @vitest-environment jsdom
// The web Ask is asked as the person who is signed in, so their own limit and their saved needs count.
// The page is mounted with the real session provider. The network is a fixture; all data is made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API_URL } from "../src/consumer/lib/config";
import { GRILL, RUN_ID, answerOf, ndjson, streamLines } from "./ask-fixture";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => {
  const router = { push, replace: vi.fn() };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(), usePathname: () => "/ask" };
});
vi.mock("@/src/consumer/components/PlaceActions", () => ({ SaveButton: () => null, ReportProblem: () => null }));

const { SessionProvider } = await import("../src/consumer/session/SessionProvider");
const { default: AskPage } = await import("../app/(consumer)/ask/page");
const { forgetVisitorAnswer } = await import("../app/(consumer)/ask/AskAnswer");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = "tn.session.v1";
const session = (over: Record<string, unknown> = {}) => ({
  accessToken: "made-up-access",
  refreshToken: "made-up-refresh",
  expiresAt: new Date(Date.now() + 900_000).toISOString(),
  sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
  user: { id: "u-made-up", kind: "member", firstName: "Amani", deleteAt: null },
  ...over,
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const LIMIT = { runId: RUN_ID, kind: "rate_limited", message: "That's today's Asks used." };

let asks: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
let replyAsk: () => Response;
let replyRefresh: () => Response;
let root: Root | null = null;
let box: HTMLElement;

const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
async function open(q = "grill tonight") {
  const page = await AskPage({ searchParams: Promise.resolve({ q }) });
  root = createRoot(box);
  await act(async () => root!.render(<SessionProvider>{page}</SessionProvider>));
  await settle();
}
async function close() {
  if (root) await act(async () => root!.unmount());
  root = null;
}

beforeEach(() => {
  localStorage.clear();
  forgetVisitorAnswer();
  push.mockClear();
  asks = [];
  replyAsk = () => ndjson(streamLines(answerOf([GRILL])));
  replyRefresh = () => json(401, { error: { code: "session_ended", message: "Sign in again." } });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname;
    if (path === "/ask") {
      asks.push({ url, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
      return replyAsk();
    }
    return path === "/auth/refresh" ? replyRefresh() : json(404, { error: { code: "not_found", message: "No." } });
  }));
  box = document.createElement("div");
  document.body.append(box);
});
afterEach(async () => {
  await close();
  box.remove();
  vi.unstubAllGlobals();
});

describe("signed in", () => {
  beforeEach(() => localStorage.setItem(KEY, JSON.stringify(session())));

  it("sends the sign-in and the device number, once, and shows the answer", async () => {
    await open();
    expect(asks).toHaveLength(1);
    expect(asks[0]!.url).toBe(`${API_URL}/ask`);
    expect(asks[0]!.headers.get("authorization")).toBe("Bearer made-up-access");
    expect(asks[0]!.headers.get("x-device-id")).toMatch(/^web-/);
    expect(asks[0]!.body).toMatchObject({ text: "grill tonight", mode: "text", channel: "web" });
    expect(box.textContent).toContain("Test Grill");
  });

  it("offers no sign-in or new account at the limit", async () => {
    replyAsk = () => ndjson(streamLines(LIMIT));
    await open();
    expect(box.querySelector('[data-testid="tilly-limit"]')).not.toBeNull();
    expect(box.querySelector('[data-testid="limit-get-plus"]')).not.toBeNull();
    expect(box.innerHTML).not.toContain("/sign-in");
    expect(box.textContent).not.toMatch(/sign in|create a free account/i);
  });

  it("offers a signed-in web guest neither a sign-in nor Plus, which is for members", async () => {
    localStorage.setItem(KEY, JSON.stringify(session({ user: { ...session().user, kind: "guest" } })));
    replyAsk = () => ndjson(streamLines(LIMIT));
    await open();
    expect(box.querySelector('[data-testid="tilly-limit"]')).not.toBeNull();
    expect(box.querySelector('[data-testid="limit-get-plus"]')).toBeNull();
    expect(box.innerHTML).not.toContain("/sign-in");
  });

  it("asks again when the page is opened again, so a changed need is used", async () => {
    await open();
    await close();
    await open();
    expect(asks).toHaveLength(2);
  });

  it("says so when the API no longer takes the sign-in, and never asks again as a visitor", async () => {
    replyAsk = () => json(401, { error: { code: "session_ended", message: "You were signed out." } });
    await open();
    expect(asks).toHaveLength(1);
    expect(box.textContent).toContain("Your sign-in has ended");
    expect(box.querySelectorAll("article")).toHaveLength(0);
    const again = [...box.querySelectorAll("button")].find((b) => b.textContent === "Sign in again")!;
    await act(async () => again.click());
    await settle();
    // The dead session is dropped first, or the sign-in page would send them straight back here.
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(push).toHaveBeenCalledWith("/sign-in?next=%2Fask%3Fq%3Dgrill%2520tonight");
    expect(asks).toHaveLength(1);
  });

  it("does the same when an old sign-in cannot be renewed", async () => {
    localStorage.setItem(KEY, JSON.stringify(session({ expiresAt: new Date(Date.now() - 1000).toISOString() })));
    await open();
    expect(asks).toHaveLength(0);
    expect(box.textContent).toContain("Your sign-in has ended");
  });

  it("renews an old sign-in first, then asks once with the new one", async () => {
    localStorage.setItem(KEY, JSON.stringify(session({ expiresAt: new Date(Date.now() - 1000).toISOString() })));
    replyRefresh = () => json(200, session({ accessToken: "made-up-new", refreshToken: "made-up-new-refresh" }));
    await open();
    expect(asks.map((a) => a.headers.get("authorization"))).toEqual(["Bearer made-up-new"]);
    expect(box.textContent).toContain("Test Grill");
  });
});

describe("a visitor", () => {
  it("sends the device number and no sign-in", async () => {
    await open();
    expect(asks).toHaveLength(1);
    expect(asks[0]!.headers.get("authorization")).toBeNull();
    expect(asks[0]!.headers.get("x-device-id")).toBe(localStorage.getItem("tn.device.v1"));
    expect(box.textContent).toContain("Test Grill");
  });

  it("is offered an account at the limit", async () => {
    replyAsk = () => ndjson(streamLines(LIMIT));
    await open();
    expect(box.querySelector('[data-testid="limit-sign-in"]')).not.toBeNull();
  });

  it("keeps the answer when they come back to the page, but not once they sign in", async () => {
    await open();
    await close();
    await open();
    expect(asks).toHaveLength(1);
    expect(box.textContent).toContain("Test Grill");
    await close();
    localStorage.setItem(KEY, JSON.stringify(session()));
    await open();
    expect(asks).toHaveLength(2);
    expect(asks[1]!.headers.get("authorization")).toBe("Bearer made-up-access");
  });
});
