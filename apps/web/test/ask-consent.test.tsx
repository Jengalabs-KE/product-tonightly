// @vitest-environment jsdom
// The website asks before a question goes to Tilly (docs/legal/07, C-AI). Every way in is walked with the real pages, form
// and session; the network is a fixture that notes every call. All people, questions and answers are made up.
import { StrictMode, act, useEffect, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GRILL, answerOf, ndjson, streamLines } from "./ask-fixture";

const nav = vi.hoisted(() => ({ go: (_to: string): void => undefined }));
vi.mock("next/navigation", () => {
  const router = { push: (to: string) => nav.go(to), replace: (to: string) => nav.go(to) };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(window.location.search), usePathname: () => window.location.pathname };
});
vi.mock("@/src/consumer/components/PlaceActions", () => ({ SaveButton: () => null, ReportProblem: () => null }));

const { SessionProvider, useSession } = await import("../src/consumer/session/SessionProvider");
const { SignInOver } = await import("../src/consumer/session/SignInOver");
const { TopBar } = await import("../src/consumer/components/Nav");
const { AskForm } = await import("../src/consumer/components/AskForm");
const { useAnswers } = await import("../app/(consumer)/me/privacy/_parts/useAnswers");
const { default: AskPage } = await import("../app/(consumer)/ask/page");
const { forgetVisitorAnswer } = await import("../app/(consumer)/ask/AskAnswer");
const { C_AI } = await import("../src/consumer/me/consentFlow");
const { ASK_EXAMPLES } = await import("../src/consumer/lib/ask");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = "tn.session.v1";
const Q = "quiet dinner in Westlands";
const ME = "u-made-up";
const session = (id = ME, ms = 900_000) => ({
  accessToken: `access-${id}`, refreshToken: `refresh-${id}`,
  expiresAt: new Date(Date.now() + ms).toISOString(), sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
  user: { id, kind: "member", firstName: "Amani", deleteAt: null },
});
const signedIn = (id = ME, ms?: number) => localStorage.setItem(KEY, JSON.stringify(session(id, ms)));
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const row = (granted: boolean, wordingVersion = "c-ai-1", at = "2026-12-01T08:00:00Z", surface = "ios.ask") => ({ type: "ai_assistant", granted, wordingVersion, surface, at });
const over = () => json(401, { error: { code: "session_ended", message: "You were signed out." } });
const down = () => json(503, { error: { code: "unavailable", message: "Try later." } });

type Call = { path: string; url: string; auth: string | null; body: Record<string, unknown> | null; headers: string };
let calls: Call[];
/** What the account holds, on the phone and here. */
let rows: ReturnType<typeof row>[];
let reply: Partial<Record<string, (c: Call) => Response | Promise<Response>>>;
let root: Root | null = null;
let box: HTMLElement;

const asks = () => calls.filter((c) => c.path === "/ask");
const saved = () => calls.filter((c) => c.path === "/me/consents" && c.body).map((c) => c.body);
const card = () => box.querySelector('[data-testid="ask-ai_assistant"]');
const choice = () => box.querySelector('[data-testid="ask-signed-out"]');
const button = (label: string) => [...box.querySelectorAll("button")].find((b) => b.textContent === label)!;
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
async function until(is: () => unknown) {
  const end = performance.now() + 4_000;
  while (!is()) {
    if (performance.now() > end) throw new Error(`Still not so: ${is}\n${box.textContent}`);
    await settle();
  }
  await settle();
}
const press = async (label: string) => { await act(async () => button(label).click()); await settle(); };

