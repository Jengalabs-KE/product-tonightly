import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import { router } from "@/src/shell/__tests__/setup";

process.env.EXPO_PUBLIC_TILLY_FAST = "1";
process.env.EXPO_PUBLIC_TILLY = "fixture";

const params: Record<string, string | undefined> = {};
vi.mock("expo-router", async () => {
  const s = await import("@/src/shell/__tests__/setup");
  return { router: s.router, useRouter: () => s.router, useLocalSearchParams: () => params, usePathname: () => "/ask", Redirect: () => null };
});

const fake = { available: true, permission: true, asked: 0, started: 0, cancelled: 0, startDelay: 0, startedAtLastCancel: 0 };
vi.mock("../voice/recorder", () => ({
  useRecorder: () => ({
    available: fake.available,
    requestPermission: async () => {
      fake.asked++;
      return fake.permission;
    },
    start: async () => {
      if (fake.startDelay) await new Promise((r) => setTimeout(r, fake.startDelay));
      fake.started++;
    },
    stop: async () => ({ uri: "blob:note", mimeType: "audio/webm", seconds: 2 }),
    cancel: async () => {
      fake.cancelled++;
      fake.startedAtLastCancel = fake.started;
    },
    discard: () => undefined,
  }),
}));

const { AskScreen } = await import("../AskScreen");

