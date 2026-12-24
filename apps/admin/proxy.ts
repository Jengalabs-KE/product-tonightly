import { createRemoteJWKSet, jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";
import { isUnanswered } from "./src/server/outage.ts";
import { SESSION_COOKIE, cookieOptions, decodeSession, encodeSession, needsRefresh } from "./src/server/session-cookie.ts";

/**
 * Runs before every request:
 *   1. In production the console answers only requests that came through the access gateway
 *      (single sign-on with two-factor, plan/01 section 6.1), proven by its signed token.
 *   2. Renews the staff session shortly before the access token expires (pages cannot set
 *      cookies, so it happens here). Who the person is and what they may do is checked on every
 *      page and action, not here.
 */
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

/**
 * The gateway's signed assertion (for example a Cloudflare Access token) checked against its
 * published keys, audience and issuer. A header that is merely present proves nothing: anyone who
 * reaches the origin could send one. Without keys configured it is accepted only outside production.
 */
async function gatewayOk(request: NextRequest, production: boolean): Promise<boolean> {
  const header = process.env.ADMIN_GATEWAY_HEADER?.trim().toLowerCase();
  if (!header) return !production;
  const token = request.headers.get(header);
  if (!token) return false;
  const url = process.env.ADMIN_GATEWAY_JWKS_URL?.trim();
  if (!url) return !production;
  // In production the token must be for this application (its audience), not any app of the team.
  if (production && !process.env.ADMIN_GATEWAY_AUDIENCE?.trim()) return false;
  try {
    jwks ??= createRemoteJWKSet(new URL(url));
    await jwtVerify(token, jwks, {
      audience: process.env.ADMIN_GATEWAY_AUDIENCE?.trim() || undefined,
      issuer: process.env.ADMIN_GATEWAY_ISSUER?.trim() || undefined,
    });
    return true;
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  const production = process.env.NODE_ENV === "production";
  if (!request.nextUrl.pathname.startsWith("/refused") && !(await gatewayOk(request, production))) {
    return new NextResponse("The admin console is only reachable through the access gateway.", { status: 403 });
  }

  const tokens = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!tokens || !needsRefresh(tokens)) return NextResponse.next();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "http://127.0.0.1:54421";
  const key = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  try {
    const res = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: key },
      body: JSON.stringify({ refresh_token: tokens.refreshToken }),
      cache: "no-store",
    });
    if (!res.ok) {
      // The service failed rather than refused: keep the session. Every page still checks the token.
      if (isUnanswered(res)) return NextResponse.next();
      const out = NextResponse.next();
      out.cookies.delete(SESSION_COOKIE);
      return out;
    }
    const s = (await res.json()) as { access_token: string; refresh_token: string; expires_at?: number; expires_in?: number };
    const value = encodeSession({
      accessToken: s.access_token,
      refreshToken: s.refresh_token,
      expiresAt: s.expires_at ?? Math.floor(Date.now() / 1000) + (s.expires_in ?? 3600),
    });
    // The page in this same request must see the new token too.
    request.cookies.set(SESSION_COOKIE, value);
    const out = NextResponse.next({ request: { headers: request.headers } });
    out.cookies.set(SESSION_COOKIE, value, cookieOptions(production));
    return out;
  } catch {
    return NextResponse.next();
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
