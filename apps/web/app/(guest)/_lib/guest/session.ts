/**
 * The guest's token, kept in an httpOnly cookie that only this site's server reads. Page scripts
 * never see it, so a script injected into the page cannot take it. One cookie per plan link.
 * Server only (uses next/headers).
 */
import { cookies } from "next/headers";
import { cache } from "react";
import { backend } from "./backend";
import type { GuestCard } from "./contract";
import { isLinkCode } from "./contract";
import { fail, type Outcome } from "./outcome";

export const TOKEN_SHAPE = /^[A-Za-z0-9_-]{16,128}$/;
/** A guest stays a guest for 30 days in this browser; the token dies with the plan anyway (G2). */
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export const cookieName = (code: string): string => `pgt_${code}`;

export type TokenRead = { state: "none" } | { state: "token"; token: string } | { state: "malformed" };

export async function readToken(code: string): Promise<TokenRead> {
  if (!isLinkCode(code)) return { state: "none" };
  const v = (await cookies()).get(cookieName(code))?.value;
  if (v === undefined) return { state: "none" };
  return TOKEN_SHAPE.test(v) ? { state: "token", token: v } : { state: "malformed" };
}

export async function saveToken(code: string, token: string): Promise<void> {
  (await cookies()).set(cookieName(code), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
}

export async function dropToken(code: string): Promise<void> {
  if (isLinkCode(code)) (await cookies()).delete(cookieName(code));
}

/** The plan as this browser may see it. Shared by the page and its metadata within one request. */
export const loadCard = cache(async (code: string): Promise<Outcome<GuestCard>> => {
  const t = await readToken(code);
  // A cookie that cannot be a token is a wrong token: no plan data, whatever the link says.
  if (t.state === "malformed") return fail("bad_token");
  return (await backend()).card(code, t.state === "token" ? t.token : null);
});
