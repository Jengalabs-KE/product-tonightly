/**
 * C-AI on the Tilly sheet (the Tilly button on place, event, feed and plan screens): with the live
 * Tilly, a prompt tap is held until the person allows it, and nothing is sent after "Not now".
 * Made-up places only.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import type { ReactNode } from "react";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { Screen } from "@/src/shell/Screen";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import type { TillyPort } from "../../model/port";
import { contextFor } from "../context";

delete process.env.EXPO_PUBLIC_TILLY; // the app's own setting: live

const hold = vi.hoisted(() => ({ ask: null as null | ReturnType<typeof vi.fn> }));
vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({}), usePathname: () => "/", useFocusEffect: () => undefined, Redirect: () => null };
});
vi.mock("../../voice/recorder", () => ({
  useRecorder: () => ({ available: false, requestPermission: async () => false, start: async () => undefined, stop: async () => null, cancel: async () => undefined, discard: () => undefined }),
}));
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));
vi.mock("../../model/useTilly", async (orig) => ({
  ...(await orig<typeof import("../../model/useTilly")>()),
  useTilly: (): TillyPort => ({
    ask: hold.ask as unknown as TillyPort["ask"],
    quota: async () => ({ asksLeft: 19, asksPerDay: 20, liveLeft: 5, livePerDay: 5 }),
    feedback: async () => undefined,
  } as unknown as TillyPort),
}));

const PHONE = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const PLACE_ID = "5c0ffee0-0000-4000-8000-0000000000a1";

async function setup() {
  hold.ask = vi.fn(async () => undefined);
  const api = fakeApi();
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  const analytics = createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={PHONE}>
      <ThemeProvider theme="light" fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  render(wrap(<Screen testID="host" tilly={contextFor("place", { name: "Lantern House", id: PLACE_ID })}><Text>Body</Text></Screen>));
  fireEvent.click(await screen.findByRole("button", { name: "Ask Tilly" }));
  await screen.findByTestId("tilly-tray");
  fireEvent.click(screen.getByRole("button", { name: "What's on now near me" }));
  return { kv };
}

afterEach(() => cleanup());

describe("C-AI on the Tilly sheet", () => {
  it("holds a prompt until the person answers, and sends nothing after Not now", async () => {
    const { kv } = await setup();
    const card = await screen.findByTestId("ask-ai_assistant");
    expect(card.textContent).toContain("Groq, Cerebras or Google Gemini");
    expect(hold.ask).not.toHaveBeenCalled();
    const no = screen.getByTestId("ask-ai_assistant-no");
    await act(async () => fireEvent.click(no));
    expect(await screen.findByText("You can still explore places and plan with friends without Tilly.")).toBeTruthy();
    expect(hold.ask).not.toHaveBeenCalled();
    expect(await kv.get("tonightly.ask.ai.device")).toBe("no");
  });

  it("after Not now, two pasted addresses get their cards and Send still sends nothing", async () => {
    const { kv } = await setup();
    const no = await screen.findByTestId("ask-ai_assistant-no");
    await act(async () => fireEvent.click(no));
    const box = screen.getByRole("textbox", { name: "Ask Tilly" });
    fireEvent.change(box, { target: { value: "Which, https://www.lantern-house.example/menu or https://tickets.example/jazz?" } });
    await waitFor(() => expect(screen.getAllByTestId("card-link")).toHaveLength(2));
    const net = vi.spyOn(globalThis, "fetch");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send" })));
    expect(hold.ask).not.toHaveBeenCalled();
    expect(net).not.toHaveBeenCalled();
    expect(await kv.get("tonightly.ask.ai.device")).toBe("no");
    net.mockRestore();
  });

  it("sends the held prompt after Allow and ask", async () => {
    await setup();
    const yes = await screen.findByTestId("ask-ai_assistant-yes");
    await act(async () => fireEvent.click(yes));
    await waitFor(() => expect(hold.ask).toHaveBeenCalledTimes(1));
    expect((hold.ask!.mock.calls[0] as unknown[])[0]).toMatchObject({ text: "What's on now near me" });
  });
});
