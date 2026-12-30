// @vitest-environment jsdom
// Tilly in the website's list of permissions: a no from the phone shows here, and can be turned into a yes. Made-up person.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: { status: "signed-in", me: { id: "u1", kind: "member", deleteAt: null } }, api, signOut: async () => undefined }),
  errorText: () => "error",
  deviceId: () => "device-1",
}));
const { PrivacyScreen } = await import("./PrivacyScreen");

let rows: { type: string; granted: boolean; wordingVersion: string; surface: string; at: string }[];
let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  rows = [];
  api.call.mockReset().mockImplementation(async (name: string, o?: { body: { type: string; granted: boolean; wordingVersion: string; surface: string } }) => {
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
  expect(recorded()).toEqual([body(true)]);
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
  expect(host.textContent).toContain("You haven't answered yet, so we ask you before your first question.");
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
