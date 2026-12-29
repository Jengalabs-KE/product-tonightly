/**
 * Two things on the live Tilly, on the Ask page and on the sheet: turning her off stops the question that is on its
 * way, and what the server says when it cannot answer is shown as it came. Made-up people and places only.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { C_AI } from "../../ask/aiConsent";
import { TillyHeaderButton, WORDS } from "../../ask/anywhere/TillyAnywhere";
import { contextFor } from "../../ask/anywhere/context";
import { choose } from "../data/choices";
import { b17Harness } from "./harness";

delete process.env.EXPO_PUBLIC_TILLY; // the app's own setting: live

const params: Record<string, string | undefined> = {};
vi.mock("expo-router", async () => {
  const { router } = await import("@/src/shell/__tests__/setup");
  return { router, useRouter: () => router, useLocalSearchParams: () => params, usePathname: () => "/ask", useFocusEffect: () => undefined, Redirect: () => null };
});
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));
vi.mock("../../ask/voice/recorder", () => ({
  useRecorder: () => ({ available: false, requestPermission: async () => false, start: async () => undefined, stop: async () => null, cancel: async () => undefined, discard: () => undefined }),
}));

const QUOTA = { asksLeft: 19, asksPerDay: 20, liveLeft: 5, livePerDay: 5 };
const PAUSED = "Tilly is off for now. You can still explore places and events.";
/** The Ask route: `error` answers with that line at once; without it the answer never comes until the phone stops it. */
const server = vi.hoisted(() => ({ error: null as string | null, signals: [] as AbortSignal[] }));
vi.mock("expo/fetch", () => ({
  fetch: (url: string, init: RequestInit) => {
    const reply = (text: string) => ({ ok: true, status: 200, body: null, text: async () => text, json: async () => JSON.parse(text) }) as unknown as Response;
    if (url.endsWith("/ask/quota")) return Promise.resolve(reply(JSON.stringify(QUOTA)));
    server.signals.push(init.signal!);
    if (server.error) return Promise.resolve(reply(`${JSON.stringify({ type: "error", message: server.error })}\n`));
    return new Promise<Response>((_yes, no) => init.signal!.addEventListener("abort", () => no(Object.assign(new Error("stopped"), { name: "AbortError" }))));
  },
}));
const { AskScreen } = await import("../../ask/AskScreen");

const calm = (ms = 40) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const press = (el: HTMLElement) => act(async () => void fireEvent.click(el));

beforeEach(() => {
  for (const k of Object.keys(params)) delete params[k];
  server.error = null;
  server.signals = [];
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

async function asked(page: "ask" | "sheet") {
  const h = await b17Harness();
  const record = (granted: boolean) => h.deps.api.call("recordConsent", { body: { type: C_AI.type, granted, wordingVersion: C_AI.version, surface: "test" } });
  await record(true);
  render(h.wrap(page === "ask" ? <AskScreen /> : <TillyHeaderButton context={contextFor("place", { name: "Lantern House", id: "5c0ffee0-0000-4000-8000-0000000000a1" })} />));
  if (page === "sheet") await press(await screen.findByRole("button", { name: "Ask Tilly" }));
  await calm();
  await press(page === "ask" ? screen.getByText("Comedy tomorrow") : screen.getByRole("button", { name: "What's on now near me" }));
  await calm();
  expect(server.signals).toHaveLength(1);
  return { record };
}

describe.each(["ask", "sheet"] as const)("on the %s", (page) => {
  it("turning Tilly off stops the question that is on its way", async () => {
    const { record } = await asked(page);
    expect(server.signals[0]!.aborted).toBe(false);
    // As Permissions does it: kept from the tap, then saved.
    await act(async () => void choose({ about: "consent", field: C_AI.type, value: false, what: "turning off Tilly", run: async () => (await record(false)).consent }));
    await calm();
    expect(server.signals[0]!.aborted).toBe(true);
    expect(screen.queryByTestId("tilly-loading")).toBeNull();
    expect(document.body.textContent).not.toMatch(/couldn't answer|didn't work on our side/);
    // There is no newer question to point to.
    expect(screen.getByText(/^Stopped\./).textContent).toBe("Stopped.");
    expect(server.signals).toHaveLength(1);
  });
});

it("the sheet shows what the server said at a pause, not its own line", async () => {
  server.error = PAUSED;
  await asked("sheet");
  const state = await screen.findByTestId("tilly-state-error");
  expect(state.textContent).toContain(PAUSED);
  expect(state.textContent).not.toContain(WORDS.error);
});
