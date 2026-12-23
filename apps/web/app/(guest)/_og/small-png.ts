import { crc32, deflateSync, inflateSync } from "node:zlib";

/**
 * The same picture as a palette PNG: at most 256 colours, one byte a pixel. Our drawings are flat, so
 * nothing visible is lost and the file is about a third of the size. WhatsApp drops big previews.
 * Anything this does not know how to read comes back as it was.
 */
export function smallPng(png: Buffer): Buffer {
  const px = readRgba(png);
  if (!px) return png;
  const { width, height, data } = px;
  // Colours to 5-6-5 bits, counted: the 256 used most make the palette, the rest take the nearest.
  const count = new Uint32Array(65536);
  const exact = new Uint32Array(65536);
  const keys = new Uint16Array(width * height);
  for (let i = 0, p = 0; i < keys.length; i++, p += 4) {
    const k = ((data[p]! >> 3) << 11) | ((data[p + 1]! >> 2) << 5) | (data[p + 2]! >> 3);
    keys[i] = k;
    // The first exact colour seen stands for the group: flat areas keep their true colour.
    if (count[k]!++ === 0) exact[k] = (data[p]! << 16) | (data[p + 1]! << 8) | data[p + 2]!;
  }
  const used: number[] = [];
  for (let k = 0; k < 65536; k++) if (count[k]) used.push(k);
  used.sort((a, b) => count[b]! - count[a]!);
  const palette = used.slice(0, 256).map((k) => exact[k]!);
  const index = new Uint8Array(65536);
  used.forEach((k, i) => {
    if (i < 256) { index[k] = i; return; }
    const c = exact[k]!;
    let best = 0, d = Infinity;
    for (let j = 0; j < palette.length; j++) {
      const q = palette[j]!;
      const r = (c >> 16) - (q >> 16), g = ((c >> 8) & 255) - ((q >> 8) & 255), b = (c & 255) - (q & 255);
      const e = r * r * 2 + g * g * 4 + b * b * 3;
      if (e < d) { d = e; best = j; }
    }
    index[k] = best;
  });
  const raw = Buffer.alloc((width + 1) * height);
  for (let y = 0, i = 0, o = 0; y < height; y++) {
    o++; // filter 0
    for (let x = 0; x < width; x++) raw[o++] = index[keys[i++]!]!;
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 3, 0, 0, 0], 8);
  const plte = Buffer.from(palette.flatMap((c) => [c >> 16, (c >> 8) & 255, c & 255]));
  const out = Buffer.concat([png.subarray(0, 8), chunk("IHDR", head), chunk("PLTE", plte), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
  return out.length < png.length ? out : png;
}

function chunk(type: string, body: Buffer): Buffer {
  const b = Buffer.alloc(body.length + 12);
  b.writeUInt32BE(body.length, 0);
  b.write(type, 4, "latin1");
  b.set(body, 8);
  b.writeUInt32BE(crc32(b.subarray(4, 8 + body.length)), 8 + body.length);
  return b;
}

/** Reads an 8-bit RGBA PNG without interlace, which is what the picture maker writes. */
function readRgba(png: Buffer): { width: number; height: number; data: Buffer } | null {
  if (png.length < 33 || png.readUInt32BE(0) !== 0x89504e47 || png[24] !== 8 || png[25] !== 6 || png[28] !== 0) return null;
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  const parts: Buffer[] = [];
  for (let o = 8; o + 12 <= png.length; ) {
    const len = png.readUInt32BE(o);
    const type = png.toString("latin1", o + 4, o + 8);
    if (type === "IDAT") parts.push(png.subarray(o + 8, o + 8 + len));
    if (type === "IEND") break;
    o += len + 12;
  }
  const src = inflateSync(Buffer.concat(parts));
  const row = width * 4;
  if (src.length !== (row + 1) * height) return null;
  const data = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    const f = src[y * (row + 1)]!;
    const s = y * (row + 1) + 1, t = y * row;
    for (let x = 0; x < row; x++) {
      const left = x >= 4 ? data[t + x - 4]! : 0;
      const up = y ? data[t + x - row]! : 0;
      const corner = x >= 4 && y ? data[t + x - row - 4]! : 0;
      let add = 0;
      if (f === 1) add = left;
      else if (f === 2) add = up;
      else if (f === 3) add = (left + up) >> 1;
      else if (f === 4) {
        const p = left + up - corner, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - corner);
        add = a <= b && a <= c ? left : b <= c ? up : corner;
      } else if (f !== 0) return null;
      data[t + x] = (src[s + x]! + add) & 255;
    }
  }
  return { width, height, data };
}