/** The site: the page of the address, drawn again when the router changes it. */
function Site() {
  const [page, setPage] = useState<ReactNode>(null);
  useEffect(() => {
    const load = async () => {
      const sp = Object.fromEntries(new URL(window.location.href).searchParams);
      setPage(window.location.pathname === "/ask" ? await AskPage({ searchParams: Promise.resolve(sp) }) : <p>{window.location.pathname}</p>);
    };
    nav.go = (to) => {
      window.history.pushState(null, "", to);
      void load();
    };
    void load();
  }, []);
  return <SessionProvider><SignInOver /><TopBar ask={<AskForm id="top-ask" />} />{page}</SessionProvider>;
}
async function draw(strict = false) {
  root = createRoot(box);
  await act(async () => root!.render(strict ? <StrictMode><Site /></StrictMode> : <Site />));
  await settle();
}
/** Another address inside the app, or (`fresh`) a page load. */
async function go(to: string, fresh = false) {
  if (fresh) await close();
  if (root) await act(async () => nav.go(to));
  else window.history.pushState(null, "", to);
  if (!root) await draw();
  await settle();
}
async function close() {
  if (root) await act(async () => root!.unmount());
  root = null;
}
async function type(field: string, words: string) {
  const i = box.querySelector<HTMLInputElement>(`#${field}`)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(i, words);
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => i.form!.requestSubmit());
  await settle();
}
const fromOtherTab = (key: string, newValue: string | null) => act(async () => {
  if (newValue === null) localStorage.removeItem(key);
  else localStorage.setItem(key, newValue);
  window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
});
/** The question waits: nothing of it went anywhere, and it stands in no address. */
function expectHeld(words = Q) {
  expect(asks()).toEqual([]);
  expect(calls.map((c) => c.url + c.headers + JSON.stringify(c.body)).join("\n")).not.toMatch(new RegExp(words.split(" ")[0]!, "i"));
  expect(decodeURIComponent(window.location.href)).not.toContain(words.split(" ")[0]);
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  forgetVisitorAnswer();
  calls = [];
  rows = [];
  reply = {};
  window.history.replaceState(null, "", "/ask");
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, "http://web.test").pathname;
    const headers = new Headers(init?.headers);
    const c: Call = { path, url, auth: headers.get("authorization"), body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null, headers: JSON.stringify([...headers]) };
    calls.push(c);
    const own = reply[`${c.body ? "POST" : "GET"} ${path}`] ?? reply[path];
    if (own) return own(c);
    if (path === "/ask") return ndjson(streamLines(answerOf([GRILL])));
    if (path === "/me/consents") {
      if (!c.body) return json(200, { consents: rows });
      rows = [...rows, { ...(c.body as ReturnType<typeof row>), at: new Date().toISOString() }];
      return json(201, { consent: rows.at(-1) });
    }
    // A real answer never comes before the page has taken a link's words out of the address.
    while (path === "/auth/refresh" && window.location.search.includes("q=")) await new Promise((r) => setTimeout(r, 1));
    return path === "/auth/refresh" ? over() : json(200, { ok: true });
  }));
  box = document.body.appendChild(document.createElement("div"));
});
afterEach(async () => {
  await close();
  box.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the card", () => {
  it("has the words of C-AI v1, whole, as the legal text and the phone have them, and two equal buttons", async () => {
    await go("/ask?q=quiet");
    const flat = (t: string) => t.replace(/\*\*/g, "").replace(/\s+/g, " ");
    const legal = flat(readFileSync(resolve(__dirname, "../../../docs/legal/07-consent-wording.md"), "utf8"));
    const phone = readFileSync(resolve(__dirname, "../../mobile/src/features/ask/aiConsent.ts"), "utf8");
    expect(card()!.textContent).toBe(C_AI.title + C_AI.body + C_AI.yes + C_AI.no);
    for (const part of [card()!.querySelector("h2")!, card()!.querySelector("p")!, ...card()!.querySelectorAll("button")]) {
      expect(legal).toContain(part.textContent);
      expect(phone).toContain(JSON.stringify(part.textContent));
    }
    const [yes, no] = [...card()!.querySelectorAll("button")];
    expect(no!.className).toBe(yes!.className);
    // The focus is on the title, so a key pressed too early is no answer.
    expect(document.activeElement).toBe(card()!.querySelector("h2"));
  });
});

/** Every way a question comes to the Ask page. Each ends with the question on it. */
const WAYS: Array<[string, () => Promise<void>]> = [
  ["the field on the Ask page", async () => { await go("/ask"); await type("ask-page", Q); }],
  ["the field in the bar", async () => { await go("/explore"); await type("top-ask", Q); }],
  ["a link that brings its words", () => go(`/ask?q=${encodeURIComponent(Q)}`, true)],
  ["the field under an earlier question", async () => { await go("/ask"); await type("ask-page", "something else"); calls = []; await type("ask-again", Q); }],
  ["a reload", async () => { await go("/ask"); await type("ask-page", Q); await go(window.location.pathname + window.location.search, true); }],
  ["the back button", async () => {
    await go("/ask");
    await type("ask-page", Q);
    const at = window.location.pathname + window.location.search;
    await go("/explore");
    await go(at);
  }],
];

