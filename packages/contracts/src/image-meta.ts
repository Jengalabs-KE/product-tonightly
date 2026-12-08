/**
 * pt41: take location and camera data out of a JPEG, PNG or WebP file without decoding it, so a
 * shared photo never carries where it was taken. Plain bytes in, plain bytes out: the API runs it on
 * every album upload, and the web and phone apps can run it before they upload.
 *
 * What goes:
 * - JPEG: every APPn segment except APP0 (JFIF), APP2 (colour profile) and APP14 (Adobe colour
 *   transform), and comments. EXIF (where GPS lives), XMP and IPTC are APP1 and APP13.
 * - PNG: every ancillary chunk except the ones that change how pixels look (gamma, colour profile,
 *   transparency, background, pixel size, animation). eXIf, tEXt, zTXt, iTXt and tIME go.
 * - WebP: the EXIF and XMP chunks, and their flags in the VP8X header.
 *
 * What it costs: the EXIF orientation tag goes too, so a photo that was never re-drawn can show
 * sideways. The apps re-draw photos before upload, which bakes the rotation in.
 *
 * A file that is not well formed throws `ImageMetaError`; the caller refuses it.
 */
export type ImageKind = "image/jpeg" | "image/png" | "image/webp";

export class ImageMetaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageMetaError";
  }
}

/** What the bytes are, by their first bytes; null when none of the three. */
export function sniffImage(b: Uint8Array): ImageKind | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && PNG_SIG.every((x, i) => b[i] === x)) return "image/png";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "image/webp";
  return null;
}

export interface Stripped {
  bytes: Uint8Array;
  /** Names of what was taken out ("APP1", "eXIf", "EXIF"...), in file order. Empty: nothing to take. */
  removed: string[];
}

/** Strips the file as its own first bytes say it is. Throws when it is none of the three. */
export function stripImageMeta(b: Uint8Array): Stripped {
  const kind = sniffImage(b);
  if (kind === "image/jpeg") return stripJpeg(b);
  if (kind === "image/png") return stripPng(b);
  if (kind === "image/webp") return stripWebp(b);
  throw new ImageMetaError("not a jpg, png or webp file");
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function ascii(b: Uint8Array, at: number, n: number): string {
  let s = "";
  for (let i = 0; i < n; i++) s += String.fromCharCode(b[at + i] ?? 0);
  return s;
}

function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// JPEG ------------------------------------------------------------------------------------------------

/** APP0 (JFIF), APP2 (ICC profile) and APP14 (Adobe) stay: they change how the pixels look, not where. */
const JPEG_KEEP_APP = new Set([0xe0, 0xe2, 0xee]);

export function stripJpeg(b: Uint8Array): Stripped {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) throw new ImageMetaError("not a jpg file");
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  const removed: string[] = [];
  let i = 2;
  for (;;) {
    if (i >= b.length) throw new ImageMetaError("the jpg file ends early");
    if (b[i] !== 0xff) throw new ImageMetaError("the jpg file is damaged");
    // Fill bytes: any number of 0xFF before a marker.
    let m = i + 1;
    while (m < b.length && b[m] === 0xff) m++;
    if (m >= b.length) throw new ImageMetaError("the jpg file ends early");
    const marker = b[m]!;
    const start = i;
    // Markers with no length: TEM and RST0-7. EOI ends the file.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(b.subarray(start, m + 1));
      i = m + 1;
      continue;
    }
    if (marker === 0xd9) {
      parts.push(b.subarray(start, m + 1));
      // Anything after the end (a second picture, a phone's extra data) can carry its own EXIF: it goes.
      if (m + 1 < b.length) removed.push("trailer");
      break;
    }
    if (m + 2 >= b.length) throw new ImageMetaError("the jpg file ends early");
    const len = (b[m + 1]! << 8) | b[m + 2]!;
    if (len < 2 || m + 1 + len > b.length) throw new ImageMetaError("the jpg file is damaged");
    const end = m + 1 + len;
    if (marker === 0xda) {
      // Start of scan: the header, then picture data up to the next real marker (0xFF followed by
      // anything but 0x00, a restart marker or more 0xFF). Progressive files have several scans.
      let k = end;
      while (k + 1 < b.length) {
        if (b[k] === 0xff) {
          const n = b[k + 1]!;
          if (n !== 0x00 && n !== 0xff && !(n >= 0xd0 && n <= 0xd7)) break;
        }
        k++;
      }
      if (k + 1 >= b.length) throw new ImageMetaError("the jpg file ends early");
      parts.push(b.subarray(start, k));
      i = k;
      continue;
    }
    const isApp = marker >= 0xe0 && marker <= 0xef;
    // APP2 is also used for MPF (extra pictures, each with its own EXIF): only a colour profile stays.
    const keepApp = JPEG_KEEP_APP.has(marker) && (marker !== 0xe2 || ascii(b, m + 3, 12) === "ICC_PROFILE\0");
    if ((isApp && !keepApp) || marker === 0xfe) {
      removed.push(marker === 0xfe ? "COM" : `APP${marker - 0xe0}`);
    } else {
      parts.push(b.subarray(start, end));
    }
    i = end;
  }
  return { bytes: removed.length ? join(parts) : b, removed };
}

