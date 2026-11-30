export interface PickedImage {
  /** A local file (native) or an object URL (web). */
  uri: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  bytes: number;
  /** The file's own name, when the platform gives one (the fixture reads posters by name). */
  name?: string;
}

export type PickResult = { kind: "picked"; image: PickedImage } | { kind: "cancelled" } | { kind: "unavailable" } | { kind: "wrong_type" } | { kind: "too_big" };

export const POSTER_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** startPosterUpload's limit (B31). */
export const POSTER_MAX_BYTES = 5 * 1024 * 1024;

export function checkImage(mime: string | undefined, bytes: number | undefined): "ok" | "wrong_type" | "too_big" {
  if (!mime || !(POSTER_TYPES as readonly string[]).includes(mime)) return "wrong_type";
  if (bytes !== undefined && bytes > POSTER_MAX_BYTES) return "too_big";
  return "ok";
}