describe.each([["signed in", true], ["a visitor", false]])("%s, no answer yet", (_who, member) => {
  beforeEach(() => { if (member) signedIn(); });

  it.each(WAYS)("%s: the question waits; a yes sends it once", async (_way, come) => {
    await come();
    await until(card);
    expectHeld();
    await press("Allow and ask");
    await until(() => box.textContent!.includes("Test Grill"));
    expect(asks().map((c) => [c.body!.text, c.auth])).toEqual([[Q, member ? `Bearer access-${ME}` : null]]);
    expect(card()).toBeNull();
    // Recorded where the phone records it, with the version; a visitor's stays in this browser.
    expect(saved()).toEqual(member ? [{ type: "ai_assistant", granted: true, wordingVersion: "c-ai-1", surface: "web.ask" }] : []);
    // The next one is not asked about.
    await type("ask-again", "brunch");
    await until(() => asks().length === 2);
    expect(card()).toBeNull();
  });

  it.each(WAYS)("%s: a no drops it and says what still works", async (_way, come) => {
    await come();
    await until(card);
    await press("Not now");
    expect(card()).toBeNull();
    expect(box.textContent).toContain(C_AI.ifNo);
    expect(box.querySelector<HTMLInputElement>("#ask-again")!.value).toBe("");
    expect(saved()).toEqual(member ? [{ type: "ai_assistant", granted: false, wordingVersion: "c-ai-1", surface: "web.ask" }] : []);
    calls = calls.filter((c) => c.path !== "/me/consents");
    expectHeld();
    // Also after a reload: it is gone from the tab.
    await go(window.location.pathname + window.location.search, true);
    expectHeld();
    expect(box.innerHTML).not.toContain(Q);
    // Asked again by the person: the card again, as on the phone.
    await type("ask-page", Q);
    await until(card);
    expectHeld();
  });

  it("an example: its number stands in the address, and it waits too", async () => {
    await go("/ask?eg=1", true);
    await until(card);
    expectHeld(ASK_EXAMPLES[1]);
    await press("Allow and ask");
    await until(() => asks().length);
    expect(asks()[0]!.body!.text).toBe(ASK_EXAMPLES[1]);
  });

  it("leaving the card is no yes", async () => {
    await go("/ask");
    await type("ask-page", Q);
    await until(card);
    await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    await go("/explore");
    expectHeld();
    expect(saved()).toEqual([]);
  });

  it("a second try after an error reads the answer again", async () => {
    if (member) rows = [row(true)];
    else localStorage.setItem("tonightly.ask.visitor", "yes:c-ai-1");
    reply["/ask"] = down;
    await go("/ask");
    await type("ask-page", Q);
    await until(() => box.textContent!.includes("Tilly can't answer right now"));
    if (member) rows = [...rows, row(false, "c-ai-1", "2026-12-02T08:00:00Z")];
    else localStorage.setItem("tonightly.ask.visitor", "no");
    calls = [];
    await type("ask-again", Q);
    await until(card);
    expectHeld();
  });

  it("two tabs: each question waits, and a yes sends the one it was given for", async () => {
    await go("/ask");
    await type("ask-page", Q);
    await until(card);
    // The other tab holds its own questions: this one's number means nothing there.
    const at = window.location.pathname + window.location.search;
    const mine = sessionStorage.getItem("tonightly.ask.held")!;
    sessionStorage.clear();
    await go(at, true);
    expect(box.querySelector("#ask-page")).not.toBeNull();
    await type("ask-page", "brunch");
    await until(card);
    await press("Allow and ask");
    await until(() => asks().length);
    sessionStorage.setItem("tonightly.ask.held", mine);
    expect(asks().map((c) => c.body!.text)).toEqual(["brunch"]);
  });

  it("React's double start in development sends and records once", async () => {
    window.history.pushState(null, "", `/ask?q=${encodeURIComponent(Q)}`);
    await draw(true);
    await until(card);
    await press("Allow and ask");
    await until(() => box.textContent!.includes("Test Grill"));
    expect(asks()).toHaveLength(1);
    expect(saved()).toHaveLength(member ? 1 : 0);
  });
});

