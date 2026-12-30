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
const { AskAnswer, forgetVisitorAnswer } = await import("../../../app/(consumer)/ask/AskAnswer");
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
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => answer(new URL(url, "http://web.test").pathname.replace(/^.*?(?=\/(auth|me|plans|activity|seen|notifications|ask)\b)/, ""), init?.method ?? "GET")));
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

  it("nor does it when another call is refused while the sign-out is on its way", async () => {
    let signedOut!: (r: Response) => void;
    answer = (path, method) => (path === "/auth/sign-out" ? new Promise<Response>((r) => { signedOut = r; }) : server(path, method));
    await open("/me", <Probe />);
    let leaving!: Promise<void>;
    await act(async () => { leaving = ctx.signOut(); });
    await refusedCall();
    expect(signInOpened()).toEqual([]);
    await act(async () => { signedOut(json(200, { ok: true })); await leaving; });
    await settle();
    expect(status()).toBe("signed-out");
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(signInOpened()).toEqual([]);
    expect(signInEnded()).toBe(false);
    // The next sign-in is a new one: when the API ends that, sign-in opens again.
    answer = server;
    await act(async () => ctx.signedIn(session(5) as never));
    await refusedCall();
    expect(status()).toBe("signed-out");
    expect(signInOpened()).toHaveLength(1);
  });

  it("nor when the refused call was already being renewed as the person chose it", async () => {
    let renewal!: () => void;
    let signedOut!: (r: Response) => void;
    let leaving!: Promise<void>;
    answer = async (path, method) => {
      if (path === "/auth/refresh") await new Promise<void>((r) => { renewal = r; });
      return path === "/auth/sign-out" ? new Promise<Response>((r) => { signedOut = r; }) : server(path, method);
    };
    await open("/me", <Probe />);
    await refusedCall();
    await act(async () => { leaving = ctx.signOut(); });
    await act(async () => renewal());
    await settle();
    expect(signInOpened()).toEqual([]);
    await act(async () => { signedOut(json(200, { ok: true })); await leaving; });
    expect(status()).toBe("signed-out");
    expect(signInOpened()).toEqual([]);
  });

  it("an Ask answer is not asked for again while sign-in opens", async () => {
    forgetVisitorAnswer();
    const asked: string[] = [];
    answer = (path, method) => {
      if (path === "/ask") asked.push(method);
      return server(path, method);
    };
    await open("/ask?q=rooftop", <AskAnswer text="rooftop" />);
    expect(signInOpened()).toHaveLength(1);
    // The answer about Tilly could not be read any more, so the question had not gone out.
    expect(asked).toHaveLength(0);
    // Back on Ask without signing in, it goes out once the person chooses to ask as a visitor, and says yes as one.
    await act(async () => root!.render(<ConsumerLayout><p>sign-in</p></ConsumerLayout>));
    await act(async () => root!.render(<ConsumerLayout><AskAnswer text="rooftop" /></ConsumerLayout>));
    await settle();
    expect(asked).toHaveLength(0);
    for (const label of ["Ask without signing in", "Allow and ask"]) {
      await act(async () => [...document.querySelectorAll("button")].find((b) => b.textContent === label)!.click());
      await settle();
    }
    expect(asked).toHaveLength(1);
  });
});

