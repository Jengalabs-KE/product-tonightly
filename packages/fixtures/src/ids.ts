import { createHash } from "node:crypto";

/**
 * Stable UUIDs: the same fixture key always gives the same id, so tests can
 * name a record ("person:amani") and find it in JSON, SQL and the fakes.
 * Shaped as UUID version 5 (name-based, SHA-1).
 */
const NAMESPACE = "tonightly-fixtures-v1";

export function fixtureId(key: string): string {
  const hex = createHash("sha1").update(`${NAMESPACE}:${key}`).digest("hex");
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, "0");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    "5" + hex.slice(13, 16),
    variant + hex.slice(18, 20),
    hex.slice(20, 32),
  ].join("-");
}

/** Salted SHA-256, as the data model stores phone hashes. The salt is a fixture salt, never a real one. */
export const FIXTURE_HASH_SALT = "fixture-salt-not-for-production";

export function phoneHash(phone: string): string {
  return createHash("sha256").update(`${FIXTURE_HASH_SALT}:${phone}`).digest("hex");
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
