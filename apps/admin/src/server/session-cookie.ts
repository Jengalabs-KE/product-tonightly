/**
 * The staff session cookie. It holds the Supabase access and refresh tokens; it is httpOnly,
 * SameSite=Strict and Secure outside local runs, and lasts at most 12 hours (a shift). The tokens
 * are checked with the auth server on every request, so a forged cookie gets nothing.
 *
 * No `server-only` import here: `proxy.ts` (the edge-style request hook) uses it too.
 */
export const SESSION_COOKIE = "tn_admin";
export const SESSION_MAX_AGE_S = 12 * 60 * 60;

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  /** Unix seconds. */
  expiresAt: number;
}

export function encodeSession(s: SessionTokens): string {
  const json = JSON.stringify({ a: s.accessToken, r: s.refreshToken, e: s.expiresAt });
  return Buffer.from(json, "utf8").toString("base64url");
}

export function decodeSession(raw: string | undefined | null): SessionTokens | null {
  if (!raw || raw.length > 8192) return null;
  try {
    const o = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Record<string, unknown>;
    if (typeof o.a !== "string" || typeof o.r !== "string" || typeof o.e !== "number") return null;
    if (!o.a || !o.r) return null;
    return { accessToken: o.a, refreshToken: o.r, expiresAt: o.e };
  } catch {
    return null;
  }
}

export function cookieOptions(secure: boolean) {
  return { httpOnly: true, sameSite: "strict" as const, secure, path: "/", maxAge: SESSION_MAX_AGE_S };
}

/** Reads the payload of a JWT the auth server has already accepted (no signature check here). */
export function jwtClaims(token: string): Record<string, unknown> {
  const part = token.split(".")[1];
  if (!part) return {};
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function needsRefresh(s: SessionTokens, nowS: number = Math.floor(Date.now() / 1000)): boolean {
  return s.expiresAt - nowS < 120;
}
