// @vitest-environment jsdom
// Signing in on a plan or party link: a full account that the API has no answer to the terms from is asked there, once,
// with the words and the call of the main sign-in. A guest is never asked. The API is a stub; all data is made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TERMS_VERSION } from "../../../src/consumer/session/onboarding";
import { _resetTermsChecks } from "../../../src/consumer/session/termsCheck";
import { _resetApiForTests } from "../_lib/api";
import { _resetStoreForTests, clearSession, readSession, saveSession } from "../_lib/store";
import type { PlanPreview } from "../_lib/server";
import type { PartyPreview as MockPreview } from "../_lib/party";
import type { PartyPreview } from "../party/_lib/server";
import { PartyApp } from "../_components/party/PartyApp";
import { PlanApp } from "../_components/plan/PlanApp";
import { SignIn } from "../_components/SignIn";
import { GuestParty } from "../party/_components/GuestParty";
import { PartyGone } from "../party/_components/PartyGone";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = "u-made-up";
const KEY = `tonightly.terms.${ID}`;
const TERMS = { document: "terms_of_use", version: TERMS_VERSION };
let root: Root;
let box: HTMLElement;
let sent: { body: unknown; auth: string | null }[];
let calls: string[];
let down: boolean;
let over: Record<string, unknown>;
/** What the API says when it is asked whether there is a record, and how often it was. Null: one from before that cannot say. */
let record: (() => Response | Promise<Response>) | null;
let asked: number;
const says = (agreed: boolean) => () => Response.json({ agreed, version: agreed ? TERMS_VERSION : null });
const onSignedIn = vi.fn();
/** The code of the step, on a poor connection: it arrives after this long. */
const slow = vi.hoisted(() => ({ code: 0 }));
vi.mock("../_components/TermsStep", async (real) => {
  const step = await real<typeof import("../_components/TermsStep")>();
  return { ...step, mustAsk: async (id: string) => { await new Promise((r) => setTimeout(r, slow.code)); return step.mustAsk(id); } };
});

/** Each look follows an act of its own, so what the answer changed is on the page. */
const until = (check: () => void) => vi.waitFor(async () => {
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  check();
}, 5000);
const button = (name: string) => [...box.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLButtonElement;
const tick = () => box.querySelector('[data-step="terms"] input') as HTMLInputElement;
const kept = () => JSON.parse(localStorage.getItem(KEY) ?? "null") as { sent?: boolean } | null;
async function type(selector: string, value: string) {
  const el = box.querySelector(selector) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production"); // the client checks whole answers otherwise; these stand-ins are small
  localStorage.clear();
  _resetApiForTests();
  _resetStoreForTests();
  onSignedIn.mockClear();
  sent = [];
  calls = [];
  down = false;
  over = {};
  record = null;
  asked = 0;
  _resetTermsChecks();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, "http://web.test").pathname;
    if (path === "/me/terms" && (init?.method ?? "GET") === "GET") {
      asked++;
      return record ? record() : Response.json({ error: { code: "not_found", message: "No." } }, { status: 404 });
    }
    calls.push(path);
    if (path === "/auth/otp/start") return Response.json({ sent: true, expiresInSeconds: 300, resendAfterSeconds: 30 });
    if (path === "/auth/otp/verify")
      return Response.json({
        accessToken: "made-up-access", refreshToken: "made-up-refresh", expiresAt: new Date(Date.now() + 900_000).toISOString(),
        sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(), isNewAccount: false, user: { id: ID, kind: "member", firstName: "Amani" }, ...over,
      });
    if (path === "/me/terms") {
      if (down) return Response.json({ error: { code: "unavailable", message: "Try again." } }, { status: 503 });
      sent.push({ body: JSON.parse(String(init?.body)), auth: new Headers(init?.headers).get("authorization") });
      return Response.json({ record: { ...TERMS, at: "2026-12-24T09:00:00.000Z" } }, { status: 201 });
    }
    if (path.startsWith("/auth/")) return Response.json({});
    // What the pages ask for once they open: they say that it did not load, which is enough here.
    return Response.json({ error: { code: "unavailable", message: "Try again." } }, { status: 503 });
  }));
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** Name, number and code, up to the answer of the code. */
async function signIn() {
  await act(async () => root.render(<SignIn title="First, who are you?" intro="One code." submitLabel="Send code" onSignedIn={onSignedIn} />));
  await type('input[name="given-name"]', "Amani");
  await type('input[name="tel"]', "0700000000");
  await act(async () => box.querySelector("form")!.requestSubmit());
  await until(() => expect(box.querySelector("#g-code-input")).toBeTruthy());
  await type("#g-code-input", "123456");
  await until(() => expect(!!tick() || onSignedIn.mock.calls.length > 0).toBe(true));
}

