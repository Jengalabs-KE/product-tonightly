/**
 * How long a voice note really is, read from the file before any host is paid to hear it.
 *
 * Hosts bill by the audio they decode, and a file's size says little about its length (a quiet
 * note at a tiny bitrate can run for hours in a small file). So the length is read the way a decoder
 * reads it:
 * - MP4 / M4A (what phones record): the audio track's sample table (`stts`) over its time scale
 *   (`mdhd`): exactly the samples a decoder will play. Fragmented files (`moof`) are refused.
 * - WAV: plain PCM only, the `data` chunk's size over the byte rate.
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
    if (!stts) return undefined;
    const n = u32(b, stts.start + 4);
    if (stts.start + 8 + n * 8 > stts.end) return undefined;
    let units = 0;
    for (let i = 0; i < n; i++) units += u32(b, stts.start + 8 + i * 8) * u32(b, stts.start + 12 + i * 8);
    const secs = units / timescale;
    longest = Math.max(longest ?? 0, secs);
  }
  return longest !== undefined && longest > 0 ? longest : undefined;
}

function wavSeconds(b: Uint8Array): number | undefined {
  if (b.length < 12 || tag(b, 0) !== 'RIFF' || tag(b, 8) !== 'WAVE') return undefined;
  let o = 12;
  let byteRate = 0;
  let pcm = false;
  while (o + 8 <= b.length) {
    const id = tag(b, o);
    const size = le32(b, o + 4);
    if (id === 'fmt ') {
      pcm = le16(b, o + 8) === 1;
      byteRate = le32(b, o + 16);
    } else if (id === 'data') {
      if (!pcm || !byteRate) return undefined;
      // A data chunk claiming more than the file holds is read as what the file holds.
      return Math.min(size, b.length - o - 8) / byteRate;
    }
    o += 8 + size + (size % 2);
  }
  return undefined;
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
