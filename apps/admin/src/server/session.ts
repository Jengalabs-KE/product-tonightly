import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { StaffRole } from "../contract/admin.ts";
import { canOpen, isStaffRole, type ScreenId } from "../lib/roles.ts";
import { env } from "./env.ts";
import { OUTAGE_PATH, isUnanswered } from "./outage.ts";
import { authClient, staffClient } from "./supabase.ts";
import { SESSION_COOKIE, decodeSession, jwtClaims } from "./session-cookie.ts";

export interface Staff {
  userId: string;
  firstName: string;
  roles: StaffRole[];
  accessToken: string;
  aal: string;
}

export type SessionState =
  | { kind: "none" }
  | { kind: "not_staff"; userId: string }
  | { kind: "needs_mfa"; userId: string; accessToken: string }
  | { kind: "gateway_missing" }
  | { kind: "unavailable" }
  | { kind: "staff"; staff: Staff };

/** Who is asking, checked with the auth server and the staff roles table. Once per request. */
export const currentSession = cache(async (): Promise<SessionState> => {
  const e = env();
  if (e.gatewayHeader) {
    const h = await headers();
    if (!h.get(e.gatewayHeader)) return { kind: "gateway_missing" };
  } else if (e.production) {
    // In production the console runs only behind the access gateway (plan/01 section 6.1).
    return { kind: "gateway_missing" };
  }
  const jar = await cookies();
  const tokens = decodeSession(jar.get(SESSION_COOKIE)?.value);
  if (!tokens) return { kind: "none" };

  const { data, error } = await authClient().auth.getUser(tokens.accessToken);
  if (isUnanswered(error)) return { kind: "unavailable" };
  if (error || !data.user) return { kind: "none" };
  const userId = data.user.id;
  const aal = String(jwtClaims(tokens.accessToken).aal ?? "aal1");

  const db = staffClient(tokens.accessToken);
  // Own rows only (staff_roles policy). Suspended accounts and accounts waiting to be deleted lose the
  // console at once.
  const [{ data: roleRows, error: rolesError }, { data: me, error: meError }] = await Promise.all([
    db.from("staff_roles").select("role").eq("user_id", userId),
    db.from("users").select("first_name, status, deleted_at").eq("id", userId).maybeSingle(),
  ]);
  // A read that failed says nothing about the person: do not call them "not staff".
  if (rolesError || meError) return { kind: "unavailable" };
  const roles = (roleRows ?? []).map((r) => r.role).filter(isStaffRole);
  if (roles.length === 0 || !me || me.status !== "active" || me.deleted_at) return { kind: "not_staff", userId };
  if (e.requireMfa && aal !== "aal2") return { kind: "needs_mfa", userId, accessToken: tokens.accessToken };
  return { kind: "staff", staff: { userId, firstName: me.first_name ?? "Staff", roles, accessToken: tokens.accessToken, aal } };
});

/** Every page and action starts here. Signed out → sign-in; not staff → refused; wrong role → 404. Cannot tell → says so. */
export async function requireStaff(screen?: ScreenId): Promise<Staff> {
  const s = await currentSession();
  if (s.kind === "gateway_missing") redirect("/refused?why=gateway");
  if (s.kind === "unavailable") redirect(OUTAGE_PATH);
  if (s.kind === "none") redirect("/sign-in");
  if (s.kind === "not_staff") redirect("/refused?why=not-staff");
  if (s.kind === "needs_mfa") redirect("/sign-in/two-factor");
  if (screen && !canOpen(screen, s.staff.roles)) notFound();
  return s.staff;
}
