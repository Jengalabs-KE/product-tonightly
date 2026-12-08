/**
 * pt41: the shared album on the night of a plan that has happened, behind one small port so the
 * screen can be tested without a phone or a server (tests pass their own).
 *
 * Adding a photo: the consent tick, then the system picker (no library permission needed), then the
 * photo is re-drawn as a new JPEG at most 1,600 px wide. Re-drawing keeps only the pixels, so the
 * location and camera data in the original never leave the phone (as Takes do, B30 request 7). Then
 * a one-time link, the upload, and "done", where the API checks and strips the file again.
 * The phone's own modules are loaded only when someone adds a photo.
 */
import { ALBUM_LIMITS, type AlbumUpload, type AlbumView, type Client } from "@tonightly/contracts";

export class AlbumError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AlbumError";
  }
}

/** The phone's part: pick, re-draw, send, tidy up. */
export interface AlbumPhone {
  /** One photo the person picked, or null when they cancelled. */
  pick(): Promise<string | null>;
  /** A re-drawn JPEG copy (no location or camera data), with its size. */
  clean(uri: string): Promise<{ uri: string; bytes: number }>;
  /** Sends a local file to the signed link. */
  put(link: AlbumUpload, uri: string): Promise<void>;
  /** Deletes a file this app made in its cache; never fails. */
  discard(uri: string): Promise<void>;
}

export interface AlbumPort {
  list(planId: string): Promise<AlbumView>;
  /** Adds one photo; null when the person cancelled the picker. */
  add(planId: string, consent: boolean, maxBytes?: number): Promise<AlbumView | null>;
  remove(planId: string, photoId: string): Promise<AlbumView>;
  /** "Report this photo": the API files it in the takedown queue, answered within 24 hours. */
  report(planId: string, photoId: string): Promise<void>;
}

export const NEEDS_CONSENT = "Tick the box to say the people in this photo are happy for it to be shared.";

export const phoneAlbumPhone: AlbumPhone = {
  async pick() {
    const { launchImageLibraryAsync } = await import("expo-image-picker");
    const r = await launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: false, exif: false, quality: 1 });
    return r.canceled ? null : r.assets[0]?.uri ?? null;
  },
  async clean(uri) {
    const { ImageManipulator, SaveFormat } = await import("expo-image-manipulator");
    // Drawn again in every case (that is what drops the location data); made smaller only when wider.
    const first = await ImageManipulator.manipulate(uri).renderAsync();
    const ref = first.width > 1600 ? await ImageManipulator.manipulate(uri).resize({ width: 1600 }).renderAsync() : first;
    const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    const blob = await (await fetch(out.uri)).blob();
    return { uri: out.uri, bytes: blob.size };
  },
  async put(link, uri) {
    const blob = await (await fetch(uri)).blob();
    const r = await fetch(link.uploadUrl, { method: link.method, headers: { ...link.headers, "content-type": "image/jpeg" }, body: blob });
    if (!r.ok) throw new AlbumError("The photo didn't upload. Try again.");
  },
  async discard(uri) {
    const fs = await import("expo-file-system/legacy");
    if (fs.cacheDirectory && uri.startsWith(fs.cacheDirectory)) await fs.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
  },
};

/** The album routes through the app's typed client, with the phone's own tools. */
export function liveAlbum(api: Client, phone: AlbumPhone = phoneAlbumPhone): AlbumPort {
  return {
    list: (planId) => api.call("getAlbum", { params: { planId } }),
    remove: (planId, photoId) => api.call("removeAlbumPhoto", { params: { planId, photoId } }),
    report: async (planId, photoId) => { await api.call("reportAlbumPhoto", { params: { planId, photoId }, body: {} }); },
    async add(planId, consent, maxBytes = ALBUM_LIMITS.maxBytes) {
      if (!consent) throw new AlbumError(NEEDS_CONSENT);
      const picked = await phone.pick();
      if (!picked) return null;
      let clean: { uri: string; bytes: number } | null = null;
      try {
        clean = await phone.clean(picked);
        if (clean.bytes > maxBytes) throw new AlbumError(`That photo is too big. The limit is ${Math.floor(maxBytes / 1024 / 1024)} MB.`);
        const link = await api.call("startAlbumPhoto", { params: { planId }, body: { contentType: "image/jpeg", bytes: clean.bytes, consent: true } });
        await phone.put(link, clean.uri);
        return await api.call("finishAlbumPhoto", { params: { planId, photoId: link.photoId } });
      } finally {
        await phone.discard(picked);
        if (clean) await phone.discard(clean.uri);
      }
    },
  };
}
