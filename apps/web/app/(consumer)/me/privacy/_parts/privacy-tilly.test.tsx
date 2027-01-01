// @vitest-environment jsdom
// Tilly in the website's list of permissions: a no from the phone shows here, and can be turned into a yes. Made-up person.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ call: vi.fn() }));
// The same one at every drawing, as the real provider gives it: a new one would load the answers again each time.
const accountId = vi.hoisted(() => () => "u1");
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: { status: "signed-in", me: { id: "u1", kind: "member", deleteAt: null } }, api, accountId, signOut: async () => undefined }),
  errorText: () => "error",
  deviceId: () => "device-1",
}));
const { PrivacyScreen } = await import("./PrivacyScreen");
const { noteFor, noWaits, saveNoAgain } = await import("@/src/consumer/me/tillyAnswer");

let rows: { type: string; granted: boolean; wordingVersion: string; surface: string; at: string }[];
const failing = new Set<string>();
let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  rows = [];
  failing.clear();
  localStorage.clear();
  api.call.mockReset().mockImplementation(async (name: string, o?: { body: { type: string; granted: boolean; wordingVersion: string; surface: string } }) => {
    if (failing.has(name)) throw new Error("down");
    if (name === "listConsents") return { consents: rows };
    if (name === "recordConsent") { rows = [{ ...o!.body, at: new Date().toISOString() }]; return {}; }
    return new Promise(() => undefined);
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const mount = () => act(async () => root.render(<PrivacyScreen />));
const sw = () => host.querySelector<HTMLElement>('[role=switch][aria-label="Tilly, the AI helper"]')!;
const on = () => sw().getAttribute("aria-checked") === "true";
const button = (text: string) => act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === text)!.click());
const recorded = () => api.call.mock.calls.filter((c) => c[0] === "recordConsent").map((c) => c[1].body);
const body = (granted: boolean) => ({ type: "ai_assistant", granted, wordingVersion: "c-ai-1", surface: "web.privacy" });

it("a no from the phone: off; the words are shown, and the yes is recorded as the phone does; off again asks first", async () => {
  rows = [{ ...body(false), surface: "ios.settings", at: "2026-12-01T10:00:00Z" }];
  await mount();
  expect(on()).toBe(false);
  expect(host.textContent).not.toContain("You haven't answered yet");
  await act(async () => sw().click());
  expect(host.querySelector('[data-testid="ask-ai_assistant"]')!.textContent).toContain("Groq, Cerebras or Google Gemini");
  await button("Allow and ask");
  // It says which answer it rests on, so the API can refuse it if a no was saved since.
  expect(recorded()).toEqual([{ ...body(true), lastKnownAt: "2026-12-01T10:00:00.000Z" }]);
  expect(on()).toBe(true);
  await act(async () => sw().click());
  await button("Turn off");
  expect(recorded().at(-1)).toEqual(body(false));
  expect(on()).toBe(false);
  expect(host.textContent).toContain("Tilly is off.");
});

it("no answer yet: says that the first question is asked about, and Not now is recorded", async () => {
  await mount();
  expect(on()).toBe(false);
  expect(host.textContent).toContain("You haven't answered yet, so we ask you before your first question, except on a plan link.");
  await act(async () => sw().click());
  await button("Not now");
  expect(recorded()).toEqual([body(false)]);
  expect(host.textContent).not.toContain("You haven't answered yet");
  expect(host.textContent).toContain("You can still explore places and plan with friends without Tilly.");
});

it("a page that still shows an older no: Not now is saved again, over a yes given elsewhere meanwhile", async () => {
  rows = [{ ...body(false), surface: "ios.settings", at: "2026-12-01T10:00:00Z" }];
  await mount();
  rows = [{ ...body(true), surface: "ios.settings", at: "2026-12-02T10:00:00Z" }];
  await act(async () => sw().click());
  await button("Not now");
  expect(recorded()).toEqual([body(false)]);
  expect(on()).toBe(false);
});

