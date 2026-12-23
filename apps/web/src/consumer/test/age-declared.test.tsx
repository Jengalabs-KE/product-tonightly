// @vitest-environment jsdom
// The "I am 18 or older" tick reaches the account at sign-up, never without a tick; people who signed up
// before are asked on their plans, and only they see it. The API is a stub; all data is made up.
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
const { RequireSignIn } = await import("../session/RequireSignIn");
const Plan = () => <RequireSignIn askAge><p>the plan</p></RequireSignIn>;
// The pages load it on demand; read once here so no test waits for the file.
await import("../session/AgeAsk");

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
let failSaves: number;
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
      if (failSaves-- > 0) return reply({ error: { code: "internal", message: "Try again." } }, 500);
      account = { ...account, ...body };
      return reply(account);
    }
    return reply({ error: { code: "not_found", message: "No." } }, 404);
  }));
}

let root: Root | null = null;
let box: HTMLElement;
const waitFor = (f: () => void) => act(() => vi.waitFor(f));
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
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name);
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
  failSaves = 0;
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

describe("the 18 or older tick at sign-up", () => {
  it("Create account: the tick is on the account by the time the name is saved", async () => {
    await throughCode("create");
    await type("input[name=firstName]", "Amani");
    await submit();
    expect(account).toMatchObject({ firstName: "Amani", declared18Plus: true });
  });

  it("Create account with a failed save: the name step sends the tick again", async () => {
    failSaves = 1;
    await throughCode("create");
    expect(account.declared18Plus).toBe(false);
    await type("input[name=firstName]", "Amani");
    await submit();
    expect(account.declared18Plus).toBe(true);
  });

  it("Create account with a number that already has an account saves the tick too", async () => {
    account = user({ firstName: "Amani" });
    await throughCode("create");
    expect(account.declared18Plus).toBe(true);
  });

  it("a new number from Sign in: nothing is said for the person until they tick at the name step", async () => {
    await throughCode("signin");
    expect(sent).toEqual([]);
    await type("input[name=firstName]", "Amani");
    await submit();
    expect(sent).toEqual([]);
    await tick();
    await submit();
    expect(account).toMatchObject({ firstName: "Amani", declared18Plus: true });
  });

  it("someone who signs in with an account, with no tick shown, is never declared", async () => {
    account = user({ firstName: "Amani" });
    await throughCode("signin");
    expect(sent).toEqual([]);
    expect(account.declared18Plus).toBe(false);
  });

  it("back at the name step with old terms kept here but no 18+ answer on the account: the box is asked again", async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session()));
    localStorage.setItem("tonightly.terms.u-made-up", "{}");
    await mount(<SignIn />);
    expect(box.querySelector<HTMLInputElement>("[data-testid=terms] input")?.checked).toBe(false);
    await type("input[name=firstName]", "Amani");
    await submit();
    expect(sent).toEqual([]);
  });
});

describe("the ask for people who signed up before", () => {
  // Each test uses its own account: "Not now" is remembered per account.
  const open = async (id: string, over: Record<string, unknown> = {}) => {
    account = user({ id, firstName: "Amani", ...over });
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ ...account, declared18Plus: false })));
    await mount(<Plan />);
  };
  const ask = () => box.querySelector("[data-testid=age-ask]");

  it("asks the person who has not answered, and saves only a yes", async () => {
    await open("u-1");
    await waitFor(() => expect(ask()?.textContent).toContain("Are you 18 or older?"));
    expect(ask()!.textContent).toContain("Only you see this.");
    // True for someone who turned it off on purpose too, so it never says they have not answered.
    expect(ask()!.textContent).toContain("Your account doesn't say you're 18 or older.");
    expect(sent).toEqual([]);
    await click(button("I'm 18 or older"));
    expect(sent).toEqual([{ declared18Plus: true }]);
    expect(ask()).toBeNull();
  });

  it("Not now saves nothing and is quiet for the rest of the visit", async () => {
    await open("u-2");
    await waitFor(() => expect(ask()).toBeTruthy());
    await click(button("Not now"));
    expect(ask()).toBeNull();
    expect(sent).toEqual([]);
    await act(async () => root!.unmount());
    await mount(<Plan />);
    expect(ask()).toBeNull();
  });

  it("Not now from an earlier visit keeps it quiet for 30 days, then it asks again", async () => {
    const DAY = 86_400_000;
    localStorage.setItem("tonightly.age-later.u-5", String(Date.now() - 29 * DAY));
    await open("u-5");
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(ask()).toBeNull();
    await act(async () => root!.unmount());
    localStorage.setItem("tonightly.age-later.u-5", String(Date.now() - 31 * DAY));
    await mount(<Plan />);
    await waitFor(() => expect(ask()).toBeTruthy());
  });

  it("a failed save says so and keeps asking", async () => {
    await open("u-3");
    failSaves = 1;
    await waitFor(() => expect(ask()).toBeTruthy());
    await click(button("I'm 18 or older"));
    expect(ask()!.textContent).toContain("That didn't save. Try again.");
    expect(account.declared18Plus).toBe(false);
  });

  it("someone who answered on another device is not asked again", async () => {
    await open("u-4", { declared18Plus: true });
    await waitFor(() => expect(JSON.parse(localStorage.getItem(SESSION_KEY)!).user.declared18Plus).toBe(true));
    expect(ask()).toBeNull();
  });

  it("someone who has answered sees and fetches nothing", async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session(user({ firstName: "Amani", declared18Plus: true }))));
    await mount(<Plan />);
    expect(box.innerHTML).toBe("<p>the plan</p>");
    expect(gets).toBe(0);
  });
});