describe("one answer for the person", () => {
  beforeEach(() => signedIn());

  it("a yes given on the phone: no card", async () => {
    rows = [row(false, "c-ai-1", "2026-11-01T08:00:00Z"), row(true)];
    await go(`/ask?q=${Q}`);
    await until(() => asks().length);
    expect(card()).toBeNull();
    expect(saved()).toEqual([]);
  });

  it.each([["a no given on the phone", [row(true, "c-ai-1", "2026-11-01T08:00:00Z"), row(false)]], ["a yes to older words", [row(true, "c-ai-0")]]])("%s: the card", async (_what, held) => {
    rows = held;
    await go(`/ask?q=${Q}`);
    await until(card);
    expectHeld();
  });

  it("taken back on the phone between two questions: the second waits, in a page that stayed open", async () => {
    rows = [row(true)];
    await go(`/ask?q=${Q}`);
    await until(() => asks().length);
    rows = [...rows, row(false, "c-ai-1", "2026-12-02T08:00:00Z")];
    calls = [];
    await type("ask-again", "brunch");
    await until(card);
    expectHeld("brunch");
  });

  /** Privacy and consents in another tab, of the same browser. */
  async function turnOffIn(tab: HTMLElement) {
    const seen = vi.fn<(r: ReturnType<typeof useAnswers>["record"]) => void>();
    const Grab = () => { seen(useAnswers().record); return null; };
    const other = createRoot(tab);
    await act(async () => other.render(<SessionProvider><Grab /></SessionProvider>));
    await settle();
    await act(async () => { await seen.mock.lastCall![0]({ type: "ai_assistant", granted: false, wordingVersion: "c-ai-1", surface: "web.privacy" }); });
    await act(async () => other.unmount());
  }

  it("turned off in Privacy: open tabs are told at the tap, before the save is through", async () => {
    let atSave: string | null = null;
    reply["POST /me/consents"] = () => { atSave = localStorage.getItem("tn.tilly-off"); return json(201, { consent: row(false) }); };
    await turnOffIn(document.createElement("div"));
    expect(atSave).toBe(ME);
    // Saved: the account has it, so nothing stays here.
    expect(localStorage.getItem("tn.tilly-off")).toBeNull();
  });

  it("a question on its way when another tab turns Tilly off is stopped and waits again; its late answer is not shown", async () => {
    rows = [row(true)];
    let late!: (r: Response) => void;
    reply["/ask"] = () => new Promise((r) => { late = r; });
    await go(`/ask?q=${Q}`);
    await until(() => asks().length);
    const signal = vi.mocked(fetch).mock.calls.find((c) => String(c[0]).endsWith("/ask"))![1]!.signal!;
    rows = [...rows, row(false, "c-ai-1", "2026-12-02T08:00:00Z")];
    await fromOtherTab("tn.tilly-off", ME);
    expect(signal.aborted).toBe(true);
    expect(card()).not.toBeNull();
    late(ndjson(streamLines(answerOf([GRILL]))));
    await settle();
    expect(box.textContent).not.toContain("Test Grill");
    expect(asks()).toHaveLength(1);
  });

  it("somebody else's no in another tab changes nothing here", async () => {
    rows = [row(true)];
    reply["/ask"] = () => new Promise(() => undefined);
    await go(`/ask?q=${Q}`);
    await until(() => asks().length);
    await fromOtherTab("tn.tilly-off", "u-someone-else");
    expect(card()).toBeNull();
  });

  it("said no in another tab while the yes here was being saved: the no stands", async () => {
    let save!: () => void;
    reply["POST /me/consents"] = () => new Promise((r) => { save = () => r(json(201, { consent: row(true) })); });
    await go(`/ask?q=${Q}`);
    await until(card);
    await press("Allow and ask");
    expect(button("Allow and ask").disabled).toBe(true);
    await fromOtherTab("tn.tilly-off", ME);
    await act(async () => save());
    await settle();
    expect(asks()).toEqual([]);
    expect(card()).not.toBeNull();
  });
});

