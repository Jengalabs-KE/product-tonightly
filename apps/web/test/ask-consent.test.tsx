// @vitest-environment jsdom
// The website asks before a question goes to Tilly (docs/legal/07, C-AI). Every way in is walked with the real pages, form
// and session; the network is a fixture that notes every call. All people, questions and answers are made up.
import { StrictMode, act, useEffect, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GRILL, answerOf, ndjson, streamLines } from "./ask-fixture";

const nav = vi.hoisted(() => ({ go: (_to: string): void => undefined, given: [] as string[] }));
vi.mock("next/navigation", () => {
  const to = (address: string) => { nav.given.push(address); nav.go(address); };
  const router = { push: to, replace: to };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(window.location.search), usePathname: () => window.location.pathname };
});
vi.mock("@/src/consumer/components/PlaceActions", () => ({ SaveButton: () => null, ReportProblem: () => null }));

const { SessionProvider, useSession } = await import("../src/consumer/session/SessionProvider");
const { SignInOver } = await import("../src/consumer/session/SignInOver");
const { TermsLater } = await import("../src/consumer/session/TermsLater");
const { TopBar } = await import("../src/consumer/components/Nav");
const { AskForm } = await import("../src/consumer/components/AskForm");
const { useAnswers } = await import("../app/(consumer)/me/privacy/_parts/useAnswers");
const { default: AskPage } = await import("../app/(consumer)/ask/page");
const { forgetLinkWords } = await import("../app/(consumer)/ask/AskHeld");
const { forgetVisitorAnswer } = await import("../app/(consumer)/ask/AskAnswer");
const { C_AI } = await import("../src/consumer/me/consentFlow");
const { looked, noWaits, noteFor } = await import("../src/consumer/me/tillyAnswer");
await looked; // the page has been open for a moment
const { holdQuestion } = await import("../src/consumer/lib/askHold");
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
/** A question of somebody whose sign-in is over waits here: nothing of it is on the page. */
const forPerson = () => {
  const there = box.querySelector('[data-testid="ask-for-its-person"]');
  if (there) expectUnseen();
  return there;
};
const expectUnseen = () => {
  expect(document.documentElement.outerHTML).not.toMatch(/quiet dinner/i);
  expect([...box.querySelectorAll("input")].map((i) => i.value).join()).not.toMatch(/quiet dinner/i);
};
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
      // A name that stands twice comes as a list, as Next gives it.
      const all = new URL(window.location.href).searchParams;
      const sp = Object.fromEntries([...new Set(all.keys())].map((k) => [k, all.getAll(k).length > 1 ? all.getAll(k) : all.get(k)!]));
      setPage(window.location.pathname === "/ask" ? await AskPage({ searchParams: Promise.resolve(sp) }) : <p>{window.location.pathname}</p>);
    };
    nav.go = (to) => {
      window.history.pushState(null, "", to);
      void load();
    };
    void load();
  }, []);
  return <SessionProvider><SignInOver /><TermsLater /><TopBar ask={<AskForm id="top-ask" />} />{page}</SessionProvider>;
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
  // Nor in an address that our own code gave the router, which the page would have cleaned a moment later.
  expect(nav.given.map(decodeURIComponent).join("\n")).not.toContain(words.split(" ")[0]);
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  forgetVisitorAnswer();
  nav.given = [];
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
    expect(no!.getAttribute("style")).toBe(yes!.getAttribute("style"));
    expect(parseFloat(no!.style.minHeight)).toBeGreaterThanOrEqual(44);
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

