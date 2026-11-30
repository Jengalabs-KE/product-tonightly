import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export function hmac(key: string, value: string): string {
  return createHmac("sha256", key).update(value).digest("hex");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** A 6-digit code from the system's secure random source. */
export function sixDigitCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function token(prefix: string, bytes = 32): string {
  return `${prefix}_${randomBytes(bytes).toString("base64url")}`;
}

/** Keycodes: 6 capital letters, no I or O (they look like 1 and 0). */
export function keycode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let s = "";
  for (let i = 0; i < 6; i++) s += alphabet[randomInt(0, alphabet.length)];
  return s;
}

/** Share link codes: 10 characters, URL-safe, about 60 bits. */
export function linkCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < 10; i++) s += alphabet[randomInt(0, alphabet.length)];
  return s;
}
