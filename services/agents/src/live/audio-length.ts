/**
 * How long a voice note really is, read from the file before any host is paid to hear it.
 *
 * Hosts bill by the audio they decode, and a file's size says little about its length (a quiet
 * note at a tiny bitrate can run for hours in a small file). So the length is read the way a decoder
 * reads it:
 * - MP4 / M4A (what phones record): AAC only. The longer of the track's timing table (`stts` over
 *   the `mdhd` time scale) and its frame count (`stsz`) times 1,024 samples at the AAC core rate the
 *   decoder is told (`esds`). A decoder plays every frame whatever the timing table says, so a file
 *   whose table claims a second but holds an hour of frames is read as an hour. Fragmented files
 *   (`moof`) and other codecs are refused.
 * - WAV: plain PCM only, the `data` chunk's size over the rate the decoder uses (sample rate x
 *   channels x bytes a sample, not the header's own byte-rate field). A size of 0 or 0xFFFFFFFF means
 *   "to the end of the file" to decoders, so it is read that way.
 * Anything else, or anything we cannot read, is undefined: the caller refuses it.
 */

function u32(b: Uint8Array, o: number): number {
  return ((b[o]! << 24) >>> 0) + (b[o + 1]! << 16) + (b[o + 2]! << 8) + b[o + 3]!;
}
function u64(b: Uint8Array, o: number): number {
  return u32(b, o) * 2 ** 32 + u32(b, o + 4);
}
function le32(b: Uint8Array, o: number): number {
  return (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24)) >>> 0;
}
function le16(b: Uint8Array, o: number): number {
  return b[o]! | (b[o + 1]! << 8);
}
const tag = (b: Uint8Array, o: number) => String.fromCharCode(b[o]!, b[o + 1]!, b[o + 2]!, b[o + 3]!);

interface Box {
  type: string;
  start: number; // payload start
  end: number;
}

function boxes(b: Uint8Array, from: number, to: number): Box[] | undefined {
  const out: Box[] = [];
  let o = from;
  while (o + 8 <= to) {
    let size = u32(b, o);
    const type = tag(b, o + 4);
    let head = 8;
    if (size === 1) {
      if (o + 16 > to) return undefined;
      size = u64(b, o + 8);
      head = 16;
    } else if (size === 0) size = to - o;
    if (size < head || o + size > to) return undefined;
    out.push({ type, start: o + head, end: o + size });
    o += size;
    if (out.length > 10_000) return undefined;
  }
  return out;
}

function mp4Seconds(b: Uint8Array): number | undefined {
  const top = boxes(b, 0, b.length);
  if (!top || top.some((x) => x.type === 'moof')) return undefined;
  const moov = top.find((x) => x.type === 'moov');
  if (!moov) return undefined;
  let longest: number | undefined;
  for (const trak of boxes(b, moov.start, moov.end)?.filter((x) => x.type === 'trak') ?? []) {
    const mdia = boxes(b, trak.start, trak.end)?.find((x) => x.type === 'mdia');
    if (!mdia) continue;
    const inMdia = boxes(b, mdia.start, mdia.end) ?? [];
    const mdhd = inMdia.find((x) => x.type === 'mdhd');
    const hdlr = inMdia.find((x) => x.type === 'hdlr');
    if (!mdhd || !hdlr || tag(b, hdlr.start + 8) !== 'soun') continue;
    const version = b[mdhd.start]!;
    const timescale = version === 1 ? u32(b, mdhd.start + 20) : u32(b, mdhd.start + 12);
    if (!timescale) return undefined;
    const minf = inMdia.find((x) => x.type === 'minf');
    const stbl = minf ? boxes(b, minf.start, minf.end)?.find((x) => x.type === 'stbl') : undefined;
    const stts = stbl ? boxes(b, stbl.start, stbl.end)?.find((x) => x.type === 'stts') : undefined;
    if (!stts || !stbl) return undefined;
    const n = u32(b, stts.start + 4);
    if (stts.start + 8 + n * 8 > stts.end) return undefined;
    let units = 0;
    for (let i = 0; i < n; i++) units += u32(b, stts.start + 8 + i * 8) * u32(b, stts.start + 12 + i * 8);
    // What the decoder plays: every frame in the sample-size table, 1,024 samples each at the core rate.
    const inStbl = boxes(b, stbl.start, stbl.end) ?? [];
    const sizes = inStbl.find((x) => x.type === 'stsz' || x.type === 'stz2');
    const stsd = inStbl.find((x) => x.type === 'stsd');
    if (!sizes || sizes.end - sizes.start < 12 || !stsd) return undefined;
    const rate = aacCoreRate(b, stsd);
    if (!rate) return undefined;
    const frames = u32(b, sizes.start + 8);
    const secs = Math.max(units / timescale, (frames * 1024) / rate);
    longest = Math.max(longest ?? 0, secs);
  }
  return longest !== undefined && longest > 0 ? longest : undefined;
}

