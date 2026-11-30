/**
 * Choosing a poster on iOS and Android with `expo-image-picker` (the photo library, no camera roll
 * access beyond the one photo picked). Not in the app's dependencies yet (request in STATUS.md), so
 * it loads as an optional module; without it the poster sheet offers "paste a link or message".
 */
import { checkImage, type PickResult } from "./pick.types";

declare const require: (id: string) => unknown;
interface ImagePicker {
  launchImageLibraryAsync(o: { mediaTypes: string[]; quality: number; allowsMultipleSelection: boolean; exif: boolean }): Promise<{
    canceled: boolean;
    assets: Array<{ uri: string; mimeType?: string; fileSize?: number; fileName?: string | null }> | null;
  }>;
}
let picker: ImagePicker | null = null;
try {
  picker = require("expo-image-picker") as ImagePicker;
} catch {
  picker = null;
}

export const canPick = picker !== null;

export async function pickPoster(): Promise<PickResult> {
  if (!picker) return { kind: "unavailable" };
  // exif: false, so no location from the photo reaches us (plan/01: uploads are stripped of location).
  const r = await picker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsMultipleSelection: false, exif: false });
  const a = r.canceled ? null : r.assets?.[0];
  if (!a) return { kind: "cancelled" };
  const ok = checkImage(a.mimeType, a.fileSize);
  if (ok !== "ok") return { kind: ok };
  return { kind: "picked", image: { uri: a.uri, mimeType: a.mimeType as "image/jpeg", bytes: a.fileSize ?? 0, name: a.fileName ?? undefined } };
}