it("a full account with no record is asked, and goes on to the plan once it has ticked", async () => {
  over = { askTerms: true };
  await signIn();
  expect(box.textContent).toContain("Welcome back, Amani.One thing before you go on.");
  expect(box.textContent).toContain("I agree to the terms of use.");
  expect(button("Next").disabled).toBe(true);
  expect(onSignedIn).not.toHaveBeenCalled();
  expect(sent).toEqual([]);
  await act(async () => tick().click());
  await act(async () => button("Next").click());
  await until(() => expect(sent).toEqual([{ body: TERMS, auth: "Bearer made-up-access" }]));
  expect(onSignedIn).toHaveBeenCalledTimes(1);
  await until(() => expect(kept()?.sent).toBe(true));
});

it.each([["a guest", { user: { id: ID, kind: "guest", firstName: "Amani" } }], ["a full account with a record", {}], ["an account waiting to be deleted", { askTerms: true, user: { id: ID, kind: "member", firstName: "Amani", deleteAt: "2030-01-05T09:00:00.000Z" } }]])(
  "%s is not asked", async (_who, answer) => {
    over = answer;
    await signIn();
    expect(tick()).toBeNull();
    expect(onSignedIn).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([]);
  });

it("a write that fails holds nobody up; the next sign-in on a link sends it, and does not ask again", async () => {
  over = { askTerms: true };
  down = true;
  await signIn();
  await act(async () => tick().click());
  await act(async () => button("Next").click());
  await until(() => expect(calls).toContain("/me/terms"));
  expect(onSignedIn).toHaveBeenCalledTimes(1);
  expect(kept()?.sent).toBe(false);
  await act(async () => root.unmount());
  root = createRoot(box);
  down = false;
  onSignedIn.mockClear();
  await signIn();
  expect(tick()).toBeNull();
  expect(onSignedIn).toHaveBeenCalledTimes(1);
  await until(() => expect(sent).toHaveLength(1));
});

it("someone who does not agree can use another number: signed out, and nothing recorded or kept", async () => {
  over = { askTerms: true };
  await signIn();
  await act(async () => button("Use another number").click());
  await until(() => expect(box.querySelector('input[name="tel"]')).toBeTruthy());
  expect(calls).toContain("/auth/sign-out");
  expect(readSession()).toBeNull();
  expect(onSignedIn).not.toHaveBeenCalled();
  expect(sent).toEqual([]);
  expect(kept()).toBeNull();
});

/* ---- A link opened with a sign-in already here. ---- */

const PLAN = { planId: "p-1", title: "Dinner", occasion: null, organiserFirstName: "Wanjiru", planDate: "2030-01-05", proposedWindow: null, memberCount: 2, joinable: true, approvalNeeded: false, status: "open" } as unknown as PlanPreview;
const PARTY = {
  planId: "p-1", title: "House party", type: null, hostFirstName: "Wanjiru", planDate: "2030-01-05", window: null, areaName: "Kilimani", adultsOnly: false, plusOnesAllowed: 0,
  rsvpDeadline: null, questions: [], approvalNeeded: false, joinable: true, rsvpOpen: true, goingCount: 1, status: "open",
};
const PAGES: [string, () => React.ReactElement][] = [
  ["a plan link", () => <PlanApp code="abcdefgh12" preview={PLAN} />],
  ["a plan link that has ended", () => <PlanApp code="abcdefgh12" preview={null} gone="expired" />],
  ["a party link", () => <GuestParty code="abcdefgh12" preview={PARTY as unknown as PartyPreview} />],
  ["the made-up party link", () => <PartyApp code="abcdefgh12" preview={PARTY as unknown as MockPreview} />],
  ["a party link that has ended", () => <PartyGone />],
];
const here = (note: object | null, over: object = {}) => {
  saveSession({
    accessToken: "made-up-access", refreshToken: "made-up-refresh", expiresAt: new Date(Date.now() + 900_000).toISOString(),
    sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(), user: { id: ID, kind: "member", firstName: "Amani" }, ...over,
  } as never);
  if (note) localStorage.setItem(KEY, JSON.stringify(note));
};
const openPage = async (page: React.ReactElement) => {
  await act(async () => root.render(page));
  await act(async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); });
};

