export const MINUTE_MS = 60 * 1000;

export function clamp(x: number, lo = 0, hi = 1): number {
  return Math.min(hi, Math.max(lo, x));
}

export function median(xs: number[]): number | undefined {
  if (xs.length === 0) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function mean(xs: number[]): number {
  return xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** Small string hash (FNV-1a, 32 bit). */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Seeded random numbers in [0, 1) (mulberry32). Same seed, same sequence. */
export function seededRandom(seed: string | number): () => number {
  let a = typeof seed === "number" ? seed >>> 0 : hashString(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Round to 4 decimals to keep explanations stable across floating-point noise. */
export function round4(x: number): number {
  return Math.round(x * 10000) / 10000;
}

/** A finite number, or undefined. Guards against NaN and Infinity from client data. */
export function finite(x: unknown): number | undefined {
  return typeof x === "number" && Number.isFinite(x) ? x : undefined;
}

/** Key form used to match diets, allergens and tags: trimmed, lower case, spaces and hyphens as "_". */
export function normKey(s: string): string {
  return String(s).trim().toLowerCase().replace(/[\s-]+/g, "_");
}

/** Copy a record with its keys in `normKey` form. */
export function normKeys<V>(rec: Partial<Record<string, V>> | undefined): Record<string, V> {
  const out: Record<string, V> = {};
  if (!rec) return out;
  for (const [k, v] of Object.entries(rec)) if (v !== undefined) out[normKey(k)] = v as V;
  return out;
}
