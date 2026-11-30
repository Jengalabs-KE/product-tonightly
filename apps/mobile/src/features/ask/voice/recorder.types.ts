import type { VoiceNote } from "../model/contract";

/** A voice recorder. One per screen; the platform file decides how it records. */
export interface Recorder {
  /** False when this build cannot record (the native audio module is not in the app yet). */
  available: boolean;
  /** Asks the phone (or browser) for the microphone. Only after our own C-MIC yes. */
  requestPermission(): Promise<boolean>;
  start(): Promise<void>;
  /** The note, or null when nothing was recorded. */
  stop(): Promise<VoiceNote | null>;
  cancel(): Promise<void>;
  /** Frees the local copy once it has been sent. */
  discard(note: VoiceNote): void;
}
