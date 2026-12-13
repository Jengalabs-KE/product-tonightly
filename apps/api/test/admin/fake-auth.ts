/** A stand-in for the auth server staff sign in to. Made-up key and addresses; nothing is called. */
import { jwtVerify, SignJWT } from "jose";

export const AUTH_URL = "http://auth.test";
export const ANON_KEY = "test-anon-key";
const KEY = new TextEncoder().encode("a-made-up-auth-server-key-for-tests-only-0123456789");

export async function staffToken(
  userId: string,
  opts: { aal?: string; expired?: boolean; forged?: boolean; issuer?: string; role?: string } = {},
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ role: opts.role ?? "authenticated", aal: opts.aal ?? "aal2" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer(opts.issuer ?? `${AUTH_URL}/auth/v1`)
    .setAudience("authenticated")
    .setIssuedAt(now - 120)
    .setExpirationTime(opts.expired ? now - 60 : now + 600)
    .sign(opts.forged ? new TextEncoder().encode("somebody-else's-key-which-the-server-does-not-know-000") : KEY);
}

/** `GET /auth/v1/user`: 200 with the user's ID for a token it signed, else 401. */
export const authFetch = (async (input: unknown, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  if (String(input) !== `${AUTH_URL}/auth/v1/user` || headers.get("apikey") !== ANON_KEY) return new Response("{}", { status: 404 });
  try {
    const { payload } = await jwtVerify((headers.get("authorization") ?? "").replace(/^Bearer /, ""), KEY);
    return Response.json({ id: payload.sub });
  } catch {
    return new Response("{}", { status: 401 });
  }
}) as typeof fetch;