describe("a no that could not be saved", () => {
  const LINE = "Off, not saved yet.";
  const yes = () => { rows = [{ ...body(true), at: "2026-12-01T10:00:00Z" }]; };
  async function turnOff() {
    yes();
    await mount();
    expect(on()).toBe(true);
    failing.add("recordConsent");
    await act(async () => sw().click());
    await button("Turn off");
  }

  it("shows as off and not saved yet, though the account still says yes", async () => {
    await turnOff();
    expect(on()).toBe(false);
    expect(host.textContent).toContain(LINE);
    expect(rows[0]!.granted).toBe(true);
  });

  it("is said too when the answers cannot be loaded at all", async () => {
    failing.add("listConsents");
    localStorage.setItem("tn.tilly-off", noteFor("u1"));
    await mount();
    expect(sw()).toBeNull();
    expect(host.textContent).toContain(LINE);
  });

  it("is tried again when the page is next opened, and then shows as plainly off", async () => {
    await turnOff();
    failing.clear();
    await act(async () => root.unmount());
    root = createRoot(host);
    await mount();
    expect(rows[0]!.granted).toBe(false);
    expect(localStorage.getItem("tn.tilly-off")).toBeNull();
    expect(on()).toBe(false);
    expect(host.textContent).not.toContain(LINE);
  });

  it("somebody else's is not shown", async () => {
    yes();
    localStorage.setItem("tn.tilly-off", noteFor("u2"));
    await mount();
    expect(on()).toBe(true);
    expect(host.textContent).not.toContain(LINE);
  });

  it("a yes lifts it", async () => {
    await turnOff();
    failing.clear();
    await act(async () => sw().click());
    await button("Allow and ask");
    expect(on()).toBe(true);
    expect(host.textContent).not.toContain(LINE);
    expect(localStorage.getItem("tn.tilly-off")).toBeNull();
  });

  /** Another part of the site saves it, as when the connection is back (session/TermsLater.tsx). */
  const savedElsewhere = () => act(async () => { await saveNoAgain(api as never, "u1", () => true); });
  const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); });

  it("is saved while the page stays open: the line goes by itself", async () => {
    await turnOff();
    expect(host.textContent).toContain(LINE);
    failing.clear();
    await savedElsewhere();
    await settle();
    expect(noWaits("u1")).toBe(false);
    expect(on()).toBe(false);
    expect(host.textContent).not.toContain(LINE);
  });

  it("and so does the line about the tap, beside a switch that is right", async () => {
    await turnOff();
    const CONFIRM = "We couldn't confirm that your answer was saved.";
    expect(host.textContent).toContain(CONFIRM);
    failing.clear();
    await savedElsewhere();
    await settle();
    expect(host.textContent).not.toContain(CONFIRM);
  });

  const SINCE = "There is also a yes from another device. Answer here if you want to change it.";
  /** The page is opened again, and the account holds a yes from another device that this browser had not heard of. */
  async function yesElsewhere() {
    await turnOff();
    rows = [{ ...body(true), surface: "ios.settings", at: "2026-12-03T10:00:00Z" }];
    await act(async () => root.unmount());
    root = createRoot(host);
    await mount();
    await settle();
  }

  it("a yes from another device beside it: off and not saved yet, and a sentence about that yes; once it is saved both go", async () => {
    await yesElsewhere();
    expect(host.textContent).toContain(`${LINE} No AI service gets your questions from this browser. Your other devices may not know yet. ${SINCE}`);
    expect(host.textContent).not.toContain("On now. Asks Groq"); // though the account says yes
    expect(on()).toBe(false);
    failing.clear();
    await act(async () => { await saveNoAgain(api as never, "u1", () => true); });
    await settle();
    expect(rows[0]!.granted).toBe(false);
    expect(host.textContent).toContain("Off now. Asks Groq");
    expect(host.textContent).not.toContain(LINE);
    expect(host.textContent).not.toContain(SINCE);
  });

  it("and an answer here ends it", async () => {
    await yesElsewhere();
    expect(host.textContent).toContain(SINCE);
    failing.clear();
    await act(async () => sw().click());
    await button("Allow and ask");
    expect(on()).toBe(true);
    expect(host.textContent).not.toContain(SINCE);
  });

  it("the same when the answers could not be loaded: they are there then", async () => {
    failing.add("listConsents");
    localStorage.setItem("tn.tilly-off", noteFor("u1"));
    yes();
    await mount();
    expect(sw()).toBeNull();
    failing.clear();
    await savedElsewhere();
    await settle();
    expect(on()).toBe(false);
    expect(host.textContent).not.toContain(LINE);
  });

  it("is saved in another tab: the line goes, and another tab's no comes, both without a reload", async () => {
    await turnOff();
    const tell = (newValue: string | null) => act(async () => {
      if (newValue) localStorage.setItem("tn.tilly-off", newValue); else localStorage.removeItem("tn.tilly-off");
      window.dispatchEvent(new StorageEvent("storage", { key: "tn.tilly-off", newValue }));
    });
    rows = [{ ...body(false), at: "2026-12-02T10:00:00Z" }];
    await tell(null);
    await settle();
    expect(on()).toBe(false);
    expect(host.textContent).not.toContain(LINE);
    yes();
    await tell(noteFor("u1"));
    await settle();
    expect(on()).toBe(false);
    expect(host.textContent).toContain(LINE);
  });

  it("is saved while the answers are read: a late reply that still says yes does not turn the switch on", async () => {
    yes();
    localStorage.setItem("tn.tilly-off", noteFor("u1"));
    const real = api.call.getMockImplementation()!;
    let late!: () => void;
    let reads = 0;
    api.call.mockImplementation(async (name: string, o?: never) => {
      const r = await real(name, o);
      // The page's own first read; the one that saves the no comes after it.
      if (name === "listConsents" && ++reads === 1) await new Promise<void>((go) => { late = go; });
      return r;
    });
    await mount();
    await settle();
    expect(noWaits("u1")).toBe(false);
    await act(async () => late());
    await settle();
    expect(rows[0]!.granted).toBe(false);
    expect(on()).toBe(false);
  });

  it("is saved in another tab while the answers are read, and this tab is told only later: the late yes is not believed", async () => {
    yes();
    localStorage.setItem("tn.tilly-off", noteFor("u1"));
    const real = api.call.getMockImplementation()!;
    const late: Array<() => void> = [];
    api.call.mockImplementation(async (name: string, o?: never) => {
      const r = await real(name, o);
      if (name === "listConsents" && late.length < 2) await new Promise<void>((go) => { late.push(go); });
      return r;
    });
    await mount();
    await settle();
    rows = [{ ...body(false), at: "2026-12-02T10:00:00Z" }];
    localStorage.removeItem("tn.tilly-off");
    await act(async () => late.forEach((go) => go()));
    await settle();
    expect(on()).toBe(false);
    expect(host.textContent).not.toContain(LINE);
  });
});