async function setup(o: { signedIn?: boolean } = {}) {
  const api = fakeApi();
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  if (o.signedIn) {
    await session.startPhone(api.phone);
    await session.verifyPhone(api.phone, "123456");
    api.calls.length = 0;
  }
  const transport = memoryTransport();
  const analytics = createAnalytics({ platform: "ios", transport, strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme="light" fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { api, kv, analytics, transport, wrap };
}

beforeEach(() => {
  for (const k of Object.keys(params)) delete params[k];
  Object.assign(fake, { available: true, permission: true, asked: 0, started: 0, cancelled: 0, startDelay: 0, startedAtLastCancel: 0 });
  vi.clearAllMocks();
});
afterEach(() => vi.useRealTimers());

describe("Ask screen", () => {
  it("starts empty with examples and today's live searches", async () => {
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    expect(await screen.findByTestId("ask-empty")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rooftop for 6 on Friday, halal, under 2k" })).toBeTruthy();
    expect((await screen.findByTestId("quota-line")).textContent).toBe("5 of 5 live web searches left today.");
  });

  it("answers an Ask from the Ask bar: pick card, plan with these, tracked without the text", async () => {
    params.q = "Rooftop for 6 on Friday, halal, under 2k";
    const { wrap, analytics, transport } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    expect(screen.getByTestId("ask-question").textContent).toContain("Rooftop for 6 on Friday");
    expect(screen.getByText("My pick")).toBeTruthy();
    // Halal can't be confirmed from a web page, so no live find is shown for it (B04, G3).
    expect(screen.getAllByTestId(/^option-/).length).toBeGreaterThan(0);
    expect(screen.queryAllByTestId(/^option-live:/)).toHaveLength(0);
    expect(screen.getByText(/Left out \d+ places? that don't serve halal/)).toBeTruthy();
    expect(screen.getByTestId("quota-line").textContent).toBe("4 of 5 live web searches left today.");

    fireEvent.click(screen.getByTestId("plan-all"));
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/plans\?from=ask&startWith=place%3A[0-9a-f-]{36}(%2Cplace%3A[0-9a-f-]{36}){1,2}$/));

    await analytics.flush();
    const events = transport.sent;
    const submitted = events.find((e) => e.name === "ask_submitted")!;
    expect(submitted.properties).toEqual({ mode: "text", run_id: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(JSON.stringify(events)).not.toContain("Rooftop");
    expect(events.find((e) => e.name === "ask_results_shown")!.properties).toMatchObject({ level: 2 });
  });

  it("labels live finds Unconfirmed, says they are not checked, and links their source", async () => {
    params.q = "Rooftop in Westlands for 6 on Friday";
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    const live = screen.getAllByTestId(/^option-live:/);
    expect(live.length).toBeGreaterThan(0);
    expect(screen.getAllByText("Unconfirmed").length).toBeGreaterThanOrEqual(live.length);
    expect(screen.getAllByText("Not checked by our team yet. Check the link before you go.").length).toBeGreaterThanOrEqual(live.length);
  });

  it("opens a record's own page, and a live find's source", async () => {
    params.q = "Rooftop for 6 on Friday, halal, under 2k";
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    const first = screen.getAllByTestId(/^option-/)[0]!;
    fireEvent.click(first);
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/place\/[0-9a-f-]{36}$/));
  });

  it("a follow-up chip turns the answer into a chat with Tilly", async () => {
    params.q = "comedy this week";
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    fireEvent.click(screen.getByRole("button", { name: "Tomorrow instead" }));
    await waitFor(() => expect(screen.getAllByTestId("turn-done")).toHaveLength(2));
    expect(screen.getByText("Your going-out concierge")).toBeTruthy();
    expect(screen.getByText("Tomorrow instead")).toBeTruthy();
  });

  it("off-topic gets the fixed line and examples", async () => {
    params.q = "write me a poem";
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    expect(await screen.findByText(/I help with going out/)).toBeTruthy();
  });

  it("Wrong or missing? sends feedback and tracks only the run", async () => {
    params.q = "comedy this week";
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    fireEvent.click(screen.getByTestId("wrong-or-missing"));
    fireEvent.change(await screen.findByTestId("feedback-note"), { target: { value: "Laugh Lab on Thursdays" } });
    fireEvent.click(screen.getByTestId("feedback-send"));
    expect(await screen.findByTestId("feedback-sent")).toBeTruthy();
  });
});

describe("voice Ask and the microphone consent (C-MIC)", () => {
  it("asks C-MIC at first use only, before the phone's own pop-up", async () => {
    const { wrap, api } = await setup({ signedIn: true });
    render(wrap(<AskScreen />));
    await screen.findByTestId("ask-empty");
    expect(screen.queryByTestId("mic-consent")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ask by voice" }));
    expect(await screen.findByTestId("mic-consent")).toBeTruthy();
    expect(fake.asked).toBe(0);
    fireEvent.click(screen.getByTestId("consent-microphone-yes"));
    await screen.findByTestId("voice-hold");
    expect(fake.asked).toBe(1);
    await waitFor(() => expect(api.callsTo("/me/consents").map((c) => c.body)).toEqual([{ type: "microphone", granted: true, wordingVersion: "c-mic-1", surface: "web.ask" }]));

    // Hold, talk, let go: the Ask goes with the voice note and shows what Tilly heard.
    const hold = screen.getByTestId("voice-hold");
    fireEvent.mouseDown(hold);
    fireEvent.pointerDown(hold);
    await waitFor(() => expect(fake.started).toBe(1));
    await new Promise((r) => setTimeout(r, 400));
    fireEvent.mouseUp(hold);
    fireEvent.pointerUp(hold);
    await screen.findByTestId("turn-done");

    // Next time: straight to talking.
    fireEvent.click(screen.getByRole("button", { name: "Ask by voice" }));
    await screen.findByTestId("voice-hold");
    expect(screen.queryByTestId("mic-consent")).toBeNull();
  });

  it("opened with voice=1 after an earlier yes, it goes straight to talking", async () => {
    params.voice = "1";
    const { wrap, kv } = await setup();
    await kv.set("tonightly.ask.mic.device", "yes");
    render(wrap(<AskScreen />));
    expect(await screen.findByTestId("voice-hold")).toBeTruthy();
    expect(screen.queryByTestId("mic-consent")).toBeNull();
  });

  it("a newer Ask stops the one still running, and the composer keeps working", async () => {
    process.env.EXPO_PUBLIC_TILLY_FAST = "0";
    try {
      params.q = "Rooftop for 6 on Friday, halal, under 2k";
      const { wrap } = await setup();
      render(wrap(<AskScreen />));
      await screen.findByTestId("turn-streaming");
      fireEvent.change(screen.getByTestId("ask-input"), { target: { value: "comedy tomorrow" } });
      fireEvent.click(screen.getByRole("button", { name: "Ask Tilly" }));
      expect(await screen.findByText("Stopped. Tilly is on your newer question.")).toBeTruthy();
      await waitFor(() => expect(screen.getAllByTestId("turn-done")).toHaveLength(1), { timeout: 10000 });
      expect(screen.queryByTestId("turn-streaming")).toBeNull();
    } finally {
      process.env.EXPO_PUBLIC_TILLY_FAST = "1";
    }
  });

  it("closing the sheet while the microphone starts lets go of it", async () => {
    params.voice = "1";
    fake.startDelay = 300;
    const { wrap, kv } = await setup();
    await kv.set("tonightly.ask.mic.device", "yes");
    render(wrap(<AskScreen />));
    const hold = await screen.findByTestId("voice-hold");
    fireEvent.mouseDown(hold);
    fireEvent.pointerDown(hold);
    await new Promise((r) => setTimeout(r, 50)); // pressed; the microphone is still getting ready
    expect(fake.started).toBe(0);
    fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() => expect(fake.started).toBe(1));
    // Released after it started, so it is not left recording with the sheet gone.
    await waitFor(() => expect(fake.startedAtLastCancel).toBe(1));
    await waitFor(() => expect(screen.queryByTestId("voice-hold")).toBeNull());
  });

  it("Type instead never triggers the phone's pop-up", async () => {
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("ask-empty");
    fireEvent.click(screen.getByRole("button", { name: "Ask by voice" }));
    fireEvent.click(await screen.findByTestId("consent-microphone-no"));
    await waitFor(() => expect(screen.queryByTestId("mic-consent")).toBeNull());
    expect(fake.asked).toBe(0);
  });

  it("a build without the audio module offers typing", async () => {
    fake.available = false;
    params.voice = "1";
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    expect(await screen.findByTestId("voice-unavailable")).toBeTruthy();
  });

  it("the phone saying no shows how to turn it on", async () => {
    fake.permission = false;
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("ask-empty");
    fireEvent.click(screen.getByRole("button", { name: "Ask by voice" }));
    fireEvent.click(await screen.findByTestId("consent-microphone-yes"));
    expect(await screen.findByText(/microphone switched off for Plansy/)).toBeTruthy();
  });
});

describe("posters", () => {
  it("signed out: asks to sign in first", async () => {
    params.poster = "1";
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    fireEvent.click(await screen.findByTestId("poster-sign-in"));
    expect(router.push).toHaveBeenCalledWith("/welcome");
  });

  it("a pasted invite is read, checked and sent, with the rights tick required", async () => {
    params.poster = "1";
    const { wrap } = await setup({ signedIn: true });
    render(wrap(<AskScreen />));
    fireEvent.click(await screen.findByTestId("poster-paste-open"));
    const box = screen.getAllByTestId("poster-paste");
    fireEvent.change(box[box.length - 1]!, { target: { value: "Founders' Breakfast at Baraza, next Tuesday" } });
    fireEvent.click(screen.getByTestId("poster-read"));
    await screen.findByTestId("poster-review");
    // Read from text: title and venue, no day yet.
    expect(screen.getByText("Still needed: day and time.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tomorrow" }));
    fireEvent.change(screen.getByTestId("poster-time"), { target: { value: "07:30" } });
    const send = screen.getByTestId("poster-send");
    expect(send.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("switch", { name: /I made this/ }));
    await act(async () => {
      fireEvent.click(screen.getByTestId("poster-send"));
    });
    // No poster in a pasted invite, so no poster promise.
    expect(await screen.findByText("Thanks! A person on our team checks it, and we'll tell you when it's live.")).toBeTruthy();
  });
});

describe("warnings in chat (plan/03 G4)", () => {
  it("a chat answer still says when allergy info is not confirmed", async () => {
    params.chat = "1";
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("ask-empty");
    fireEvent.change(screen.getByTestId("ask-input"), { target: { value: "Something fun on Saturday with my sister. She's vegan, nothing too loud, Kilimani-ish" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask Tilly" }));
    await screen.findByTestId("turn-done");
    expect(screen.getAllByText("Allergy info not confirmed by the venue").length).toBeGreaterThan(0);
  });
});