describe("when the answer cannot be saved or read", () => {
  beforeEach(() => signedIn());

  it("a yes that is not saved sends nothing: the card says so and stays", async () => {
    reply["POST /me/consents"] = down;
    await go(`/ask?q=${Q}`);
    await until(card);
    await press("Allow and ask");
    await until(() => box.querySelector('[role="alert"]'));
    expect(card()!.textContent).toContain("We couldn't confirm that your answer was saved.");
    expect(asks()).toEqual([]);
    delete reply["POST /me/consents"];
    await press("Allow and ask");
    await until(() => asks().length);
    expect(asks()).toHaveLength(1);
  });

  it("a no that is not saved still holds here, over a yes the account has, also after signing in again", async () => {
    let first = true;
    reply["GET /me/consents"] = () => { const r = first ? down() : json(200, { consents: [row(true)] }); first = false; return r; };
    reply["POST /me/consents"] = down;
    await go(`/ask?q=${Q}`);
    await until(card);
    await press("Not now");
    await until(() => box.querySelector('[role="alert"]'));
    expect(box.textContent).toContain(C_AI.ifNo);
    expect(box.textContent).toContain("We couldn't confirm that your answer was saved.");
    await fromOtherTab(KEY, null); // signed out, then in again
    signedIn();
    await go("/ask", true);
    await type("ask-page", Q);
    await until(card);
    expect(asks()).toEqual([]);
    // A yes lifts it.
    delete reply["POST /me/consents"];
    await press("Allow and ask");
    await until(() => asks().length);
    expect(localStorage.getItem("tn.tilly-off")).toBeNull();
  });

  it("an answer that cannot be read: the card, never a guess", async () => {
    reply["GET /me/consents"] = down;
    await go(`/ask?q=${Q}`);
    await until(card);
    expectHeld();
  });

  it("no connection: a line instead of the card, and the question goes on by itself once there is one", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    reply["GET /me/consents"] = () => { throw new TypeError("offline"); };
    await go(`/ask?q=${Q}`);
    await until(() => box.textContent!.includes("You're offline. Your question waits until you're back online."));
    expect(card()).toBeNull();
    expectHeld();
    delete reply["GET /me/consents"];
    rows = [row(true)];
    await act(async () => window.dispatchEvent(new Event("online")));
    await until(() => asks().length);
    expect(asks()).toHaveLength(1);
  });

  it("a slow read is said after a moment", async () => {
    reply["GET /me/consents"] = () => new Promise(() => undefined);
    await go(`/ask?q=${Q}`);
    expect(box.textContent).not.toContain("Looking for what fits");
    await act(async () => { await new Promise((r) => setTimeout(r, 1_050)); });
    expect(box.textContent).toContain("Checking if Tilly may answer. Your question waits until we know.");
  });
});

describe("a visitor's answer", () => {
  it("stays in this browser, never goes to the API, and goes when a sign-in here ends", async () => {
    await go(`/ask?q=${Q}`);
    await until(card);
    await press("Allow and ask");
    await until(() => asks().length);
    expect(localStorage.getItem("tonightly.ask.visitor")).toBe("yes:c-ai-1");
    expect(calls.filter((c) => c.path.startsWith("/me"))).toEqual([]);
    const seen = vi.fn<(out: () => Promise<void>) => void>();
    const Grab = () => { seen(useSession().signOut); return null; };
    await close();
    signedIn();
    root = createRoot(box);
    await act(async () => root!.render(<SessionProvider><Grab /></SessionProvider>));
    await act(async () => seen.mock.lastCall![0]());
    expect(localStorage.getItem("tonightly.ask.visitor")).toBeNull();
    expect(sessionStorage.getItem("tonightly.ask.held")).toBeNull();
  });

  it("is not the account's: somebody who signs in is asked", async () => {
    localStorage.setItem("tonightly.ask.visitor", "yes:c-ai-1");
    signedIn();
    await go(`/ask?q=${Q}`);
    await until(card);
    expectHeld();
  });

  it("a yes to older words asks again", async () => {
    localStorage.setItem("tonightly.ask.visitor", "yes:c-ai-0");
    await go(`/ask?q=${Q}`);
    await until(card);
    expectHeld();
  });

  it("kept while signing in: the question comes back, and the account's own answer counts", async () => {
    await go("/ask");
    await type("ask-page", Q);
    await until(card);
    const at = window.location.pathname + window.location.search;
    await go(`/sign-in?next=${encodeURIComponent(at)}`);
    signedIn();
    await go(at, true);
    await until(card);
    expectHeld();
    await press("Allow and ask");
    await until(() => asks().length);
    expect(asks().map((c) => [c.body!.text, c.auth])).toEqual([[Q, `Bearer access-${ME}`]]);
  });
});

