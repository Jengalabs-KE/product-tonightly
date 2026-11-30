/** Recording in a browser (Expo web, previews): the standard MediaRecorder. */
import { useMemo } from "react";
import type { VoiceNote } from "../model/contract";
import type { Recorder } from "./recorder.types";

type MR = { start(): void; stop(): void; state: string; mimeType: string; ondataavailable: ((e: { data: Blob }) => void) | null; onstop: (() => void) | null };

export function webRecorder(): Recorder {
  const g = globalThis as unknown as { navigator?: { mediaDevices?: { getUserMedia?: (c: object) => Promise<MediaStream> } }; MediaRecorder?: new (s: MediaStream) => MR };
  const available = Boolean(g.navigator?.mediaDevices?.getUserMedia && g.MediaRecorder);
  let stream: MediaStream | null = null;
  let rec: MR | null = null;
  let chunks: Blob[] = [];
  let started = 0;
  const release = () => {
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
  };
  return {
    available,
    // Asks the browser, then lets go at once: the microphone is open only while someone holds to talk.
    async requestPermission() {
      if (!available) return false;
      try {
        const probe = await g.navigator!.mediaDevices!.getUserMedia!({ audio: true });
        probe.getTracks().forEach((t) => t.stop());
        return true;
      } catch {
        return false;
      }
    },
    async start() {
      if (!stream) stream = await g.navigator!.mediaDevices!.getUserMedia!({ audio: true });
      chunks = [];
      rec = new g.MediaRecorder!(stream);
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.start();
      started = Date.now();
    },
    async stop(): Promise<VoiceNote | null> {
      const r = rec;
      rec = null;
      if (!r || r.state === "inactive") return null;
      const seconds = (Date.now() - started) / 1000;
      await new Promise<void>((res) => {
        r.onstop = () => res();
        r.stop();
      });
      release();
      if (!chunks.length) return null;
      const type = r.mimeType || "audio/webm";
      const blob = new Blob(chunks, { type });
      return { uri: URL.createObjectURL(blob), mimeType: type.split(";")[0]!, seconds };
    },
    async cancel() {
      if (rec && rec.state !== "inactive") rec.stop();
      rec = null;
      chunks = [];
      release();
    },
    discard(note) {
      if (note.uri.startsWith("blob:")) URL.revokeObjectURL(note.uri);
    },
  };
}

export function useRecorder(): Recorder {
  return useMemo(() => webRecorder(), []);
}
