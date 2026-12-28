// @vitest-environment jsdom
// Nobody is asked their age: not at sign-up, not on a plan. An account that never said an age works like any
// other. Someone can say they are under 18 themselves, in Me. The API is a stub; all data is made up.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ search: "", path: "/plans" }));
vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn() };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(nav.search), usePathname: () => nav.path };
});

const { SessionProvider } = await import("../session/SessionProvider");
const { SignIn } = await import("../session/SignIn");
const { TERMS_VERSION } = await import("../session/onboarding");
const { RequireSignIn } = await import("../session/RequireSignIn");
const Plan = () => <RequireSignIn><p>the plan</p></RequireSignIn>;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SESSION_KEY = "tn.session.v1";
const user = (over: Record<string, unknown> = {}) => ({ id: "u-made-up", kind: "member", firstName: null, declared18Plus: false, deleteAt: null, ...over });
const session = (u = user()) => ({
  accessToken: "made-up-access",
  refreshToken: "made-up-refresh",
  expiresAt: new Date(Date.now() + 900_000).toISOString(),
  sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
  user: u,
});

/** The made-up account the stub API keeps, and every change sent to it. */
let account: ReturnType<typeof user>;
let sent: Record<string, unknown>[];
let gets: number;
function stubFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${new URL(url, "http://web.test").pathname}`;
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    const reply = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
    if (key === "POST /auth/otp/start") return reply({ resendAfterSeconds: 30, expiresInSeconds: 300 });
    if (key === "POST /auth/otp/verify") return reply({ ...session(account), isNewAccount: !account.firstName });
    if (key === "GET /me") {
      gets++;
      return reply(account);
    }
    if (key === "PATCH /me") {
      sent.push(body);
      account = { ...account, ...body };
      return reply(account);
    }
    return reply({ error: { code: "not_found", message: "No." } }, 404);
  }));
}

let root: Root | null = null;
let box: HTMLElement;
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); });
async function mount(node: ReactElement) {
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root!.render(<SessionProvider>{node}</SessionProvider>));
  await settle();
}
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => (el as HTMLElement).click());
  await settle();
};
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
const tick = () => click(box.querySelector("[data-testid=terms] input"));
async function throughCode(mode: "create" | "signin") {
  nav.search = mode === "create" ? "mode=create" : "";
  await mount(<SignIn />);
  if (mode === "create") await tick();
  await type("input[name=phone]", "0700 000 000");
  await submit();
  await type("input[name=code]", "123456");
  await submit();
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  localStorage.clear();
  account = user();
  sent = [];
  gets = 0;
  stubFetch();
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** Any question or statement about the person's own age. */
const AGE = /\b18\b|\bolder\b|\bhow old\b|\byour age\b|\bbirth/i;

describe("sign-up asks no age", () => {
  it("Create account: the box is the terms only, and no age goes to the account", async () => {
    nav.search = "mode=create";
    await mount(<SignIn />);
    expect(box.querySelector("[data-testid=terms]")?.textContent?.trim()).toBe("I agree to the terms of use.");
    expect(box.textContent).not.toMatch(AGE);
    await act(async () => root!.unmount());
    document.body.innerHTML = "";
    await throughCode("create");
    expect(sent).toEqual([]);
    expect(box.textContent).not.toMatch(AGE);
    await type("input[name=firstName]", "Amani");
    await submit();
    expect(sent).toEqual([{ firstName: "Amani" }]);
  });

  it("a new number from Sign in: the name step asks for the terms, not an age", async () => {
    await throughCode("signin");
    await type("input[name=firstName]", "Amani");
    expect(box.querySelector("[data-testid=terms]")?.textContent?.trim()).toBe("I agree to the terms of use.");
    expect(box.textContent).not.toMatch(AGE);
    await submit();
    expect(sent).toEqual([]);
    await tick();
    await submit();
    expect(sent).toEqual([{ firstName: "Amani" }]);
  });

  it("back at the name step with the terms accepted: no age on the account is not a reason to ask again", async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session()));
    localStorage.setItem("tonightly.terms.u-made-up", JSON.stringify({ version: TERMS_VERSION, acceptedAt: "2026-12-01T09:00:00.000Z", sent: true }));
    await mount(<SignIn />);
    expect(box.querySelector("[data-testid=terms]")).toBeNull();
    await type("input[name=firstName]", "Amani");
    await submit();
    expect(sent).toEqual([{ firstName: "Amani" }]);
  });
});

describe("a plan asks no age", () => {
  it("an account with no age answer sees its plan and nothing else, and nothing is fetched for it", async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session(user({ firstName: "Amani" }))));
    await mount(<Plan />);
    expect(box.innerHTML).toBe("<p>the plan</p>");
    expect(gets).toBe(0);
    expect(sent).toEqual([]);
  });
});