describe("a sign-in that ends during sign-up leaves nothing for the next person", () => {
  const $ = <T extends Element>(q: string) => document.querySelector<T>(q);
  const at = () => $("[data-step]")?.getAttribute("data-step");
  const picked = () => [...document.querySelectorAll('[aria-pressed="true"], input:checked')].map((e) => e.textContent || "ticked");
  const tap = async (label: string) => {
    const b = [...document.querySelectorAll("button")].find((x) => x.textContent === label);
    if (!b) throw new Error(`no "${label}" at ${at()}`);
    await act(async () => b.click());
    await settle();
  };
  const type = (name: string, value: string) => act(async () => {
    const i = $<HTMLInputElement>(`input[name="${name}"]`)!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(i, value);
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const tick = () => act(async () => $<HTMLInputElement>('input[type="checkbox"]')!.click());

  let person: { id: string; firstName: string | null };
  let sent: { path: string; who: string; body: unknown }[];
  /** Both people are new, so the API says so, and that it has no record of the terms. */
  const working: Answer = (path) =>
    path === "/auth/otp/start" ? json(202, { resendAfterSeconds: 30, codeKind: "sms" })
    : path === "/auth/otp/verify" ? json(200, { ...session(person.id === "u-one" ? 1 : 2), isNewAccount: true, askTerms: true, user: { ...session(1).user, ...person } })
    : path === "/me" ? json(200, { ...session(1).user, ...person, firstName: person.id })
    : json(200, {});

  const steps = ["name", "taste", "needs", "food-consent", "done"] as const;
  /** From the phone number to `stop`, with an answer picked on every step on the way. */
  async function signUp(phone: string, stop: (typeof steps)[number]) {
    await type("phone", phone);
    await tap("Send code");
    await type("code", "123456");
    await tap("Sign in");
    expect(at()).toBe("name");
    await type("firstName", "Made-up");
    await tick();
    if (stop === "name") return;
    await tap("Next");
    for (const l of ["Choma", "KSh 4,000+", "Karen", "Personalise for me"]) await tap(l);
    if (stop === "taste") return;
    await tap("Next");
    await tap("Halal");
    await tick();
    if (stop === "food-consent") return;
    await tap("Save");
    expect(picked()).toEqual(["Halal"]);
    if (stop === "done") await tap("Done");
    expect(at()).toBe(stop);
  }
  const ends: [string, () => Promise<void>][] = [
    ["the API ends it", async () => { answer = endedElsewhere; await refusedCall(); }],
    ["another tab signs out", async () => {
      localStorage.removeItem(KEY);
      await act(async () => { window.dispatchEvent(new StorageEvent("storage", { key: KEY })); });
    }],
  ];

  beforeEach(() => {
    localStorage.clear();
    sent = [];
    answer = working;
    person = { id: "u-one", firstName: null };
    const stub = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      sent.push({ path: new URL(url, "http://web.test").pathname, who: new Headers(init?.headers).get("authorization") ?? "", body: init?.body ? JSON.parse(String(init.body)) : null });
      return stub(url, init);
    }));
  });

  describe.each(ends)("%s", (_how, end) => {
    it.each(steps)("at the %s step", async (stop) => {
      await open("/sign-in", <><Probe /><SignIn /></>);
      await signUp("0700000001", stop);
      await end();
      await settle();
      expect(status()).toBe("signed-out");
      expect(at()).toBe("phone");
      expect($<HTMLInputElement>('input[name="phone"]')!.value).toBe("");

      // The next person, on the same page without a reload, meets every step empty.
      answer = working;
      person = { id: "u-two", firstName: null };
      sent = [];
      await type("phone", "0700000002");
      await tap("Send code");
      expect($<HTMLInputElement>('input[name="code"]')!.value).toBe("");
      await type("code", "123456");
      await tap("Sign in");
      expect($<HTMLInputElement>('input[name="firstName"]')!.value).toBe("");
      expect(picked()).toEqual([]);
      await type("firstName", "Other");
      await tick();
      await tap("Next");
      expect(at()).toBe("taste");
      expect(picked()).toEqual([]);
      await tap("Next");
      expect(at()).toBe("needs");
      expect(picked()).toEqual([]);
      expect(document.body.textContent).not.toContain("Saved only to filter places");
      // They are asked for their own food consent, with its box unticked.
      await tap("Vegetarian");
      expect(at()).toBe("food-consent");
      expect(picked()).toEqual([]);
      await tap("Skip");
      await tap("Done");
      expect(at()).toBe("done");
      const mine = sent.filter((x) => /\/me\/(taste|sensitive|consents)$/.test(x.path) && x.body !== null);
      expect(mine.map((x) => x.body)).toEqual([expect.objectContaining({ type: "sensitive_profile", granted: false })]);
    });
  });

  it("the usual spend and areas kept in this browser go too", async () => {
    await open("/sign-in", <><Probe /><SignIn /></>);
    await signUp("0700000001", "needs");
    expect(localStorage.getItem("tonightly.web.answers")).toContain("Karen");
    answer = endedElsewhere;
    await refusedCall();
    expect(localStorage.getItem("tonightly.web.answers")).toBeNull();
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
