"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { adminActions, type AdminActionName, type AdminResponse } from "../contract/admin.ts";
import { whatToFix } from "../lib/fieldcheck.ts";
import { sortedByOther, stillToSort } from "./data.ts";
import { landingFor } from "../lib/roles.ts";
import { runAction } from "./api/index.ts";
import { env } from "./env.ts";
import { OUTAGE_MESSAGE, isDown, isUnanswered } from "./outage.ts";
import { currentSession, requireStaff } from "./session.ts";
import { SESSION_COOKIE, cookieOptions, encodeSession } from "./session-cookie.ts";
import { authClient } from "./supabase.ts";

export interface FormState {
  ok?: boolean;
  message?: string;
  email?: string;
  step?: "email" | "code";
}

const email = z.string().trim().toLowerCase().email().max(200);

/** Step 1: send a one-time code. Only existing accounts get one (no sign-up from the console). */
export async function requestCode(prev: FormState, form: FormData): Promise<FormState> {
  const parsed = email.safeParse(form.get("email"));
  if (!parsed.success) return { ok: false, step: "email", message: "Enter your work email." };
  const { error } = await authClient().auth.signInWithOtp({ email: parsed.data, options: { shouldCreateUser: false } });
  // After a failed "Send again" the code box stays: the person may still hold a good code.
  const step = prev.step === "code" && prev.email === parsed.data ? "code" : "email";
  // The same answer whether or not the address has an account, so the form cannot be used to find staff.
  if (error && !/signups not allowed|not found|otp_disabled/i.test(error.message)) {
    if (/rate limit|too many/i.test(error.message)) return { ok: false, step, email: parsed.data, message: "Too many codes asked for. Wait a minute." };
    if (isDown(error) && (await signInServiceDown())) return { ok: false, step, email: parsed.data, message: OUTAGE_MESSAGE };
  }
  return { ok: true, step: "code", email: parsed.data, message: "If this address has a staff account, an email is on its way. Open its link, or type its code here." };
}

/**
 * Asked only after a send has failed. A failure for one address alone must get the usual answer, so
 * the outage is told only when an address that has no account fails too. Nothing is sent to it.
 */
async function signInServiceDown(): Promise<boolean> {
  const { error } = await authClient().auth.signInWithOtp({ email: `check-${crypto.randomUUID()}@plansy.invalid`, options: { shouldCreateUser: false } });
  return isDown(error);
}

/** Step 2: check the code, open the session, and send the person to their first screen. */
export async function verifyCode(_prev: FormState, form: FormData): Promise<FormState> {
  const parsedEmail = email.safeParse(form.get("email"));
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!parsedEmail.success || !/^\d{6,10}$/.test(code)) {
    return { ok: false, step: "code", email: parsedEmail.success ? parsedEmail.data : "", message: "Enter the code from the email." };
  }
  const { data, error } = await authClient().auth.verifyOtp({ email: parsedEmail.data, token: code, type: "email" });
  if (isUnanswered(error)) return { ok: false, step: "code", email: parsedEmail.data, message: OUTAGE_MESSAGE };
  if (error || !data.session) return { ok: false, step: "code", email: parsedEmail.data, message: "That code is wrong or has expired." };
  const jar = await cookies();
  jar.set(
    SESSION_COOKIE,
    encodeSession({ accessToken: data.session.access_token, refreshToken: data.session.refresh_token, expiresAt: data.session.expires_at ?? 0 }),
    cookieOptions(env().production),
  );
  const s = await currentSession();
  if (s.kind === "staff") redirect(landingFor(s.staff.roles));
  if (s.kind === "needs_mfa") redirect("/sign-in/two-factor");
  // Signed in but not known to be staff: end the session at once.
  jar.delete(SESSION_COOKIE);
  if (s.kind === "unavailable") return { ok: false, step: "code", email: parsedEmail.data, message: OUTAGE_MESSAGE };
  redirect("/refused?why=not-staff");
}

/** Both steps of the sign-in page in one state, so that the newest answer is the one that shows. A form with a code box checks it; any other asks for a code. */
export async function signInStep(prev: FormState, form: FormData): Promise<FormState> {
  return form.has("code") ? verifyCode(prev, form) : requestCode(prev, form);
}

/** Second factor (TOTP) when ADMIN_REQUIRE_MFA is on: verify a code from the authenticator app. */
export async function verifySecondFactor(_prev: FormState, form: FormData): Promise<FormState> {
  const s = await currentSession();
  if (s.kind === "unavailable") return { ok: false, message: OUTAGE_MESSAGE };
  if (s.kind !== "needs_mfa") redirect("/sign-in");
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { ok: false, message: "Enter the 6-digit code from your authenticator app." };
  const jar = await cookies();
  const client = authClient();
  const raw = jar.get(SESSION_COOKIE)?.value;
  const { decodeSession } = await import("./session-cookie.ts");
  const tokens = decodeSession(raw);
  if (!tokens) redirect("/sign-in");
  await client.auth.setSession({ access_token: tokens.accessToken, refresh_token: tokens.refreshToken });
  const factors = await client.auth.mfa.listFactors();
  if (isUnanswered(factors.error)) return { ok: false, message: OUTAGE_MESSAGE };
  const totp = factors.data?.totp?.find((f) => f.status === "verified");
  if (!totp) return { ok: false, message: "No authenticator app is set up for this account, and this console cannot set one up. The founder adds it with the sign-in service's own tools. If you are the founder, do that there, then sign in again." };
  const v = await client.auth.mfa.challengeAndVerify({ factorId: totp.id, code });
  if (isUnanswered(v.error)) return { ok: false, message: OUTAGE_MESSAGE };
  if (v.error || !v.data) return { ok: false, message: "That code is wrong. Try the next one." };
  jar.set(
    SESSION_COOKIE,
    encodeSession({ accessToken: v.data.access_token, refreshToken: v.data.refresh_token, expiresAt: Math.floor(Date.now() / 1000) + v.data.expires_in }),
    cookieOptions(env().production),
  );
  redirect("/");
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/sign-in");
}

/**
 * The one door for staff actions from the screens. The name must be a contract action; the input
 * is checked against the contract; the role is checked here, in the API and in the database.
 */
export async function runAdminAction(name: string, input: unknown): Promise<AdminResponse> {
  const staff = await requireStaff();
  if (!Object.hasOwn(adminActions, name)) return { ok: false, error: { code: "invalid", message: "Unknown action." } };
  const wrong = whatToFix(name, input);
  if (wrong) return { ok: false, error: { code: "invalid", message: wrong } };
  // Looked at just before the save: the second of two people is told, not heard over the first.
  if (name === "placeKind.set" && !(await stillToSort(staff, (input as { placeId?: unknown })?.placeId))) {
    // The page is not refreshed here: that takes the place's row away, and this message with it.
    const what = (await sortedByOther(staff, (input as { placeId: string }).placeId)) ? "Someone else has sorted this place already." : "This place is no longer waiting.";
    return { ok: false, error: { code: "conflict", message: `${what} Reload the page to see the list as it is now.` } };
  }
  const result = await runAction(staff, name as AdminActionName, input);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
