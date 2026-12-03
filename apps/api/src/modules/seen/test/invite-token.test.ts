/** Invite-link tokens (no database). */
import { describe, expect, it } from "vitest";
import { makeInviteToken, readInviteToken } from "../invite-token";
import { INVITE_DAYS, INVITE_TOKEN } from "../seen-contract";

const KEY = "test-only-key-that-is-long-enough-for-hmac-32";
const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("invite tokens", () => {
  it("round-trips the sender and ends after 30 days", () => {
    const now = new Date("2026-12-02T10:00:00Z");
    const { token, expiresAt } = makeInviteToken(KEY, ID, now);
    expect(token).toMatch(INVITE_TOKEN);
    expect(expiresAt.getTime() - now.getTime()).toBe(INVITE_DAYS * 86_400_000);
    expect(readInviteToken(KEY, token, now)).toEqual({ ok: true, userId: ID, expiresAt });
  });

  it("holds a user ID and an end time only: no name, phone number or contact", () => {
    const { token } = makeInviteToken(KEY, ID);
    expect(Buffer.from(token.split(".")[0]!, "base64url").length).toBe(20);
  });

  it("refuses an ended link", () => {
    const then = new Date("2026-01-01T00:00:00Z");
    const { token } = makeInviteToken(KEY, ID, then);
    expect(readInviteToken(KEY, token, new Date(then.getTime() + (INVITE_DAYS * 86_400 + 1) * 1000))).toEqual({ ok: false, why: "ended" });
  });

  it("refuses a link signed with another key, a changed sender, or a cut-off token", () => {
    const { token } = makeInviteToken(KEY, ID);
    expect(readInviteToken("another-key-another-key-another-key", token)).toEqual({ ok: false, why: "bad" });
    // Point the token at someone else and keep the old signature.
    const [payload, sig] = token.split(".") as [string, string];
    const body = Buffer.from(payload, "base64url");
    body[0] = body[0]! ^ 0xff;
    expect(readInviteToken(KEY, `${body.toString("base64url")}.${sig}`)).toEqual({ ok: false, why: "bad" });
    // Push the end date out and keep the old signature.
    const later = Buffer.from(payload, "base64url");
    later.writeUInt32BE(later.readUInt32BE(16) + 86_400 * 365, 16);
    expect(readInviteToken(KEY, `${later.toString("base64url")}.${sig}`)).toEqual({ ok: false, why: "bad" });
    expect(readInviteToken(KEY, token.slice(0, -2))).toEqual({ ok: false, why: "bad" });
    expect(readInviteToken(KEY, "")).toEqual({ ok: false, why: "bad" });
  });
});
