/**
 * Invite-link tokens for "follow me" links (plan/13 V13: find friends by invite link, no contacts).
 *
 * A token carries who sent it and when it ends, signed with the API's hash key under its own label, so
 * no table is needed and nobody can forge one for another person. It holds a user ID only: no name,
 * phone number or contact. Payload: 16 bytes of user ID and a 4-byte end time (seconds, big-endian).
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { INVITE_DAYS, INVITE_TOKEN } from "./seen-contract";

const LABEL = "plansy.seen.invite.v1:";
const SIG_BYTES = 16;

function sign(key: string, payload: string): Buffer {
  return createHmac("sha256", key).update(LABEL + payload).digest().subarray(0, SIG_BYTES);
}

function uuidBytes(id: string): Buffer {
  const hex = id.replace(/-/g, "");
  if (!/^[0-9a-f]{32}$/i.test(hex)) throw new Error("not a uuid");
  return Buffer.from(hex, "hex");
}

function uuidOf(b: Buffer): string {
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** A new token for this person, ending `INVITE_DAYS` from `now`. */
export function makeInviteToken(key: string, userId: string, now = new Date()): { token: string; expiresAt: Date } {
  const exp = Math.floor(now.getTime() / 1000) + INVITE_DAYS * 86_400;
  const body = Buffer.alloc(20);
  uuidBytes(userId).copy(body, 0);
  body.writeUInt32BE(exp, 16);
  const payload = body.toString("base64url");
  return { token: `${payload}.${sign(key, payload).toString("base64url")}`, expiresAt: new Date(exp * 1000) };
}

export type InviteCheck = { ok: true; userId: string; expiresAt: Date } | { ok: false; why: "bad" | "ended" };

/** Reads a token: who sent it, or why it can't be used. Constant-time on the signature. */
export function readInviteToken(key: string, token: string, now = new Date()): InviteCheck {
  if (!INVITE_TOKEN.test(token)) return { ok: false, why: "bad" };
  const [payload, sig] = token.split(".") as [string, string];
  const got = Buffer.from(sig, "base64url");
  const want = sign(key, payload);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return { ok: false, why: "bad" };
  const body = Buffer.from(payload, "base64url");
  if (body.length !== 20) return { ok: false, why: "bad" };
  const exp = body.readUInt32BE(16);
  if (exp * 1000 <= now.getTime()) return { ok: false, why: "ended" };
  return { ok: true, userId: uuidOf(body.subarray(0, 16)), expiresAt: new Date(exp * 1000) };
}