it("letters typed in the bar's field while this page was coming go on in its own field: here the bar's is not to be seen", async () => {
  await go("/explore");
  const top = box.querySelector<HTMLInputElement>("#top-ask")!;
  // As a browser answers for a field that ask.css hides.
  top.checkVisibility = () => window.location.pathname !== "/ask";
  const to = nav.go;
  nav.go = (at) => {
    // Typed after the question was sent, before the page is there.
    top.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(top, "brunch in Karen");
    top.dispatchEvent(new Event("input", { bubbles: true }));
    to(at);
  };
  await type("top-ask", Q);
  await until(card);
  const own = box.querySelector<HTMLInputElement>("#ask-again")!;
  expect(own.value).toBe("brunch in Karen");
  expect(document.activeElement).toBe(own);
});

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
    expect(saved()).toEqual(member ? [{ type: "ai_assistant", granted: true, wordingVersion: "c-ai-1", surface: "web.ask", lastKnownAt: null }] : []);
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
    let holds = false;
    reply["POST /me/consents"] = () => { atSave = localStorage.getItem("tn.tilly-off"); holds = noWaits(ME); return json(201, { consent: row(false) }); };
    await turnOffIn(document.createElement("div"));
    // One note, this person's, and it does not say whose.
    expect(atSave).toMatch(/^[a-z0-9]+\.[a-z0-9]+@\d+$/);
    expect(atSave).not.toContain(ME);
    expect(holds).toBe(true);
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
    await fromOtherTab("tn.tilly-off", noteFor(ME));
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
    await fromOtherTab("tn.tilly-off", noteFor("u-someone-else"));
    expect(card()).toBeNull();
  });

  it("said no in another tab while the yes here was being saved: the no stands", async () => {
    let save!: () => void;
    reply["POST /me/consents"] = (c) => {
      const at = new Date().toISOString();
      if (!c.body!.granted) return (rows = [row(false, "c-ai-1", at)], json(201, { consent: rows[0] }));
      return new Promise((r) => { save = () => { rows = [row(true, "c-ai-1", at, "web.ask")]; r(json(201, { consent: rows[0] })); }; });
    };
    await go(`/ask?q=${Q}`);
    await until(card);
    await press("Allow and ask");
    expect(button("Allow and ask").disabled).toBe(true);
    await fromOtherTab("tn.tilly-off", noteFor(ME));
    await act(async () => save());
    await settle();
    expect(asks()).toEqual([]);
    expect(card()).not.toBeNull();
    // The yes landed on top of it, so the no is saved once more: for the person's other devices too.
    await until(() => !noWaits(ME));
    expect(saved().map((b) => b!.granted)).toEqual([true, false]);
    expect(rows[0]!.granted).toBe(false);
  });
});