describe("a save with no reply in time", () => {
  const UNANSWERED = "You haven't answered yet";
  const CONFIRM = "We couldn't confirm that your answer was saved.";
  const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
  let end: { save: () => void; lose: () => void };
  /** The person taps, and the limit passes in a moment. */
  async function tap(granted: boolean) {
    const real = globalThis.setTimeout;
    const spy = vi.spyOn(globalThis, "setTimeout").mockImplementation(((f: () => void, ms?: number, ...a: []) => real(f, ms === 15_000 ? 20 : ms, ...a)) as never);
    const usual = api.call.getMockImplementation()!;
    api.call.mockImplementation((name: string, o?: { body: { granted: boolean } }) => name !== "recordConsent" ? usual(name, o) : new Promise((ok, no) => {
      end = { save: () => { const row = { ...o!.body, at: new Date().toISOString() }; rows = [row as never]; ok({ consent: row }); }, lose: () => no(new Error("lost")) };
    }));
    await mount();
    await act(async () => sw().click());
    await button(granted ? "Allow and ask" : on() ? "Turn off" : "Not now");
    await wait(60);
    spy.mockRestore();
  }

  it("a yes: nobody knows, and the page says no more than that; when the answer is there after all it shows it, without a reload", async () => {
    await tap(true);
    // Without a reason: nobody knows that it failed.
    expect(host.querySelector('[role="alert"]')!.textContent).toBe(`${CONFIRM} Try again in a moment.`);
    expect(host.textContent).not.toContain(UNANSWERED);
    expect(sw().hasAttribute("disabled")).toBe(false);
    await act(async () => end.save());
    await wait(5);
    expect(on()).toBe(true);
    expect(host.textContent).not.toContain(CONFIRM);
    expect(host.textContent).not.toContain(UNANSWERED);
  });

  it("it is still not known after a reload: the page does not say that the person has not answered", async () => {
    await tap(true);
    await act(async () => root.unmount());
    root = createRoot(host);
    await mount();
    expect(on()).toBe(false);
    expect(host.textContent).not.toContain(UNANSWERED);
  });

  it("lost in the end: the line stays", async () => {
    await tap(true);
    await act(async () => end.lose());
    await wait(5);
    expect(host.textContent).toContain(CONFIRM);
    expect(on()).toBe(false);
  });

  it("a no: off, and not saved yet; when it is saved after all, plainly off", async () => {
    rows = [{ ...body(true), at: "2026-12-01T10:00:00Z" }];
    await tap(false);
    expect(on()).toBe(false);
    expect(host.textContent).toContain(CONFIRM);
    expect(host.textContent).toContain("Off, not saved yet.");
    await act(async () => end.save());
    await wait(5);
    expect(on()).toBe(false);
    expect(host.textContent).not.toContain(CONFIRM);
    expect(host.textContent).not.toContain("Off, not saved yet.");
  });

  it("a no that holds on over a yes that is out is not called unsaved, though the account shows that yes for a moment", async () => {
    rows = [{ ...body(true), at: "2026-12-01T10:00:00Z" }];
    localStorage.setItem("tn.tilly-off", `${noteFor("u1")}@${Date.now()}`);
    localStorage.setItem("tn.tilly-yes", noteFor("u1"));
    api.call.mockImplementation(async (name: string) => name === "listConsents" ? { consents: rows } : Promise.reject(new Error("down")));
    await mount();
    expect(on()).toBe(false);
    expect(host.textContent).not.toContain("Off, not saved yet.");
  });
});