function wavSeconds(b: Uint8Array): number | undefined {
  if (b.length < 12 || tag(b, 0) !== 'RIFF' || tag(b, 8) !== 'WAVE') return undefined;
  let o = 12;
  let rate = 0;
  while (o + 8 <= b.length) {
    const id = tag(b, o);
    const size = le32(b, o + 4);
    if (id === 'fmt ') {
      if (size < 16 || o + 24 > b.length || le16(b, o + 8) !== 1) return undefined;
      const channels = le16(b, o + 10);
      const sampleRate = le32(b, o + 12);
      const bits = le16(b, o + 22);
      if (channels < 1 || channels > 8 || ![8, 16, 24, 32].includes(bits) || sampleRate < 1000 || sampleRate > 384_000) return undefined;
      rate = sampleRate * channels * (bits / 8);
      // The header's byte-rate field is not what a decoder uses; a file where they disagree is refused.
      if (le32(b, o + 16) !== rate) return undefined;
    } else if (id === 'data') {
      if (!rate) return undefined;
      const rest = b.length - o - 8;
      // 0 and 0xFFFFFFFF mean "to the end of the file"; more than the file holds is what it holds.
      const bytes = size === 0 || size === 0xffffffff ? rest : Math.min(size, rest);
      return bytes / rate;
    }
    o += 8 + size + (size % 2);
  }
  return undefined;
}

const AAC_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
/** AAC object types whose frames hold at most 1,024 samples at the core rate (Main, LC, SSR, LTP, HE, HE v2, ER LC, LD, ELD). */
const AAC_TYPES = new Set([1, 2, 3, 4, 5, 17, 23, 29, 39]);

/** One MPEG-4 descriptor: its tag, and where its body starts and ends. */
function descriptor(b: Uint8Array, o: number, to: number): { tag: number; start: number; end: number } | undefined {
  if (o + 2 > to) return undefined;
  const t = b[o]!;
  let len = 0;
  let p = o + 1;
  for (let i = 0; i < 4; i++) {
    if (p >= to) return undefined;
    const c = b[p++]!;
    len = (len << 7) | (c & 0x7f);
    if (!(c & 0x80)) break;
  }
  if (p + len > to) return undefined;
  return { tag: t, start: p, end: p + len };
}

function child(b: Uint8Array, from: number, to: number, t: number) {
  for (let o = from; o < to; ) {
    const d = descriptor(b, o, to);
    if (!d) return undefined;
    if (d.tag === t) return d;
    o = d.end;
  }
  return undefined;
}

/** The AAC core sampling rate the decoder is told (the `esds` AudioSpecificConfig), or undefined if this is not AAC we can read. */
function aacCoreRate(b: Uint8Array, stsd: Box): number | undefined {
  const entry = (boxes(b, stsd.start + 8, stsd.end) ?? [])[0];
  if (!entry || entry.type !== 'mp4a' || entry.end - entry.start < 28) return undefined;
  const version = (b[entry.start + 8]! << 8) | b[entry.start + 9]!;
  const childStart = entry.start + 28 + (version === 1 ? 16 : version === 2 ? 36 : 0);
  if (version > 2 || childStart > entry.end) return undefined;
  const kids = boxes(b, childStart, entry.end) ?? [];
  let esds = kids.find((x) => x.type === 'esds');
  if (!esds) {
    const wave = kids.find((x) => x.type === 'wave');
    esds = wave ? boxes(b, wave.start, wave.end)?.find((x) => x.type === 'esds') : undefined;
  }
  if (!esds) return undefined;
  const es = child(b, esds.start + 4, esds.end, 0x03);
  if (!es || es.end - es.start < 3) return undefined;
  const flags = b[es.start + 2]!;
  let p = es.start + 3;
  if (flags & 0x80) p += 2;
  if (flags & 0x40) p += 1 + (b[p] ?? 0);
  if (flags & 0x20) p += 2;
  const dcd = child(b, p, es.end, 0x04);
  if (!dcd || dcd.end - dcd.start < 13 || ![0x40, 0x66, 0x67, 0x68].includes(b[dcd.start]!)) return undefined;
  const dsi = child(b, dcd.start + 13, dcd.end, 0x05);
  if (!dsi || dsi.end - dsi.start < 2) return undefined;
  let bit = dsi.start * 8;
  const read = (n: number) => {
    let v = 0;
    for (let i = 0; i < n; i++, bit++) {
      if (bit >= dsi.end * 8) return -1;
      v = v * 2 + ((b[bit >> 3]! >> (7 - (bit & 7))) & 1);
    }
    return v;
  };
  let aot = read(5);
  if (aot === 31) aot = 32 + read(6);
  if (!AAC_TYPES.has(aot)) return undefined;
  const idx = read(4);
  const rate = idx === 15 ? read(24) : AAC_RATES[idx];
  return rate !== undefined && rate >= 7350 && rate <= 96000 ? rate : undefined;
}

/** Seconds of audio a decoder would play, or undefined when we cannot be sure (the note is refused). */
export function audioSeconds(audio: Uint8Array, mimeType: string): number | undefined {
  const t = mimeType.split(';')[0]!.trim().toLowerCase();
  if (t === 'audio/mp4' || t === 'audio/m4a' || t === 'audio/x-m4a') return mp4Seconds(audio);
  if (t === 'audio/wav' || t === 'audio/x-wav') return wavSeconds(audio);
  return undefined;
}

/** The voice formats we can measure, and so accept. */
export const MEASURABLE_AUDIO = ['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/wav', 'audio/x-wav'] as const;