it("the sign-in on a link notes that there is no record, and one with a record notes that", async () => {
  over = { askTerms: true };
  await signIn();
  expect(kept()).toEqual({ note: "ask" });
  await act(async () => root.unmount());
  root = createRoot(box);
  over = { askTerms: false };
  await signIn();
  expect(kept()).toEqual({ note: "has" });
});

it.each(PAGES)("%s, opened by somebody who left the terms step: asked first, and the page opens after the tick", async (_what, page) => {
  here({ note: "ask" });
  await openPage(page());
  await until(() => expect(tick()).toBeTruthy());
  expect(box.textContent).toContain("Welcome back, Amani.One thing before you go on.");
  expect(calls).toEqual([]);
  await act(async () => tick().click());
  await act(async () => button("Next").click());
  await until(() => expect(sent).toHaveLength(1));
  await until(() => expect(tick()).toBeNull());
  // On as with any other sign-in that was here already: nobody is put in a plan by the tick.
  if (_what === "a plan link") {
    expect(box.textContent).toContain("Join as Amani?");
    expect(calls).toEqual(["/me/terms"]);
  } else await until(() => expect(calls.length).toBeGreaterThan(1));
});

it.each(PAGES)("%s: nobody else is asked", async (_what, page) => {
  for (const note of [null, { note: "has" }, { version: TERMS_VERSION, acceptedAt: "x", sent: true }]) {
    localStorage.clear();
    localStorage.setItem("tonightly.terms.u-someone-else", JSON.stringify({ note: "ask" }));
    here(note);
    await openPage(page());
    expect(tick()).toBeNull();
    await act(async () => root.unmount());
    root = createRoot(box);
  }
  expect(sent).toEqual([]);
});

it("somebody who does not agree can use another number there: signed out, and the page asks who they are", async () => {
  here({ note: "ask" });
  await openPage(<PlanApp code="abcdefgh12" preview={PLAN} />);
  await until(() => expect(tick()).toBeTruthy());
  await act(async () => button("Use another number").click());
  await until(() => expect(box.querySelector('input[name="tel"]')).toBeTruthy());
  expect(readSession()).toBeNull();
  expect(kept()).toBeNull();
  expect(sent).toEqual([]);
});

it("clearing a sign-in that ran out takes its note too", () => {
  here({ note: "ask" }, { sessionEndsAt: new Date(Date.now() - 1000).toISOString() });
  clearSession();
  expect(kept()).toBeNull();
});

it.each(PAGES)("%s: a tick that did not reach the API goes again when it is opened, until the API has it, and nobody is asked", async (_what, page) => {
  here({ version: TERMS_VERSION, acceptedAt: "2026-12-24T09:00:00.000Z", sent: false });
  down = true;
  const tries = () => calls.filter((c) => c === "/me/terms").length;
  for (const [n, there] of [[1, false], [2, true], [2, true]] as const) {
    await openPage(page());
    await until(() => expect(tries()).toBe(n));
    expect(tick()).toBeNull();
    await until(() => expect(kept()?.sent).toBe(there));
    await act(async () => root.unmount());
    root = createRoot(box);
    down = false;
  }
  expect(sent).toEqual([{ body: TERMS, auth: "Bearer made-up-access" }]);
});

