import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/** JSON with object keys sorted at every level, so the same data always gives the same text. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) out[key] = sortKeys(v);
    }
    return out;
  }
  return value;
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** Digest of a structured value (used for approval details and payload digests). */
export function digest(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

/**
 * Keyed hash of an M-Pesa receipt code (rule D9: the code itself is never stored).
 * A keyed hash stops anyone with the table from guessing codes by brute force.
 */
export function receiptHash(receiptCode: string, key: string): string {
  if (!key) throw new Error("a receipt hash key is required");
  return createHmac("sha256", key).update(receiptCode.trim().toUpperCase(), "utf8").digest("hex");
}

/** Compares two secrets in constant time. */
export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) {
    // Still spend the time of a compare so length is not leaked by timing.
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}
