/**
 * Photos and voice for the Take composer, behind one small interface so the screens can be tested
 * without a phone (tests pass their own).
 *
 * Photos: picked from the library (the system picker needs no library permission), then re-drawn
 * as a new JPEG at most 1,600 px wide. Re-drawing keeps only the pixels, so the location and camera
 * data in the original file never leave the phone (B30 request 7: "strip location data before upload").
 */
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { cacheDirectory, deleteAsync } from "expo-file-system/legacy";
import { launchImageLibraryAsync } from "expo-image-picker";
import { Accuracy, getCurrentPositionAsync, requestForegroundPermissionsAsync } from "expo-location";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Upload } from "../me/data/types";
import { inCache } from "./files";
import { MAX_VOICE_SECONDS } from "./model";

export interface Media {
  /** Up to `max` photos the person picked, or [] when they cancelled. */
  pickPhotos(max: number): Promise<string[]>;
  /** A clean copy (no location or camera data), with its size. */
  cleanPhoto(uri: string): Promise<{ uri: string; bytes: number }>;
  /** A local file's size in bytes. */
  size(uri: string): Promise<number>;
  /** Sends a local file to a signed upload URL. */
  upload(u: Upload, uri: string, contentType: string): Promise<void>;
  /** Asks the phone for the microphone (only after our C-MIC yes). */
  micPermission(): Promise<boolean>;
  /** Asks the phone for location while in use (only after our C-LOC yes). */
  locationPermission(): Promise<boolean>;
  /** Where the phone is now, once; never stored by the app. */
  here(): Promise<{ lat: number; lng: number; accuracyM: number } | null>;
  /**
   * Deletes a file this app made on the phone (a voice recording, a picked or re-drawn photo), so
   * nothing stays behind after it is sent or dropped (C-MIC: "the recording is deleted"). Only files
   * in the app's own cache folder; never fails.
   */
  discard(uri: string): Promise<void>;
}

async function fileBytes(uri: string): Promise<Blob> {
  const r = await fetch(uri);
  return r.blob();
}

export const phoneMedia: Media = {
  async pickPhotos(max) {
    const r = await launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: max, exif: false, quality: 1 });
    if (r.canceled) return [];
    return r.assets.slice(0, max).map((a) => a.uri);
  },
  async cleanPhoto(uri) {
    // Drawn again in every case (that is what drops the location data); made smaller only when wider.
    const first = await ImageManipulator.manipulate(uri).renderAsync();
    const ref = first.width > 1600 ? await ImageManipulator.manipulate(uri).resize({ width: 1600 }).renderAsync() : first;
    const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    const blob = await fileBytes(out.uri);
    return { uri: out.uri, bytes: blob.size };
  },
  async size(uri) {
    return (await fileBytes(uri)).size;
  },
  async upload(u, uri, contentType) {
    const blob = await fileBytes(uri);
    const r = await fetch(u.uploadUrl, { method: u.method, headers: { ...u.headers, "content-type": contentType }, body: blob });
    if (!r.ok) throw new Error(`upload failed (${r.status})`);
  },
  async micPermission() {
    const p = await requestRecordingPermissionsAsync();
    return p.granted;
  },
  async locationPermission() {
    const p = await requestForegroundPermissionsAsync();
    return p.granted;
  },
  async here() {
    try {
      const p = await getCurrentPositionAsync({ accuracy: Accuracy.Balanced });
      return { lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: Math.min(100_000, Math.max(0, p.coords.accuracy ?? 1000)) };
    } catch {
      return null;
    }
  },
  async discard(uri) {
    if (!inCache(uri, cacheDirectory)) return;
    await deleteAsync(uri, { idempotent: true }).catch(() => undefined);
  },
};

const MediaCtx = createContext<Media>(phoneMedia);
export const MediaProvider = MediaCtx.Provider;
export const useMedia = (): Media => useContext(MediaCtx);

export type VoiceState = { recording: boolean; seconds: number };
export type VoiceResult = { uri: string; seconds: number } | null;

/**
 * Hold to talk, up to 60 seconds (docs/product/06 G4). `start()` begins; `stop()` (or the 60-second
 * cap) ends it and calls `onDone` with the file and its length, or null when nothing usable was
 * recorded (under one second, or the recorder failed).
 */
export function useVoice(onDone: (r: VoiceResult) => void): { state: VoiceState; start: () => Promise<boolean>; stop: () => Promise<void> } {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const media = useMedia();
  const [state, setState] = useState<VoiceState>({ recording: false, seconds: 0 });
  const started = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  const clear = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  // Let go while the recorder is still starting: stop as soon as it has started.
  const starting = useRef(false);
  const stopWhenStarted = useRef(false);
  const stop = useCallback(async () => {
    if (starting.current) {
      stopWhenStarted.current = true;
      return;
    }
    if (started.current === null) return;
    const seconds = Math.min(MAX_VOICE_SECONDS, Math.round((Date.now() - started.current) / 1000));
    started.current = null;
    clear();
    setState({ recording: false, seconds });
    let uri: string | null = null;
    try {
      await recorder.stop();
      uri = recorder.uri;
    } catch {
      uri = null;
    }
    // Too short to use: the file is dropped from the phone at once (the caller discards a used one).
    if (uri && seconds < 1) void media.discard(uri);
    done.current(uri && seconds >= 1 ? { uri, seconds } : null);
  }, [recorder, media]);
  const stopRef = useRef(stop);
  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  const start = useCallback(async () => {
    if (starting.current || started.current !== null) return true;
    starting.current = true;
    stopWhenStarted.current = false;
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      starting.current = false;
      return false;
    }
    starting.current = false;
    started.current = Date.now();
    setState({ recording: true, seconds: 0 });
    clear();
    timer.current = setInterval(() => {
      if (started.current === null) return;
      const s = Math.round((Date.now() - started.current) / 1000);
      setState({ recording: true, seconds: s });
      if (s >= MAX_VOICE_SECONDS) void stopRef.current();
    }, 250);
    if (stopWhenStarted.current) {
      stopWhenStarted.current = false;
      void stopRef.current();
    }
    return true;
  }, [recorder]);

  useEffect(() => clear, []);
  return { state, start, stop };
}