it("only the reply to a yes was lost: the switch shows it, and no line says that nobody knows", async () => {
  await mount();
  const usual = api.call.getMockImplementation()!;
  api.call.mockImplementation(async (name: string, o?: never) => {
    const r = await usual(name, o);
    if (name === "recordConsent") throw new Error("reply lost");
    return r;
  });
  await act(async () => sw().click());
  await button("Allow and ask");
  await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
  expect(on()).toBe(true);
  expect(host.textContent).not.toContain("We couldn't confirm");
});

it("a yes that the API refuses, as a no was said on the phone meanwhile: off, with the reason alone", async () => {
  await mount();
  const usual = api.call.getMockImplementation()!;
  api.call.mockImplementation(async (name: string, o?: never) => {
    if (name !== "recordConsent") return usual(name, o);
    rows = [{ ...body(false), surface: "ios.settings", at: "2026-12-02T10:00:00Z" }];
    throw Object.assign(new Error("since"), { status: 409, code: "answered_since" });
  });
  await act(async () => sw().click());
  await button("Allow and ask");
  await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
  expect(on()).toBe(false);
  expect(host.querySelector('[role="alert"]')!.textContent).toBe("error"); // errorText's words, here a stand-in
});

it("only the reply to a no was lost: the page sees it in the account and does not call it unsaved", async () => {
  await mount();
  const usual = api.call.getMockImplementation()!;
  api.call.mockImplementation(async (name: string, o?: never) => {
    const r = await usual(name, o);
    if (name === "recordConsent") throw new Error("reply lost");
    return r;
  });
  await act(async () => sw().click());
  await button("Not now");
  await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
  expect(on()).toBe(false);
  expect(host.textContent).not.toContain("Off, not saved yet.");
  expect(noWaits("u1")).toBe(false);
});
