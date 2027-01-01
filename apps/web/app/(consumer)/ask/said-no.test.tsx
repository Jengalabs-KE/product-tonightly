// @vitest-environment jsdom
// The API refuses a question because the person said no to Tilly after this page had read a yes: the question goes back to
// wait at the card, as on the phone, and goes out again only after a new yes. Another error is only said. Made-up words.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ call: vi.fn() }));
const session = vi.hoisted(() => ({ state: { status: "signed-in", me: { id: "u-made-up", kind: "member" } }, getToken: async () => "made-up", accountId: () => "u-made-up", signOut: async () => undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({ ...session, api }), deviceId: () => "web-made-up", errorText: () => "", hadSession: false }));
const { AskAnswer } = await import("./AskAnswer");
await (await import("@/src/consumer/me/tillyAnswer")).looked; // the page has been open for a moment

let lines: object[];
let sent = 0;
let root: Root;
let box: HTMLElement;
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  sent = 0;
  api.call.mockReset().mockImplementation(async (name: string) => (name === "listConsents" ? { consents: [{ type: "ai_assistant", granted: true, wordingVersion: "c-ai-1", at: "2026-12-01T08:00:00Z" }] } : {}));
  vi.stubGlobal("fetch", vi.fn(async () => new Response(`${JSON.stringify(lines[sent++])}\n`)));
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
  vi.unstubAllGlobals();
});
const open = async () => { await act(async () => root.render(<AskAnswer text="rooftop" />)); await settle(); };

it("a no at the API: the card comes back with no error, and only a yes sends the question again", async () => {
  lines = [{ type: "error", message: "You turned Tilly off.", code: "consent_needed" }, { type: "answer", answer: { runId: "r", kind: "clarify", question: "Which area?", buttons: [] } }];
  await open();
  expect(sent).toBe(1);
  expect(box.querySelector('[data-testid="ask-ai_assistant"]')?.textContent).toContain("Groq, Cerebras or Google Gemini");
  expect(box.querySelector('[role="alert"]')).toBeNull();
  await act(async () => [...box.querySelectorAll("button")].find((b) => b.textContent === "Allow and ask")!.click());
  await settle();
  expect(api.call.mock.calls.filter((c) => c[0] === "recordConsent").map((c) => c[1].body)).toEqual([{ type: "ai_assistant", granted: true, wordingVersion: "c-ai-1", surface: "web.ask", lastKnownAt: "2026-12-01T08:00:00.000Z" }]);
  expect(sent).toBe(2);
  expect(box.textContent).toContain("Which area?");
});

it("the account's answer is read before the card comes back: the next yes rests on that no, so one tap is enough", async () => {
  const no = { type: "ai_assistant", granted: false, wordingVersion: "c-ai-1", at: "2026-12-02T08:00:00.000Z" };
  const before = api.call.getMockImplementation()!;
  let read: (() => void) | undefined;
  // Said on another device after this page had read the yes.
  api.call.mockImplementation((name: string) => name === "listConsents" && sent ? new Promise((r) => { read = () => r({ consents: [no] }); }) : before(name));
  lines = [{ type: "error", message: "You turned Tilly off.", code: "consent_needed" }, { type: "answer", answer: { runId: "r", kind: "clarify", question: "Which area?", buttons: [] } }];
  await open();
  expect([sent, !!read]).toEqual([1, true]);
  expect(box.querySelector('[data-testid="ask-ai_assistant"]')).toBeNull();
  await act(async () => read!());
  await settle();
  await act(async () => [...box.querySelectorAll("button")].find((b) => b.textContent === "Allow and ask")!.click());
  await settle();
  expect(api.call.mock.calls.filter((c) => c[0] === "recordConsent").map((c) => c[1].body.lastKnownAt)).toEqual([no.at]);
  expect(sent).toBe(2);
});

it("another error is said, without the card", async () => {
  lines = [{ type: "error", message: "I can't answer right now." }];
  await open();
  expect(box.textContent).toContain("answer right now.");
  expect(box.querySelector('[data-testid="ask-ai_assistant"]')).toBeNull();
  expect(box.innerHTML).not.toContain("/me/privacy");
});

it("another person's question is not sent for whoever is signed in, whatever the page around it draws", async () => {
  lines = [{ type: "answer", answer: { runId: "r", kind: "clarify", question: "Which area?", buttons: [] } }];
  await act(async () => root.render(<AskAnswer text="rooftop" held={{ id: "made-up1", text: "rooftop", owner: "u-someone-else" }} />));
  await settle();
  expect(sent).toBe(0);
  expect(box.textContent).not.toContain("rooftop");
});

describe("a page that was just opened", () => {
  const answered = [{ type: "answer", answer: { runId: "r", kind: "clarify", question: "Which area?", buttons: [] } }];
  const signedIn = session.state;
  afterEach(() => { session.state = signedIn; localStorage.clear(); sessionStorage.clear(); });
  /** The page's code as a new tab loads it. */
  async function fresh() {
    vi.resetModules();
    const { AskAnswer: Page } = await import("./AskAnswer");
    const tilly = await import("@/src/consumer/me/tillyAnswer");
    await act(async () => root.render(<Page text="rooftop" />));
    await settle();
    return tilly;
  }

  it.each([["signed in", true], ["a visitor", false]])("%s: the question waits for the short look at the other tabs, and then goes by itself", async (_who, member) => {
    lines = answered;
    if (!member) session.state = { status: "signed-out" } as never;
    localStorage.setItem("tonightly.ask.visitor", "yes:c-ai-1");
    const { looked } = await fresh();
    expect(sent).toBe(0);
    await act(async () => looked);
    await settle();
    expect(sent).toBe(1);
  });

  it("another tab holds a no that the browser could not keep and the account does not have: the card, and nothing is sent", async () => {
    lines = answered;
    const { noteFor } = await import("@/src/consumer/me/tillyAnswer");
    const other = new BroadcastChannel("tilly");
    other.onmessage = ({ data }) => { if (data[0] === "?") other.postMessage(["tn.tilly-off", noteFor("u-made-up", Date.parse("2026-12-01T08:00:00Z")), true]); };
    const { looked } = await fresh();
    await act(async () => looked);
    await settle();
    other.close();
    expect(sent).toBe(0);
    expect(box.querySelector('[data-testid="ask-ai_assistant"]')).not.toBeNull();
  });
});
