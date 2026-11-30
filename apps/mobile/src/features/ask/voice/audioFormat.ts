/** How a phone voice note is recorded and labelled (expo-audio on iOS and Android). */

/**
 * Speech-sized AAC in an .m4a file on both phones. expo-audio's LOW_QUALITY preset records AMR-NB in a
 * .3gp file on Android (8 kHz, poor for speech-to-text, and not the "audio/mp4" we say we send), so
 * this starts from HIGH_QUALITY (AAC) and makes it mono at a speech bit rate: about 360 KB a minute.
 */
export function speechOptions(high: Record<string, unknown>): Record<string, unknown> {
  return { ...high, numberOfChannels: 1, bitRate: 48_000 };
}

/** The content type of a recorded file, from its extension. */
export function mimeForUri(uri: string): string {
  const ext = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(uri)?.[1]?.toLowerCase();
  if (ext === "3gp") return "audio/3gpp";
  if (ext === "webm") return "audio/webm";
  if (ext === "wav") return "audio/wav";
  if (ext === "caf") return "audio/x-caf";
  return "audio/mp4";
}
