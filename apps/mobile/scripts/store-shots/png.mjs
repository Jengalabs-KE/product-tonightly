/**
 * Just enough PNG for the store screenshots: read the header, check size and transparency, and turn
 * the browser's RGBA picture into plain RGB (App Store Connect refuses a transparency channel).
 * Pure Node (zlib only), no image library, so no native dependency is added to the app.
 */
import { deflateSync, inflateSync } from "node:zlib";

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Splits a PNG into its chunks. Throws when the bytes are not a whole, well-formed PNG. */
function chunks(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || !buf.subarray(0, 8).equals(SIGNATURE)) throw new Error("not a PNG");
  const out = [];
  let at = 8;
  for (;;) {
    if (at + 12 > buf.length) throw new Error("PNG ends early");
    const length = buf.readUInt32BE(at);
    const type = buf.toString("latin1", at + 4, at + 8);
    if (at + 12 + length > buf.length) throw new Error("PNG chunk runs past the end");
    const data = buf.subarray(at + 8, at + 8 + length);
    if (buf.readUInt32BE(at + 8 + length) !== crc32(buf.subarray(at + 4, at + 8 + length))) throw new Error(`PNG chunk ${type} is damaged`);
    out.push({ type, data });
    at += 12 + length;
    if (type === "IEND") return out;
  }
}

/**
 * What the file says about itself.
 * @returns {{ width: number, height: number, bitDepth: number, colorType: number, interlace: number, hasAlpha: boolean }}
 */
export function readPngInfo(buf) {
  const list = chunks(buf);
  const ihdr = list[0];
  if (!ihdr || ihdr.type !== "IHDR" || ihdr.data.length !== 13) throw new Error("PNG header is missing");
  const colorType = ihdr.data[9];
  // Colour types 4 (grey + alpha) and 6 (RGBA) carry alpha; a tRNS chunk makes the other types transparent.
  const hasAlpha = colorType === 4 || colorType === 6 || list.some((c) => c.type === "tRNS");
  return { width: ihdr.data.readUInt32BE(0), height: ihdr.data.readUInt32BE(4), bitDepth: ihdr.data[8], colorType, interlace: ihdr.data[12], hasAlpha };
}

/**
 * Problems with a screenshot file: wrong size, or any transparency. Empty when the file is fine.
 * @param {Buffer} buf
 * @param {{ width: number, height: number }} want
 * @returns {string[]}
 */
export function checkPng(buf, want) {
  let info;
  try {
    info = readPngInfo(buf);
  } catch (e) {
    return [e instanceof Error ? e.message : "unreadable PNG"];
  }
  const problems = [];
  if (info.width !== want.width || info.height !== want.height) problems.push(`size is ${info.width}x${info.height}, want ${want.width}x${want.height}`);
  if (info.hasAlpha) problems.push("has an alpha (transparency) channel");
  return problems;
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Decodes an 8-bit, non-interlaced RGB or RGBA PNG to raw RGBA bytes. */
export function decodePng(buf) {
  const info = readPngInfo(buf);
  if (info.bitDepth !== 8 || info.interlace !== 0 || (info.colorType !== 2 && info.colorType !== 6)) {
    throw new Error(`unsupported PNG (depth ${info.bitDepth}, type ${info.colorType}, interlace ${info.interlace})`);
  }
  const channels = info.colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(chunks(buf).filter((c) => c.type === "IDAT").map((c) => c.data)));
  const stride = info.width * channels;
  if (raw.length !== (stride + 1) * info.height) throw new Error("PNG pixel data has the wrong length");
  const px = Buffer.alloc(stride * info.height);
  for (let y = 0; y < info.height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const row = px.subarray(y * stride, (y + 1) * stride);
    const prev = y ? px.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? row[x - channels] : 0;
      const b = prev ? prev[x] : 0;
      const c = prev && x >= channels ? prev[x - channels] : 0;
      const v = src[x];
      row[x] = filter === 0 ? v : filter === 1 ? v + a : filter === 2 ? v + b : filter === 3 ? v + ((a + b) >> 1) : filter === 4 ? v + paeth(a, b, c) : -1;
      if (filter > 4) throw new Error("PNG uses an unknown filter");
    }
  }
  if (channels === 4) return { width: info.width, height: info.height, rgba: px };
  const rgba = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0, j = 0; i < px.length; i += 3, j += 4) {
    rgba[j] = px[i];
    rgba[j + 1] = px[i + 1];
    rgba[j + 2] = px[i + 2];
    rgba[j + 3] = 255;
  }
  return { width: info.width, height: info.height, rgba };
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "latin1");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/**
 * Writes a PNG from raw RGBA bytes: plain RGB (no alpha channel) by default, or RGBA with `alpha: true`
 * (only for tests that need a transparent file). Pixels with partial alpha are laid on `background`.
 */
export function encodePng({ width, height, rgba }, { alpha = false, background = [255, 255, 255] } = {}) {
  const channels = alpha ? 4 : 3;
  const stride = width * channels;
  const rows = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const o = y * (stride + 1);
    rows[o] = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = rgba[i + 3] / 255;
      for (let k = 0; k < 3; k++) {
        const v = alpha ? rgba[i + k] : Math.round(rgba[i + k] * a + background[k] * (1 - a));
        rows[o + 1 + x * channels + k] = v;
      }
      if (alpha) rows[o + 1 + x * 4 + 3] = rgba[i + 3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = alpha ? 6 : 2;
  return Buffer.concat([SIGNATURE, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/** The browser's screenshot (RGBA) as a plain RGB PNG of the same picture. */
export function toOpaquePng(buf) {
  return encodePng(decodePng(buf));
}
