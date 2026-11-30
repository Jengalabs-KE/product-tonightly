import { jwtVerify, SignJWT } from "jose";
import type { Config } from "../../config";

export const ISSUER = "tonightly-api";

export interface AccessClaims {
  sub: string;
  sid: string;
  kind: "member" | "guest";
}

/**
 * Access tokens are signed with the project's JWT secret and carry role "authenticated", so the
 * apps can use the same token for direct reads (PostgREST, under row-level security) and for
 * Realtime. They are short (15 minutes by default); the API also checks the session on every call,
 * so a signed-out device stops working on the API at once.
 */
export async function signAccessToken(cfg: Config, c: AccessClaims, now = Date.now()): Promise<{ token: string; expiresAt: Date }> {
  const exp = Math.floor(now / 1000) + cfg.accessTokenSeconds;
  const token = await new SignJWT({ role: "authenticated", sid: c.sid, user_kind: c.kind, is_anonymous: false })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(c.sub)
    .setIssuer(ISSUER)
    .setAudience("authenticated")
    .setIssuedAt(Math.floor(now / 1000))
    .setExpirationTime(exp)
    .sign(new TextEncoder().encode(cfg.jwtSecret));
  return { token, expiresAt: new Date(exp * 1000) };
}

export async function verifyAccessToken(cfg: Config, token: string): Promise<AccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(cfg.jwtSecret), {
      issuer: ISSUER,
      audience: "authenticated",
      algorithms: ["HS256"],
    });
    if (typeof payload.sub !== "string" || typeof payload.sid !== "string") return null;
    if (payload.role !== "authenticated") return null;
    const kind = payload.user_kind === "guest" ? "guest" : "member";
    return { sub: payload.sub, sid: payload.sid, kind };
  } catch {
    return null;
  }
}
