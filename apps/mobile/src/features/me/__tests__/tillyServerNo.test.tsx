/**
 * The phone still shows Tilly as on, but the server has a no (turned off elsewhere): the question is refused there, and
 * the page asks again. It never says that something broke. Made-up people and places only.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { C_AI } from "../../ask/aiConsent";
import { TillyHeaderButton } from "../../ask/anywhere/TillyAnywhere";
import { contextFor } from "../../ask/anywhere/context";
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
const RUN = "0c9b1d8e-3f6a-4d2b-9a57-1e2f3a4b5c6d";
const SAID = "You turned Tilly off. To ask again, open Settings, then Permissions, and turn on \"Tilly, the AI helper\".";
/** The Ask route as the server is now: it refuses while the person's latest answer is a no. */
const server = vi.hoisted(() => ({ no: (): boolean => false, code: true, asked: [] as string[] }));
vi.mock("expo/fetch", () => ({
  fetch: async (url: string, init: RequestInit) => {
    const reply = (text: string) => ({ ok: true, status: 200, body: null, text: async () => text, json: async () => JSON.parse(text) }) as unknown as Response;
    if (url.endsWith("/ask/quota")) return reply(JSON.stringify(QUOTA));
    server.asked.push((JSON.parse(init.body as string) as { text: string }).text);
    const last = server.no()
      ? { type: "error", message: SAID, ...(server.code ? { code: "consent_needed" } : {}) }
      : { type: "answer", quota: QUOTA, answer: { kind: "clarify", runId: RUN, levelReached: 0, cached: false, question: "Which evening?", buttons: ["Tonight"] } };
    return reply(`${JSON.stringify({ type: "run", runId: RUN, quota: QUOTA })}\n${JSON.stringify(last)}\n`);
  },
}));
const { AskScreen } = await import("../../ask/AskScreen");

const calm = (ms = 40) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const press = (el: HTMLElement) => act(async () => void fireEvent.click(el));
const button = (which: "yes" | "no") => screen.getByTestId(`ask-${C_AI.type}-${which}`);
type H = Awaited<ReturnType<typeof b17Harness>>;
const record = (h: H, granted: boolean) => h.deps.api.call("recordConsent", { body: { type: C_AI.type, granted, wordingVersion: C_AI.version, surface: "web.privacy" } });
const broke = () => document.body.textContent!.match(/didn't work|couldn't answer|Try again|stopped before/i);

beforeEach(() => {
  for (const k of Object.keys(params)) delete params[k];
  server.asked = [];
  server.code = true;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** A page opened with a yes, and then Tilly is turned off on the website: this phone has not heard of it. */
async function turnedOffElsewhere(page: "ask" | "sheet") {
  const h = await b17Harness();
  await record(h, true);
  server.no = () => h.api.consent(C_AI.type) === false;
  render(h.wrap(page === "ask" ? <AskScreen /> : <TillyHeaderButton context={contextFor("place", { name: "Lantern House", id: "5c0ffee0-0000-4000-8000-0000000000a1" })} />));
  if (page === "sheet") await press(await screen.findByRole("button", { name: "Ask Tilly" }));
  await calm();
  await record(h, false);
  await press(page === "ask" ? screen.getByText("Comedy tomorrow") : screen.getByRole("button", { name: "What's on now near me" }));
  await screen.findByText(C_AI.title);
  return h;
}

describe.each(["ask", "sheet"] as const)("Tilly turned off elsewhere, on the %s", (page) => {
  it("asks again without saying that something broke; a yes sends the same question once", async () => {
    const h = await turnedOffElsewhere(page);
    expect(server.asked).toHaveLength(1);
    expect(broke()).toBeNull();
    expect(screen.queryByTestId("turn-failed")).toBeNull();
    await press(button("yes"));
    expect(await screen.findByText("Which evening?")).toBeTruthy();
    expect(server.asked).toEqual([server.asked[0], server.asked[0]]);
    expect(h.api.consent(C_AI.type)).toBe(true);
    expect(screen.queryByText(C_AI.title)).toBeNull();
  });

  it("Not now sends nothing, and the next question is asked about before it leaves", async () => {
    await turnedOffElsewhere(page);
    await press(button("no"));
    expect(await screen.findByText(C_AI.ifNo)).toBeTruthy();
    await calm();
    expect(server.asked).toHaveLength(1);
    await press(page === "ask" ? screen.getByText("Comedy tomorrow") : screen.getByRole("button", { name: "What's on now near me" }));
    await waitFor(() => expect(screen.getByText(C_AI.title)).toBeTruthy());
    expect(server.asked).toHaveLength(1);
  });
});

it.each(["ask", "sheet"] as const)("on the %s, before the first yes nothing is sent or kept; the yes is kept with the version of the text in view", async (page) => {
  const h = await b17Harness();
  server.no = () => h.api.consent(C_AI.type) === false;
  const kept = () => h.api.calls.filter((c) => c.method === "POST" && c.path === "/me/consents").map((c) => c.body as Record<string, unknown>);
  render(h.wrap(page === "ask" ? <AskScreen /> : <TillyHeaderButton context={contextFor("place", { name: "Lantern House", id: "5c0ffee0-0000-4000-8000-0000000000a1" })} />));
  if (page === "sheet") await press(await screen.findByRole("button", { name: "Ask Tilly" }));
  await calm();
  await press(page === "ask" ? screen.getByText("Comedy tomorrow") : screen.getByRole("button", { name: "What's on now near me" }));
  expect((await screen.findByTestId(`ask-${C_AI.type}`)).textContent).toBe(`${C_AI.title}${C_AI.body}${C_AI.yes}${C_AI.no}`);
  await calm();
  expect(server.asked).toEqual([]);
  expect(kept()).toEqual([]);
  await press(button("yes"));
  await waitFor(() => expect(server.asked).toHaveLength(1));
  expect(kept()).toMatchObject([{ type: C_AI.type, granted: true, wordingVersion: C_AI.version }]);
});

it("an older build, which does not know the mark, shows the server's words with the way back on", async () => {
  server.code = false;
  const h = await b17Harness();
  await record(h, true);
  server.no = () => true;
  render(h.wrap(<AskScreen />));
  await calm();
  await press(screen.getByText("Comedy tomorrow"));
  expect((await screen.findByTestId("state-error")).textContent).toContain(SAID);
});