describe("a sign-in that has ended: the question never goes out as a visitor's by itself", () => {
  beforeEach(() => {
    signedIn();
    rows = [row(false)]; // their own no
  });

  it.each([
    ["ended by the API", () => { reply["/me/consents"] = over; }],
    ["could not be renewed", () => signedIn(ME, -1000)],
  ])("%s: sign-in opens with the question kept; back without it, the person is asked", async (_how, set) => {
    set();
    await go(`/ask?q=${Q}`);
    await until(() => window.location.pathname === "/sign-in");
    expect(decodeURIComponent(window.location.search)).toMatch(/^\?next=\/ask\?h=[a-z0-9]+$/);
    await go(new URLSearchParams(window.location.search).get("next")!);
    await until(choice);
    expectHeld();
    // Signing in again keeps it, and their no is seen.
    await press("Sign in again");
    expect(window.location.pathname).toBe("/sign-in");
    const back = new URLSearchParams(window.location.search).get("next")!;
    reply = {};
    signedIn();
    await go(back, true);
    await until(card);
    expect(box.querySelector<HTMLInputElement>("#ask-again")!.value).toBe(Q);
    expectHeld();
  });

  it("asked as a visitor knowingly: the card first, as a visitor has no answer here", async () => {
    signedIn(ME, -1000);
    await go(`/ask?q=${Q}`);
    await until(() => window.location.pathname === "/sign-in");
    await go(new URLSearchParams(window.location.search).get("next")!);
    await until(choice);
    await press("Ask without signing in");
    await until(card);
    expectHeld();
    await press("Allow and ask");
    await until(() => box.querySelector('[data-testid="needs-not-used"]'));
    expect(asks().map((c) => c.auth)).toEqual([null]);
    expect(saved()).toEqual([]);
  });

  it("refused at the question itself, also after a renewal: it waits, and is not sent once more without the sign-in", async () => {
    rows = [row(true)];
    reply["/ask"] = over;
    reply["/auth/refresh"] = () => json(200, { ...session(), accessToken: "access-new" });
    await go(`/ask?q=${Q}`);
    await until(choice);
    expect(asks().map((c) => c.auth)).toEqual([`Bearer access-${ME}`, "Bearer access-new"]);
  });

  it("refused when their answer is read, also after a renewal: it waits, and nothing is sent", async () => {
    reply["GET /me/consents"] = over;
    reply["/auth/refresh"] = () => json(200, { ...session(), accessToken: "access-new" });
    await go(`/ask?q=${Q}`);
    await until(choice);
    expectHeld();
  });

  it("signed out in another tab: their question waits for a choice, also when a visitor said yes here", async () => {
    rows = [row(true)];
    reply["/ask"] = () => new Promise(() => undefined);
    await go(`/ask?q=${Q}`);
    await until(() => asks().length);
    localStorage.setItem("tonightly.ask.visitor", "yes:c-ai-1");
    await fromOtherTab(KEY, null);
    await until(choice);
    expect(asks()).toHaveLength(1);
  });

  it("the next person who signs in does not get the question", async () => {
    reply["/me/consents"] = over;
    await go("/ask");
    await type("ask-page", Q);
    await until(() => window.location.pathname === "/sign-in");
    const back = new URLSearchParams(window.location.search).get("next")!;
    reply = {};
    signedIn("u-someone-else");
    rows = [row(true)];
    await go(back, true);
    await until(() => box.querySelector("#ask-page"));
    expectHeld();
    expect(sessionStorage.getItem("tonightly.ask.held")).not.toContain("quiet");
  });
});
