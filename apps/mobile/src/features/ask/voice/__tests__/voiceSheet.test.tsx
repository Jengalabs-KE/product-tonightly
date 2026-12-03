import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { describe, expect, it, vi } from "vitest";
import type { VoiceNote } from "../../model/contract";
import { C_MIC } from "../micConsent";
import type { Recorder } from "../recorder.types";
import { ON_DEVICE_SPEECH_TO_TEXT } from "../speechToText";
import { VoiceSheet } from "../VoiceSheet";

const wrap = (ui: ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <ThemeProvider theme="light" fonts="system">{ui}</ThemeProvider>
  </SafeAreaProvider>
);

/** A recorder that says it works. Every method is a spy, so any use shows. */
function spyRecorder() {
  return {
    available: true as boolean,
    requestPermission: vi.fn(async () => true),
    start: vi.fn(async () => undefined),
    stop: vi.fn(async (): Promise<VoiceNote | null> => ({ uri: "blob:note", mimeType: "audio/webm", seconds: 2 })),
    cancel: vi.fn(async () => undefined),
    discard: vi.fn<(note: VoiceNote) => void>(),
  } satisfies Recorder;
}

function open(o: { consent?: "yes" | "no" | null; available?: boolean } = {}) {
  const recorder = spyRecorder();
  recorder.available = o.available ?? true;
  const onClose = vi.fn();
  const onConsent = vi.fn(async () => undefined);
  const onNote = vi.fn<(note: VoiceNote) => void>();
  render(wrap(<VoiceSheet open onClose={onClose} recorder={recorder} consent={o.consent ?? null} onConsent={onConsent} onNote={onNote} />));
  return { recorder, onClose, onConsent, onNote };
}

async function settle() {
  await new Promise((r) => setTimeout(r, 50));
}

function expectUntouched(t: ReturnType<typeof open>) {
  expect(t.recorder.requestPermission).not.toHaveBeenCalled();
  expect(t.recorder.start).not.toHaveBeenCalled();
  expect(t.recorder.stop).not.toHaveBeenCalled();
  expect(t.onNote).not.toHaveBeenCalled();
  expect(t.onConsent).not.toHaveBeenCalled();
  expect(screen.queryByTestId("mic-consent")).toBeNull();
  expect(screen.queryByTestId("voice-hold")).toBeNull();
}

describe("VoiceSheet: coming soon", () => {
  it("shows 'Voice is coming soon' and a Type instead button", () => {
    open();
    expect(screen.getByText(/Voice is coming soon/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Type instead" })).toBeTruthy();
  });

  it("Type instead closes it", () => {
    const t = open();
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    expect(t.onClose).toHaveBeenCalledTimes(1);
  });

  it("records nothing with a recorder that says it is available", async () => {
    const t = open({ consent: null, available: true });
    await settle();
    expectUntouched(t);
  });

  it("records nothing after an earlier yes (voice=1 path)", async () => {
    const t = open({ consent: "yes", available: true });
    await settle();
    expect(screen.getByText(/Voice is coming soon/)).toBeTruthy();
    expectUntouched(t);
  });

  it("is the same when the recorder is not available, and after an earlier no", async () => {
    const a = open({ consent: null, available: false });
    await settle();
    expect(screen.getAllByText(/Voice is coming soon/).length).toBeGreaterThan(0);
    expectUntouched(a);
    const b = open({ consent: "no", available: true });
    await settle();
    expectUntouched(b);
  });

  it("closing and unmounting never touches the recorder", async () => {
    const t = open({ consent: "yes" });
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    await settle();
    expectUntouched(t);
    expect(t.recorder.cancel).not.toHaveBeenCalled();
    expect(t.recorder.discard).not.toHaveBeenCalled();
  });

  it("renders nothing while closed", () => {
    render(wrap(<VoiceSheet open={false} onClose={() => undefined} recorder={spyRecorder()} consent="yes" onConsent={async () => undefined} onNote={() => undefined} />));
    expect(screen.queryByText(/Voice is coming soon/)).toBeNull();
  });
});

describe("no speech service and no speech-to-text module", () => {
  // Vitest runs in apps/mobile.
  const pkg = JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8")) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });

  it("the flag says no on-device module, and package.json agrees", () => {
    const stt = names.filter((n) => /speech|voice|whisper|vosk|deepgram|assemblyai|transcri/i.test(n));
    expect(ON_DEVICE_SPEECH_TO_TEXT).toBe(false);
    // If this fails, a speech module was added: check it is free and on-device, then wire it
    // (set the flag, bring back consent and hold-to-talk) and change this test.
    expect(stt).toEqual([]);
  });

  it("the sheet's code makes no network call and has no audio or consent path", () => {
    const code = readFileSync(resolve(process.cwd(), "src/features/ask/voice/VoiceSheet.tsx"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(code).not.toMatch(/\bfetch\b|XMLHttpRequest|WebSocket|requestPermission|\.start\(|onNote\(|onConsent\(|getUserMedia|expo-audio/);
  });

  it("the microphone consent words are kept for the day a free module is added", () => {
    expect(C_MIC).toBeTruthy();
  });
});
