/**
 * Who is asking. The console signs staff in with the auth server, not with this API, so the API
 * asks that auth server whether a token is good and whose it is. The app's own access tokens
 * (members, web guests, the staging seeded sign-in) are never accepted here.
 *
 * Settings, both empty by default; while either is empty the admin route is closed:
 *   ADMIN_AUTH_URL       the base address of the auth server the console signs in to
 *                        (the console's NEXT_PUBLIC_SUPABASE_URL, as the API can reach it)
 *   ADMIN_AUTH_ANON_KEY  that server's public (anon) key
 */
import { decodeJwt, type JWTPayload } from "jose";
import { ISSUER } from "../auth/tokens";

export interface AdminAuth {
  url: string;
  anonKey: string;
}

export function loadAdminAuth(e: NodeJS.ProcessEnv = process.env): AdminAuth | null {
  const url = e.ADMIN_AUTH_URL?.trim().replace(/\/+$/, "");
  const anonKey = e.ADMIN_AUTH_ANON_KEY?.trim();
  return url && anonKey ? { url, anonKey } : null;
}

export type StaffToken = { kind: "ok"; userId: string; aal: string } | { kind: "refused" } | { kind: "unavailable" };

export async function checkStaffToken(auth: AdminAuth, token: string, fetchFn: typeof fetch = fetch): Promise<StaffToken> {
  // Cheap refusals first. None of these claims is trusted until the auth server accepts the token.
  let claims: JWTPayload;
  try {
    claims = decodeJwt(token);
  } catch {
    return { kind: "refused" };
  }
  // The app's own tokens may share the auth server's signing key, so they are refused by name.
  if (claims.iss === ISSUER) return { kind: "refused" };
  if (claims.role !== "authenticated" || typeof claims.sub !== "string") return { kind: "refused" };
  if (typeof claims.exp !== "number" || claims.exp * 1000 <= Date.now()) return { kind: "refused" };

  let res: Response;
  try {
    res = await fetchFn(`${auth.url}/auth/v1/user`, {
      headers: { apikey: auth.anonKey, authorization: `Bearer ${token}` },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { kind: "unavailable" };
  }
  if (res.status >= 500 || res.status === 429) return { kind: "unavailable" };
  if (res.status !== 200) return { kind: "refused" };
  const user = (await res.json().catch(() => null)) as { id?: unknown } | null;
  if (!user || user.id !== claims.sub) return { kind: "refused" };
  // The auth server has checked the signature, so the token's own second-factor level holds.
  return { kind: "ok", userId: claims.sub, aal: typeof claims.aal === "string" ? claims.aal : "aal1" };
}