// PNG -------------------------------------------------------------------------------------------------

/** Ancillary chunks that change how the picture looks. Everything else ancillary goes. */
const PNG_KEEP = new Set(["tRNS", "cHRM", "gAMA", "iCCP", "sBIT", "sRGB", "bKGD", "pHYs", "acTL", "fcTL", "fdAT", "cICP", "mDCv", "cLLi"]);

export function stripPng(b: Uint8Array): Stripped {
  if (!PNG_SIG.every((x, i) => b[i] === x)) throw new ImageMetaError("not a png file");
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  const removed: string[] = [];
  let i = 8;
  let ended = false;
  while (i < b.length) {
    if (i + 12 > b.length) throw new ImageMetaError("the png file ends early");
    const len = ((b[i]! << 24) >>> 0) + (b[i + 1]! << 16) + (b[i + 2]! << 8) + b[i + 3]!;
    const type = ascii(b, i + 4, 4);
    if (!/^[A-Za-z]{4}$/.test(type)) throw new ImageMetaError("the png file is damaged");
    const end = i + 12 + len;
    if (end > b.length) throw new ImageMetaError("the png file ends early");
    // A chunk is critical when its first letter is upper case.
    const critical = type.charCodeAt(0) < 0x61;
    if (critical || PNG_KEEP.has(type)) parts.push(b.subarray(i, end));
    else removed.push(type);
    i = end;
    if (type === "IEND") {
      ended = true;
      break;
    }
  }
  if (!ended) throw new ImageMetaError("the png file ends early");
  if (i < b.length) removed.push("trailer");
  return { bytes: removed.length ? join(parts) : b, removed };
}

// WebP ------------------------------------------------------------------------------------------------

export function stripWebp(b: Uint8Array): Stripped {
  if (b.length < 12 || ascii(b, 0, 4) !== "RIFF" || ascii(b, 8, 4) !== "WEBP") throw new ImageMetaError("not a webp file");
  const riffEnd = 8 + ((b[4]! | (b[5]! << 8) | (b[6]! << 16) | (b[7]! << 24)) >>> 0);
  if (riffEnd > b.length || riffEnd < 12) throw new ImageMetaError("the webp file is damaged");
  const chunks: Uint8Array[] = [];
  const removed: string[] = [];
  let i = 12;
  while (i < riffEnd) {
    if (i + 8 > riffEnd) throw new ImageMetaError("the webp file ends early");
    const type = ascii(b, i, 4);
    const len = (b[i + 4]! | (b[i + 5]! << 8) | (b[i + 6]! << 16) | (b[i + 7]! << 24)) >>> 0;
    const end = i + 8 + len + (len & 1);
    if (i + 8 + len > riffEnd) throw new ImageMetaError("the webp file ends early");
    if (type === "EXIF" || type === "XMP ") removed.push(type.trim());
    else chunks.push(b.subarray(i, Math.min(end, riffEnd)));
    if (end <= i) throw new ImageMetaError("the webp file is damaged");
    i = end;
  }
  if (riffEnd < b.length) removed.push("trailer");
  if (!removed.length) return { bytes: b, removed };
  // The VP8X header says which extras follow; clear the EXIF (0x08) and XMP (0x04) flags.
  const out = chunks.map((c) => {
    if (ascii(c, 0, 4) !== "VP8X" || c.length < 9) return c;
    const copy = c.slice();
    copy[8] = copy[8]! & ~0x0c;
    return copy;
  });
  const body = join(out);
  const size = 4 + body.length;
  const head = new Uint8Array([0x52, 0x49, 0x46, 0x46, size & 0xff, (size >> 8) & 0xff, (size >> 16) & 0xff, (size >>> 24) & 0xff, 0x57, 0x45, 0x42, 0x50]);
  return { bytes: join([head, body]), removed };
}
