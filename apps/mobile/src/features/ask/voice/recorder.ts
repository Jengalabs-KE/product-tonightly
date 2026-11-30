/**
 * Recording on iOS and Android with `expo-audio`. The module is not in the app's dependencies yet
 * (apps/mobile/package.json is outside B15's folder; request in STATUS.md), so it is loaded as an
 * optional module: without it the recorder says it is unavailable and the screens offer typing.
 * Once the integrator adds `expo-audio` (and B36 the microphone purpose text), this works as is.
 */
import { useMemo } from "react";
import type { VoiceNote } from "../model/contract";
import { mimeForUri, speechOptions } from "./audioFormat";
import type { Recorder } from "./recorder.types";

// Metro treats a require inside try/catch as optional: a missing module throws here, at run time.
declare const require: (id: string) => unknown;
interface ExpoAudio {
  useAudioRecorder(options: unknown): { prepareToRecordAsync(): Promise<void>; record(): void; stop(): Promise<void>; uri: string | null };
  RecordingPresets: { HIGH_QUALITY: Record<string, unknown> };
  AudioModule: { requestRecordingPermissionsAsync(): Promise<{ granted: boolean }> };
  setAudioModeAsync(mode: { allowsRecording: boolean; playsInSilentMode: boolean }): Promise<void>;
}
let audio: ExpoAudio | null = null;
try {
  audio = require("expo-audio") as ExpoAudio;
} catch {
  audio = null;
}

const unavailable: Recorder = {
  available: false,
  requestPermission: async () => false,
  start: async () => undefined,
  stop: async () => null,
  cancel: async () => undefined,
  discard: () => undefined,
};

function useUnavailableRecorder(): Recorder {
  return unavailable;
}

type ExpoRec = ReturnType<ExpoAudio["useAudioRecorder"]>;

function expoRecorder(a: ExpoAudio, rec: ExpoRec): Recorder {
  let started = 0;
  let on = false;
  return {
      available: true,
      async requestPermission() {
        const p = await a.AudioModule.requestRecordingPermissionsAsync().catch(() => ({ granted: false }));
        return p.granted;
      },
      async start() {
        await a.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await rec.prepareToRecordAsync();
        rec.record();
        on = true;
        started = Date.now();
      },
      async stop(): Promise<VoiceNote | null> {
        if (!on) return null;
        on = false;
        await rec.stop();
        await a.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
        return rec.uri ? { uri: rec.uri, mimeType: mimeForUri(rec.uri), seconds: (Date.now() - started) / 1000 } : null;
      },
      async cancel() {
        if (on) await rec.stop().catch(() => undefined);
        on = false;
        // Back to playback, so sound is not quieter after a cancelled note (iOS).
        await a.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
      },
      // The file sits in the app's cache, which the phone clears; B15 asks for expo-file-system to delete it at once.
      discard: () => undefined,
    };
}

function useExpoAudioRecorder(): Recorder {
  const a = audio!;
  // Speech, not music: mono AAC keeps a 60-second note quick to send on a slow connection.
  const options = useMemo(() => speechOptions(a.RecordingPresets.HIGH_QUALITY), [a]);
  const rec = a.useAudioRecorder(options);
  return useMemo(() => expoRecorder(a, rec), [a, rec]);
}

export const useRecorder: () => Recorder = audio ? useExpoAudioRecorder : useUnavailableRecorder;
