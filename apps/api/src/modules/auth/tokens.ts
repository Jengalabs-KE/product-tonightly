import { jwtVerify, SignJWT } from "jose";
import type { Config } from "../../config";

export const ISSUER = "tonightly-api";

export interface AccessClaims {
  sub: string;
  sid: string;
  kind: "member" | "guest";
  /** The session came in with a tester's invite code (pt1). */
  tester?: boolean;
  /** Which renewal of the session gave this token out (pxrefresh). 0 or missing: the sign-in itself. */
  rotation?: number;
}

/**
 * Access tokens are signed with the project's JWT secret and carry role "authenticated", so the
 * apps can use the same token for direct reads (PostgREST, under row-level security) and for
 * Realtime. They are short (15 minutes by default); the API also checks the session on every call,
 * so a signed-out device stops working on the API at once.
 */
export async function signAccessToken(cfg: Config, c: AccessClaims, now = Date.now()): Promise<{ token: string; expiresAt: Date }> {
  const exp = Math.floor(now / 1000) + cfg.accessTokenSeconds;
  const token = await new SignJWT({ role: "authenticated", sid: c.sid, user_kind: c.kind, is_anonymous: false, ...(c.tester ? { tester: true } : {}), ...(c.rotation ? { rot: c.rotation } : {}) })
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
    // With tester codes on, a token from any other sign-in (the open test sign-in before the switch, say)
    // is refused. Every route checks its token here, so no route can miss it.
    if (cfg.testerCodes && payload.tester !== true) return null;
    const kind = payload.user_kind === "guest" ? "guest" : "member";
    return { sub: payload.sub, sid: payload.sid, kind, ...(Number.isInteger(payload.rot) ? { rotation: payload.rot as number } : {}) };
  } catch {
    return null;
  }
}