describe("when the answer cannot be saved or read", () => {
  beforeEach(() => signedIn());

  it("a yes that was still on its way when the person said no on the phone: nothing is sent, and the card comes back and says so; the next yes counts", async () => {
    const SINCE = "You said no to this in the meantime, so that no stands. To change it, answer again.";
    const no = row(false, "c-ai-1", "2026-12-02T08:00:00.000Z");
    reply["POST /me/consents"] = (c) => {
      if (c.body!.lastKnownAt === no.at) return (rows = [row(true, "c-ai-1", "2026-12-02T08:01:00.000Z", "web.ask")], json(201, { consent: rows[0] }));
      rows = [no];
      return json(409, { error: { code: "answered_since", message: SINCE } });
    };
    await go(`/ask?q=${Q}`);
    await until(card);
    await press("Allow and ask");
    await until(() => box.querySelector('[role="alert"]'));
    expect(card()!.querySelector('[role="alert"]')!.textContent).toBe(SINCE);
    expect(asks()).toEqual([]);
    await press("Allow and ask");
    await until(() => asks().length);
    expect(asks()).toHaveLength(1);
    expect(saved().map((b) => b!.lastKnownAt)).toEqual([null, no.at]);
  });

  it("an answer outlives the page it was given on", async () => {
    await go(`/ask?q=${Q}`);
    await until(card);
    await press("Not now");
    await until(() => saved().length);
    const save = vi.mocked(fetch).mock.calls.find(([url, init]) => String(url).endsWith("/me/consents") && init?.body)!;
    expect(save[1]!.keepalive).toBe(true);
  });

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

  /** A no said at the card that the API did not take. */
  async function lostNo() {
    rows = [row(true)];
    // The yes was to older words as it was read, so the card came.
    reply["GET /me/consents"] = () => json(200, { consents: [row(true, "c-ai-0")] });
    reply["POST /me/consents"] = down;
    await go(`/ask?q=${Q}`);
    await until(card);
    await press("Not now");
    await until(() => box.querySelector('[role="alert"]'));
    delete reply["GET /me/consents"];
    delete reply["POST /me/consents"];
    calls = [];
  }
  const NO = { type: "ai_assistant", granted: false, wordingVersion: "c-ai-1" };

  it("the line about a no that was not saved goes when it is saved by itself, and what still works stays", async () => {
    await lostNo();
    expect(box.textContent).toContain("We couldn't confirm that your answer was saved.");
    await act(async () => window.dispatchEvent(new Event("online")));
    await until(() => !noWaits(ME));
    expect(box.querySelector('[data-testid="ask-dropped"]')!.textContent).toBe(C_AI.ifNo);
  });

  it("the reply to a yes comes after the limit: the line on the card goes, and the card stays", async () => {
    await go(`/ask?q=${Q}`);
    await until(card);
    let land!: () => void;
    reply["POST /me/consents"] = (c) => new Promise((r) => { land = () => { rows = [row(!!c.body!.granted, "c-ai-1", new Date().toISOString(), "web.ask")]; r(json(201, { consent: rows[0] })); }; });
    const real = globalThis.setTimeout;
    vi.spyOn(globalThis, "setTimeout").mockImplementation(((f: () => void, ms?: number, ...a: []) => real(f, ms === 15_000 ? 40 : ms, ...a)) as never);
    await press("Allow and ask");
    await until(() => box.querySelector('[role="alert"]'));
    await act(async () => land());
    await until(() => !box.querySelector('[role="alert"]'));
    expect(card()).not.toBeNull();
    expect(asks()).toEqual([]);
  });

  it("a no that is not saved is tried again when any page opens", async () => {
    await lostNo();
    await go("/explore", true);
    await until(() => localStorage.getItem("tn.tilly-off") === null);
    expect(saved()).toEqual([expect.objectContaining(NO)]);
    expect(rows.at(-1)!.granted).toBe(false);
    // Once: nothing is left to save.
    await go("/explore", true);
    expect(saved()).toHaveLength(1);
  });

  it("a no that is not saved is tried again at the next question, which waits at the card", async () => {
    await lostNo();
    await type("ask-again", "brunch");
    await until(card);
    await until(() => localStorage.getItem("tn.tilly-off") === null);
    expect(saved()).toEqual([expect.objectContaining(NO)]);
    expectHeld("brunch");
  });

  it("still not saved: the note stays, every question waits, and nothing is said twice at once", async () => {
    await lostNo();
    reply["POST /me/consents"] = down;
    await go("/ask", true);
    await type("ask-page", Q);
    await until(card);
    expectHeld();
    expect(noWaits(ME)).toBe(true);
  });

  it("only the reply was lost: the account has the no, so it is not sent again", async () => {
    await lostNo();
    rows = [row(true), row(false, "c-ai-1", "2026-12-02T08:00:00Z")];
    await go("/explore", true);
    await until(() => localStorage.getItem("tn.tilly-off") === null);
    expect(saved()).toEqual([]);
  });

  it("a yes given on another device meanwhile: the no is sent all the same, once, and the person is asked once more", async () => {
    await lostNo();
    rows = [row(true, "c-ai-1", new Date(Date.now() + 60_000).toISOString())];
    await go("/ask", true);
    await type("ask-page", Q);
    await until(card);
    await until(() => !noWaits(ME));
    expect(saved()).toEqual([expect.objectContaining(NO)]);
    expectHeld();
    await press("Allow and ask");
    await until(() => asks().length);
    expect(saved().map((b) => b!.granted)).toEqual([false, true]);
    expect(localStorage.getItem("tn.tilly-off")).toBeNull();
  });

  it("somebody else signs in while it is tried again: their account does not get it", async () => {
    await lostNo();
    let read!: () => void;
    reply["GET /me/consents"] = (c) => c.auth === `Bearer access-${ME}` ? new Promise((r) => { read = () => r(json(200, { consents: [row(true)] })); }) : json(200, { consents: [] });
    await go("/explore", true);
    await until(() => read);
    signedIn("u-someone-else");
    await fromOtherTab(KEY, localStorage.getItem(KEY));
    await act(async () => read());
    await settle();
    expect(saved()).toEqual([]);
    expect(noWaits(ME)).toBe(true);
  });

  it("a yes waits for an older no that is on its way, so the yes is the last word", async () => {
    await lostNo();
    let save!: () => void;
    const order: unknown[] = [];
    reply["POST /me/consents"] = (c) => {
      order.push(c.body!.granted);
      return c.body!.granted ? json(201, { consent: row(true) }) : new Promise((r) => { save = () => r(json(201, { consent: row(false) })); });
    };
    await type("ask-again", "brunch");
    await until(card);
    await until(() => save);
    await press("Allow and ask");
    expect(order).toEqual([false]);
    expect(asks()).toEqual([]);
    await act(async () => save());
    await until(() => asks().length);
    expect(order).toEqual([false, true]);
    expect(localStorage.getItem("tn.tilly-off")).toBeNull();
  });

  /** The API reads or writes at once, and its reply comes when the test says so. */
  function lateReads() {
    const late: Array<() => void> = [];
    reply["GET /me/consents"] = () => { const r = json(200, { consents: rows }); return new Promise((go) => { late.push(() => go(r)); }); };
    return late;
  }

  // `saver`: which of the two reads is the one that saves the no.
  it.each([["at the next question", false, 1], ["as the page opens with the question", true, 0]])("a no that is saved while the answer is read, %s: a late reply that still says yes sends nothing", async (_when, load, saver) => {
    await lostNo();
    if (load) await go("/ask");
    const late = lateReads();
    if (load) {
      sessionStorage.setItem("tonightly.ask.held", JSON.stringify([{ id: "made-up1", text: "brunch", owner: ME }]));
      await go("/ask?h=made-up1", true);
    } else await type("ask-again", "brunch");
    // Two reads of the same yes: one to save the no, one for the question. The first comes in, and the no is saved.
    await until(() => late.length === 2);
    await act(async () => late[saver]!());
    await until(() => !noWaits(ME));
    expect(rows.at(-1)!.granted).toBe(false);
    expect(card()).toBeNull(); // the other is still on its way
    await act(async () => late[1 - saver]!());
    await until(card);
    expect(asks()).toEqual([]);
  });

  it("the same with every reply delayed at random, 200 times: nothing is sent", async () => {
    const some = () => new Promise((r) => setTimeout(r, Math.random() < 0.5 ? 0 : Math.random() * 8));
    let raced = 0;
    const real = globalThis.fetch;
    await lostNo();
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (!String(url).endsWith("/me/consents")) return real(url as never, init);
      await some(); // on its way there
      const r = await real(url as never, init);
      const yes = !init?.body && rows.at(-1)!.granted;
      await new Promise((f) => setTimeout(f, Math.random() < 0.5 ? 0 : Math.random() * 25)); // and back
      if (yes && !noWaits(ME)) raced++; // it still says yes, and the no was saved meanwhile
      return r;
    });
    for (let i = 0; i < 200; i++) {
      rows = [row(true)];
      localStorage.setItem("tn.tilly-off", noteFor(ME));
      const n = i % 2 ? "again" : "again-too";
      await act(async () => nav.go(holdQuestion(`brunch ${n}`, `r${i}`, ME)));
      const end = performance.now() + 4_000;
      while (!(card() && box.querySelector<HTMLInputElement>("#ask-again")?.value.endsWith(n))) {
        if (performance.now() > end) throw new Error(`No card, round ${i}`);
        await act(async () => { await new Promise((r) => setTimeout(r, 1)); });
      }
      // The save may still be on its way: it is done before the next round.
      while (noWaits(ME)) await act(async () => { await new Promise((r) => setTimeout(r, 1)); });
    }
    expect(asks()).toEqual([]);
    expect(raced).toBeGreaterThan(20)
  }, 60_000);

  it("the connection comes back while a page stays open: a no that is not saved is sent then", async () => {
    await lostNo();
    reply["POST /me/consents"] = down;
    await go("/explore", true);
    await settle();
    expect(noWaits(ME)).toBe(true);
    delete reply["POST /me/consents"];
    calls = [];
    await act(async () => window.dispatchEvent(new Event("online")));
    await until(() => !noWaits(ME));
    expect(saved()).toEqual([expect.objectContaining(NO)]);
  });

  it("the save of a yes never gets a reply: after the limit the card says so, and both buttons work again", async () => {
    await go(`/ask?q=${Q}`);
    await until(card);
    reply["POST /me/consents"] = () => new Promise(() => undefined);
    const real = globalThis.setTimeout;
    // Fifteen seconds pass in a moment.
    vi.spyOn(globalThis, "setTimeout").mockImplementation(((f: () => void, ms?: number, ...a: []) => real(f, ms === 15_000 ? 40 : ms, ...a)) as never);
    button("Allow and ask").focus();
    await press("Allow and ask");
    await until(() => box.querySelector('[role="alert"]'));
    expect(card()!.textContent).toContain("We couldn't confirm that your answer was saved.");
    expect([button("Allow and ask").disabled, button("Not now").disabled]).toEqual([false, false]);
    // The button that was tapped was off meanwhile: the focus is on the card again.
    expect(document.activeElement).toBe(card()!.querySelector("h2"));
    expect(asks()).toEqual([]);
    delete reply["POST /me/consents"];
    await press("Allow and ask");
    await until(() => asks().length);
    expect(asks()).toHaveLength(1);
  });

  it("a yes is not saved over a no that waits: the no goes on holding", async () => {
    await lostNo();
    await type("ask-again", "brunch");
    await until(card);
    localStorage.setItem("tn.tilly-off", noteFor(ME));
    reply["POST /me/consents"] = down;
    await press("Allow and ask");
    await until(() => box.querySelector('[role="alert"]'));
    expect(noWaits(ME)).toBe(true);
    expect(asks()).toEqual([]);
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
    await until(forPerson);
    expectHeld();
    // Signing in again keeps it, and their no is seen.
    await press("Sign in to see it");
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
    // Theirs waits for them. Whoever is here now can only delete it, and ask one of their own.
    await until(forPerson);
    expect(choice()).toBeNull();
    await press("Delete it");
    await type("ask-page", Q);
    await until(choice);
    expectHeld();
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
    await until(forPerson);
    expect(asks().map((c) => c.auth)).toEqual([`Bearer access-${ME}`, "Bearer access-new"]);
  });

  it("refused when their answer is read, also after a renewal: it waits, and nothing is sent", async () => {
    reply["GET /me/consents"] = over;
    reply["/auth/refresh"] = () => json(200, { ...session(), accessToken: "access-new" });
    await go(`/ask?q=${Q}`);
    await until(forPerson);
    expectHeld();
  });

  it("signed out in another tab: their question waits for them, unseen, also when a visitor said yes here", async () => {
    rows = [row(true)];
    reply["/ask"] = () => new Promise(() => undefined);
    await go(`/ask?q=${Q}`);
    await until(() => asks().length);
    localStorage.setItem("tonightly.ask.visitor", "yes:c-ai-1");
    await fromOtherTab(KEY, null);
    expectUnseen(); // from the first moment
    await until(forPerson);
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

describe("a question is never lost without a word", () => {
  it("a sign-in reaches its end date while the question waits: it is still there after more than one load, and after signing in again", async () => {
    signedIn();
    await go("/ask");
    await type("ask-page", Q);
    await until(card);
    const at = window.location.pathname + window.location.search;
    localStorage.setItem(KEY, JSON.stringify({ ...session(), sessionEndsAt: new Date(Date.now() - 1000).toISOString() }));
    for (let load = 1; load <= 3; load++) {
      await go(at, true);
      await until(forPerson);
      expectHeld();
    }
    signedIn();
    await go(at, true);
    await until(card);
    await press("Allow and ask");
    await until(() => asks().length);
    expect(asks().map((c) => c.body!.text)).toEqual([Q]);
  });

  it("a chosen sign-out takes it, and nobody after them finds it", async () => {
    signedIn();
    await go("/ask");
    await type("ask-page", Q);
    await until(card);
    const seen = vi.fn<(out: () => Promise<void>) => void>();
    const Grab = () => { seen(useSession().signOut); return null; };
    await close();
    root = createRoot(box);
    await act(async () => root!.render(<SessionProvider><Grab /></SessionProvider>));
    await act(async () => seen.mock.lastCall![0]());
    expect(sessionStorage.getItem("tonightly.ask.held")).toBeNull();
  });

  it("Delete it: gone from the tab and the page, and a line says so and has the focus", async () => {
    signedIn(ME, -1000);
    sessionStorage.setItem("tonightly.ask.held", JSON.stringify([{ id: "made-up1", text: Q, owner: ME }]));
    localStorage.removeItem(KEY);
    localStorage.setItem("tn.had.v1", "1");
    await go("/ask?h=made-up1", true);
    await until(forPerson);
    expect(forPerson()!.textContent).toBe("A question to Tilly waits hereIt waits for the person who asked it. Sign in as that person to see it. If somebody else signs in, it is deleted.Sign in to see itDelete it");
    await press("Delete it");
    expect(sessionStorage.getItem("tonightly.ask.held")).not.toContain("quiet");
    expect(document.activeElement!.textContent).toBe("The question is deleted.");
    expectUnseen();
    // Nor when its person signs in after all.
    signedIn();
    await go("/ask?h=made-up1", true);
    await until(() => box.querySelector("#ask-page"));
    expectUnseen();
  });

  it("somebody else signs in, on any page: it is deleted, and no frame of the Ask page shows it", async () => {
    sessionStorage.setItem("tonightly.ask.held", JSON.stringify([{ id: "made-up1", text: Q, owner: ME }]));
    signedIn("u-someone-else");
    rows = [row(true)];
    let seen = 0;
    const eye = new MutationObserver(() => { if (/quiet dinner/i.test(box.innerHTML) || [...box.querySelectorAll("input")].some((i) => /quiet/i.test(i.value))) seen++; });
    eye.observe(box, { subtree: true, childList: true, attributes: true, characterData: true });
    await go("/ask?h=made-up1", true);
    await until(() => box.querySelector("#ask-page"));
    eye.disconnect();
    expect(seen).toBe(0);
    expect(asks()).toEqual([]);
    sessionStorage.setItem("tonightly.ask.held", JSON.stringify([{ id: "made-up1", text: Q, owner: ME }, { id: "made-up2", text: "brunch", owner: "u-someone-else" }]));
    await go("/explore", true);
    expect(sessionStorage.getItem("tonightly.ask.held")).not.toContain("quiet");
    expect(sessionStorage.getItem("tonightly.ask.held")).toContain("brunch");
  });

  it("while nobody knows yet who is signed in, the words are not drawn; then their person has them back in the field", async () => {
    sessionStorage.setItem("tonightly.ask.held", JSON.stringify([{ id: "made-up1", text: Q, owner: ME }]));
    signedIn(ME, -1000);
    let renew!: () => void;
    reply["/auth/refresh"] = () => new Promise((r) => { renew = () => r(json(200, session())); });
    await go("/ask?h=made-up1", true);
    await until(() => renew);
    await act(async () => renew());
    await until(card);
    expect(box.querySelector<HTMLInputElement>("#ask-again")!.value).toBe(Q);
    expect(box.querySelector("h1")!.textContent).toContain(Q);
    // A visitor's question is theirs from the sign-in on, also when that ends on the same page.
    await fromOtherTab(KEY, null);
    expectUnseen();
    await until(forPerson);
  });

  it("a visitor's question that came along through a sign-in is that person's: unseen when the sign-in ends", async () => {
    await go("/ask");
    await type("ask-page", Q);
    await until(card);
    signedIn();
    await fromOtherTab(KEY, localStorage.getItem(KEY));
    await until(() => sessionStorage.getItem("tonightly.ask.held")!.includes(ME));
    await until(card);
    await fromOtherTab(KEY, null);
    expectUnseen();
    await until(forPerson);
  });

  const LOST = "We no longer have that question. Ask it again.";
  it("a number this tab does not know: a line says so, beside the field", async () => {
    await go("/ask?h=unknown1", true);
    await until(() => box.querySelector("#ask-page"));
    expect(box.textContent).toContain(LOST);
    expect(calls.filter((c) => c.path === "/ask")).toEqual([]);
  });

  it("after a Not now, and with no number, nothing is called lost", async () => {
    await go("/ask", true);
    expect(box.textContent).not.toContain(LOST);
    await type("ask-page", Q);
    await until(card);
    await press("Not now");
    await go(window.location.pathname + window.location.search, true);
    await until(() => box.querySelector("#ask-page"));
    expect(box.textContent).not.toContain(LOST);
  });

  it("with no scripts, every Ask field says that Tilly needs them", () => {
    for (const id of ["top-ask", "ask-page"]) {
      const html = renderToStaticMarkup(<AskForm id={id} />);
      expect(html).toMatch(/<noscript[^>]*>Tilly needs JavaScript to answer\. Turn it on and try again\.<\/noscript><\/form>/);
    }
  });
});

describe("where the focus is", () => {
  const field = () => box.querySelector<HTMLInputElement>("#top-ask")!;

  it("the card comes while the person types the next question: the field keeps the focus", async () => {
    signedIn();
    let read!: () => void;
    reply["GET /me/consents"] = () => new Promise((r) => { read = () => r(json(200, { consents: [] })); });
    await go("/explore");
    await type("top-ask", Q);
    await until(() => read);
    await act(async () => { field().focus(); field().dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => read());
    await until(card);
    expect(document.activeElement).toBe(field());
  });

  it("the field the question was sent from does not count as typing: the card's title gets the focus", async () => {
    await go("/explore");
    field().focus();
    await type("top-ask", Q);
    await until(card);
    expect(document.activeElement).toBe(card()!.querySelector("h2"));
  });

  it("after Allow it goes to Tilly's line, and stays there when the answer comes", async () => {
    let late!: () => void;
    reply["/ask"] = () => new Promise((r) => { late = () => r(ndjson(streamLines(answerOf([GRILL])))); });
    await go(`/ask?q=${Q}`);
    await until(card);
    button("Allow and ask").focus();
    await press("Allow and ask");
    await until(() => late);
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement!.textContent).toContain("Looking for what fits");
    await act(async () => late());
    await until(() => box.textContent!.includes("Test Grill"));
    expect(document.activeElement!.textContent).toContain("Test Grill");
    expect(document.activeElement).not.toBe(document.body);
  });

  it("the card scrolls clear of the tab bar when it takes the focus", async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = function (this: Element, how) { scrolled(this, how); };
    try {
      await go(`/ask?q=${Q}`);
      await until(card);
      expect(scrolled).toHaveBeenCalledWith(card(), { block: "nearest" });
      expect((card() as HTMLElement).getAttribute("style")).toContain("safe-area-inset-bottom");
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });
});

describe("what is typed while the page is still coming", () => {
  const field = (id: string) => box.querySelector<HTMLInputElement>(`#${id}`)!;
  /** Letters into a field, as a person does it: nothing is sent. */
  const write = (id: string, words: string) => act(async () => {
    const i = field(id);
    i.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(i, words);
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
  /** A slow line: the router changes the page only when the test says so. */
  function slowly() {
    const { go: now } = nav;
    let to: string | null = null;
    nav.go = (a) => { to = a; };
    return async () => { nav.go = now; await act(async () => now(to!)); };
  }

  it.each([["top-ask", "/explore", "top-ask"], ["ask-page", "/ask", "ask-again"], ["top-ask", "/ask", "top-ask"]])("%s on %s: the letters stay, with the focus, and the card is read out instead", async (from, page, to) => {
    signedIn();
    await go(page);
    const arrive = slowly();
    await type(from, Q);
    await write(from, "and a bar aft");
    // React empties a form it has sent, once the page is there. In the test the page is not part of that wait, so it is done here.
    await act(async () => field(from).form!.reset());
    await arrive();
    await until(card);
    expect(field(to).value).toBe("and a bar aft");
    expect(document.activeElement).toBe(field(to));
    expect(sessionStorage.getItem("tonightly.ask.held")).toContain(Q);
    expect([...box.querySelectorAll('[role="status"]')].map((s) => s.textContent)).toContain("Your question to Tilly waits. There is a choice for you below the Ask field.");
  });

  it("nothing typed since: the field is as before, and the card has the focus and is not read out twice", async () => {
    signedIn();
    await go("/explore");
    await type("top-ask", Q);
    await until(card);
    expect(field("top-ask").value).toBe("");
    expect(field("ask-again").value).toBe(Q);
    expect(document.activeElement).toBe(card()!.querySelector("h2"));
    expect(box.textContent).not.toContain("There is a choice for you below");
  });

  it("the letters of somebody whose sign-in ends go with their question", async () => {
    signedIn();
    await go("/ask");
    await type("ask-page", Q);
    await until(card);
    await write("ask-again", "and a bar aft");
    await fromOtherTab(KEY, null);
    await until(forPerson);
    expect(field("ask-again").value).toBe("");
  });
});

describe("no address holds the words of a question", () => {
  /** Every link that stood on the page at any moment: one that is asked for ahead would take the words to our server. */
  function watchLinks() {
    const seen: string[] = [];
    const eye = new MutationObserver(() => { for (const a of box.querySelectorAll("a[href]")) seen.push(decodeURIComponent(decodeURIComponent(a.getAttribute("href")!))); });
    eye.observe(box, { subtree: true, childList: true, attributes: true });
    return seen;
  }

  it.each([["words", `/ask?q=${encodeURIComponent(Q)}`], ["a number and words", `/ask?h=made-up1&q=${encodeURIComponent(Q)}`], ["words twice", `/ask?q=${encodeURIComponent(Q)}&q=more`]])("a link with %s: not in the address, nor in the sign-in link that is asked for ahead", async (_what, to) => {
    const seen = watchLinks();
    await go(to, true);
    await until(card);
    expect(window.location.search).toMatch(/^\?h=[a-z0-9]+$/);
    expect(seen.some((h) => h.startsWith("/sign-in?next=/ask"))).toBe(true);
    expect(seen.join("\n")).not.toContain("quiet");
    expectHeld();
  });

  it("a number that is known, and words: the question of the number, and the words go", async () => {
    signedIn();
    sessionStorage.setItem("tonightly.ask.held", JSON.stringify([{ id: "made-up1", text: "brunch", owner: ME }]));
    await go(`/ask?h=made-up1&q=${encodeURIComponent(Q)}`, true);
    await until(card);
    expect(window.location.search).toBe("?h=made-up1");
    expect(box.querySelector<HTMLInputElement>("#ask-again")!.value).toBe("brunch");
  });

  it("Back to a page that a link opened: words the router remembers do not bring a dropped or deleted question back", async () => {
    const { AskHeld } = await import("../app/(consumer)/ask/AskHeld");
    // Dropped, or another person's that was deleted: the number is known. After a chosen sign-out it is not.
    for (const held of [[{ id: "made-up1", text: "" }], []]) {
      sessionStorage.setItem("tonightly.ask.held", JSON.stringify(held));
      window.history.replaceState(null, "", "/ask?h=made-up1");
      await close();
      root = createRoot(box);
      await act(async () => root!.render(<SessionProvider><AskHeld linked={Q} empty={<p>No question here</p>} /></SessionProvider>));
      await until(() => box.textContent!.includes("No question here"));
      expect(document.documentElement.outerHTML).not.toMatch(/quiet dinner/i);
      expect(sessionStorage.getItem("tonightly.ask.held")).not.toContain("quiet");
    }
    // Also when such an address still has the words.
    sessionStorage.setItem("tonightly.ask.held", JSON.stringify([{ id: "made-up1", text: "" }]));
    await go(`/ask?h=made-up1&q=${encodeURIComponent(Q)}`, true);
    await until(() => box.querySelector("#ask-page"));
    expect(window.location.search).toBe("?h=made-up1");
    expect(sessionStorage.getItem("tonightly.ask.held")).not.toContain("quiet");
  });

  it("words that a link brought go from the page's own data and from the router's note of its address, not only from the address", async () => {
    signedIn();
    const data = document.body.appendChild(document.createElement("script"));
    data.type = "text/made-up"; // not run here; the page's own are read by the time ours runs
    data.textContent = `self.__next_f.push([1,"{\\"linked\\":\\"${Q}\\"}"])`;
    await go(`/ask?q=${encodeURIComponent(Q)}`);
    await until(card);
    expect(data.textContent).toBe("");
    // As the router writes it once it knows the new address (it is not here in this test).
    const tree = (search: string) => ({ __NA: true, tree: ["", { children: ["__PAGE__", {}, null, search] }], renderedSearch: search });
    for (const search of [`?q=${encodeURIComponent(Q)}`, `?from=x&q=${encodeURIComponent(Q)}&y=1`]) {
      window.history.replaceState(tree(search), "");
      forgetLinkWords();
      expect(window.history.state).toEqual(tree(window.location.search));
    }
    expect(window.location.search).toMatch(/^\?h=\w+$/);
    data.remove();
  });

  it("an address to come back to has the number only", async () => {
    const { backTo } = await import("../src/consumer/session/useHere");
    expect(backTo("/ask", `?q=${Q}`)).toBe("/ask");
    expect(backTo("/ask", `?h=made-up1&q=${Q}`)).toBe("/ask?h=made-up1");
    expect(backTo("/search", "?q=grill")).toBe("/search?q=grill");
    expect(backTo("/me", "")).toBe("/me");
  });

  it("what the page loads does not pass its address on", async () => {
    const rules = await (await import("../next.config")).default.headers!();
    const of = (path: string) => rules.filter((r) => r.source === "/:path*" || r.source === path).flatMap((r) => r.headers).filter((h) => h.key === "Referrer-Policy").at(-1)!.value;
    expect(of("/ask")).toBe("strict-origin");
    expect(of("/explore")).toBe("strict-origin-when-cross-origin");
  });
});

describe("a sign-out with a no that is not saved", () => {
  async function out() {
    const seen = vi.fn<(out: () => Promise<void>) => void>();
    const Grab = () => { seen(useSession().signOut); return null; };
    await close();
    root = createRoot(box);
    await act(async () => root!.render(<SessionProvider><Grab /></SessionProvider>));
    calls = [];
    await act(async () => seen.mock.lastCall![0]());
    expect(localStorage.getItem(KEY)).toBeNull();
  }
  beforeEach(() => {
    signedIn();
    rows = [row(true)];
    localStorage.setItem("tn.tilly-off", noteFor(ME));
  });

  it("is tried once more, before the API is told of the sign-out; saved, nothing stays", async () => {
    await out();
    expect(saved()).toEqual([expect.objectContaining({ type: "ai_assistant", granted: false })]);
    expect(calls.findIndex((c) => c.path === "/me/consents" && c.body)).toBeLessThan(calls.findIndex((c) => c.path === "/auth/sign-out"));
    expect(localStorage.getItem("tn.tilly-off")).toBeNull();
  });

  it("still not saved: the note stays and does not say whose it is; it holds when they are back, and nobody else gets it", async () => {
    reply["POST /me/consents"] = down;
    await out();
    const left = JSON.stringify([{ ...localStorage }, { ...sessionStorage }]);
    expect(noWaits(ME)).toBe(true);
    expect(left).not.toContain(ME);
    expect(left).not.toContain("Amani");
    delete reply["POST /me/consents"];
    calls = [];
    signedIn("u-someone-else");
    await go(`/ask?q=${Q}`, true);
    await until(() => asks().length);
    expect(saved()).toEqual([]);
    expect(noWaits(ME)).toBe(true);
    signedIn();
    await go("/explore", true);
    await until(() => localStorage.getItem("tn.tilly-off") === null);
    expect(saved()).toEqual([expect.objectContaining({ granted: false })]);
  });

  it("an API that never replies does not keep them signed in for ever", async () => {
    reply["/me/consents"] = () => new Promise(() => undefined);
    const real = globalThis.setTimeout;
    vi.spyOn(globalThis, "setTimeout").mockImplementation(((f: () => void, ms?: number, ...a: []) => real(f, ms === 5_000 ? 30 : ms, ...a)) as never);
    await out();
    expect(noWaits(ME)).toBe(true);
  });
});

it("with no scripts, the line on the home page has the colour of the field's own text", () => {
  const css = readFileSync(resolve(__dirname, "../src/consumer/consumer.css"), "utf8");
  const colour = (rule: string) => /[;{ ]color: ([^;]+);/.exec(css.slice(css.indexOf(rule)).split("}")[0]!)?.[1];
  expect(colour(".c-ask-off {")).toBe(colour(".c-askform input {"));
});

it("one of Tilly's own words, tapped under a question near 200 letters, goes with the next question whole", async () => {
  signedIn();
  rows = [row(true)];
  const long = `${"a quiet table ".repeat(14)}tonight`.slice(-198).trim();
  reply["/ask"] = () => ndjson(streamLines({ runId: "r", kind: "clarify", question: "Which area?", buttons: ["Westlands"] } as unknown as Parameters<typeof streamLines>[0]));
  await go(holdQuestion(long, "long", ME));
  await until(() => button("Westlands"));
  await press("Westlands");
  await until(() => asks().length === 2);
  const [first, second] = asks().map((c) => String(c.body!.text));
  expect(first).toBe(long);
  expect(second).toMatch(/, Westlands$/);
  expect(second!.length).toBeLessThanOrEqual(200);
});