it("when going on fails after the tick, the step says so and Next works again; the tick is sent once", async () => {
  over = { askTerms: true };
  onSignedIn.mockRejectedValueOnce(new Error("made up"));
  await signIn();
  await act(async () => tick().click());
  await act(async () => button("Next").click());
  await until(() => expect(box.querySelector('[role="alert"]')?.textContent).toBeTruthy());
  expect(button("Next").disabled).toBe(false);
  await act(async () => button("Next").click());
  await until(() => expect(onSignedIn).toHaveBeenCalledTimes(2));
  expect(box.querySelector('[role="alert"]')).toBeNull();
  await until(() => expect(sent).toHaveLength(1));
});

/* ---- The API is asked once whether there is a record, before the person is. ---- */

/** The page is closed and opened again. */
const again = async (page: React.ReactElement) => {
  await act(async () => root.unmount());
  root = createRoot(box);
  _resetTermsChecks();
  await openPage(page);
};

it.each(PAGES)("%s, signed in from before the note: with no record asked first, with one never", async (_what, page) => {
  here(null);
  record = says(false);
  await openPage(page());
  await until(() => expect(tick()).toBeTruthy());
  expect(sent).toEqual([]);
  expect(kept()).toEqual({ note: "ask" });
  localStorage.clear();
  here(null);
  record = says(true);
  await again(page());
  await until(() => expect(kept()).toEqual({ note: "has" }));
  expect(tick()).toBeNull();
  await again(page());
  expect(asked).toBe(2);
});

it.each(PAGES)("%s, opened by somebody who left the terms step here and agreed on another device: not asked again", async (_what, page) => {
  here({ note: "ask" });
  record = says(true);
  await openPage(page());
  await until(() => expect(kept()).toEqual({ note: "has" }));
  expect(tick()).toBeNull();
});

it.each<[string, () => Response]>([
  ["down", () => Response.json({ error: { code: "unavailable", message: "Try again." } }, { status: 503 })],
  ["refusing", () => Response.json({ error: { code: "session_ended", message: "No." } }, { status: 401 })],
  ["out of reach", () => { throw new TypeError("Failed to fetch"); }],
  ["not ours", () => Response.json({ hello: "wifi" })],
])("with an API that is %s, the link opens as before, nothing is noted, the sign-in stays, and the next opening asks", async (_what, answer) => {
  here(null);
  record = answer;
  await openPage(<PlanApp code="abcdefgh12" preview={PLAN} />);
  await until(() => expect(box.textContent).toContain("Join as Amani?"));
  expect(kept()).toBeNull();
  expect(readSession()?.userId).toBe(ID);
  record = says(false);
  await again(<PlanApp code="abcdefgh12" preview={PLAN} />);
  await until(() => expect(tick()).toBeTruthy());
  expect(sent).toEqual([]);
});

it("the API is not asked about a guest, or an account waiting to be deleted, also when only a renewal says so", async () => {
  record = says(false);
  const user = { id: ID, kind: "member", firstName: "Amani" };
  const leaving = { ...user, deleteAt: "2030-01-05T09:00:00.000Z" };
  for (const who of [{ ...user, kind: "guest" }, leaving]) {
    here(null, { user: who });
    await again(<PlanApp code="abcdefgh12" preview={PLAN} />);
    await until(() => expect(box.textContent).toContain("Join as Amani?"));
  }
  // Signed in here before it was set to be deleted; the renewal is the first to say so.
  here(null);
  _resetApiForTests();
  const plain = globalThis.fetch;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => String(url).endsWith("/auth/refresh")
    ? Response.json({ accessToken: "a-2", refreshToken: "r-2", expiresAt: new Date(Date.now() + 900_000).toISOString(), sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(), user: leaving })
    : plain(url, init)));
  await again(<PlanApp code="abcdefgh12" preview={PLAN} />);
  await until(() => expect(box.textContent).toContain("Join as Amani?"));
  expect(readSession()?.userId).toBe(ID);
  expect(asked).toBe(0);
  expect(tick()).toBeNull();
});

it("an answer for somebody who left meanwhile is dropped", async () => {
  here(null);
  let answer!: () => void;
  record = () => new Promise<Response>((done) => (answer = () => done(says(false)())));
  await openPage(<PlanApp code="abcdefgh12" preview={PLAN} />);
  await until(() => expect(asked).toBe(1));
  clearSession();
  here(null, { user: { id: "u-next", kind: "member", firstName: "Wanjiru" } });
  await act(async () => answer());
  await until(() => expect(box.textContent).toContain("Join as Wanjiru?"));
  expect(kept()).toBeNull();
  expect(localStorage.getItem("tonightly.terms.u-next")).toBeNull();
  expect(tick()).toBeNull();
});

it("a poor connection: one limit for the code of the step and the question together, and the next opening asks", async () => {
  here(null);
  let answer!: () => void;
  record = () => new Promise<Response>((done) => (answer = () => done(says(false)())));
  slow.code = 2000;
  const from = Date.now();
  try {
    await openPage(<PlanApp code="abcdefgh12" preview={PLAN} />);
    await vi.waitFor(async () => {
      await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
      expect(box.textContent).toContain("Join as Amani?");
    }, 8000);
    expect(Date.now() - from).toBeGreaterThan(2800);
    expect(Date.now() - from).toBeLessThan(4500);
    // The answer comes while the link is in use: noted, and nobody is taken away from it.
    await act(async () => answer());
    await until(() => expect(kept()).toEqual({ note: "ask" }));
    expect(tick()).toBeNull();
    expect(box.textContent).toContain("Join as Amani?");
  } finally {
    slow.code = 0;
  }
  // Also when no answer comes in time again: what is noted here is enough.
  await again(<PlanApp code="abcdefgh12" preview={PLAN} />);
  await until(() => expect(tick()).toBeTruthy());
  expect(asked).toBe(2);
  expect(sent).toEqual([]);
}, 20_000);

/* ---- Each link waits its own 3 seconds, and no longer. ---- */

const waiting = () => box.querySelector('[data-testid="card-loading"]');
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** The link is opened with the clock held, and the step's code is there already. */
const openHeld = async (page: React.ReactElement) => {
  await import("../_components/TermsStep");
  vi.useFakeTimers();
  await act(async () => root.render(page));
};

it.each(PAGES)("%s waits 3 seconds for an answer that does not come", async (_what, page) => {
  here(null);
  record = () => new Promise<Response>(() => undefined);
  // The step's code takes 2 of the 3 seconds, so the question's own limit ends later than the link's.
  slow.code = 2000;
  try {
    await openHeld(page());
    await pass(2999);
    expect(asked).toBe(1);
    expect(waiting()).toBeTruthy();
    expect(calls).toEqual([]);
    await pass(1);
  } finally {
    // A longer wait was set on the held clock, so it never ends from here on.
    vi.useRealTimers();
    slow.code = 0;
  }
  await until(() => expect(waiting()).toBeNull());
  expect(tick()).toBeNull();
});

it.each([["never comes", null], ["comes after 3.5 seconds", 3500]])("a party opened from an ended link opens at once when the answer %s", async (_what, after) => {
  here(null);
  let answer = () => undefined as void;
  record = () => new Promise<Response>((done) => (answer = () => done(says(false)())));
  const plain = globalThis.fetch;
  let opened = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, "http://web.test").pathname;
    if (path.endsWith("/parties") || path === "/me/parties")
      return Response.json({ parties: [{ planId: "p-1", title: "House party", planDate: "2030-01-05", window: null, status: "open", role: "guest" }] });
    if (path.includes("p-1") && ++opened === 1) return Response.json({ party: PARTY });
    return plain(url, init);
  }));
  try {
    await openHeld(<PartyGone />);
    await pass(3000);
    await pass(after ? after - 3000 : 0);
    await act(async () => answer());
    await pass(10);
    expect(button("Open")).toBeTruthy();
    await act(async () => button("Open").click());
    await pass(10);
    // The party itself asks for its details only once it has stopped waiting for the terms.
    expect(opened).toBeGreaterThan(1);
    expect(tick()).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});
