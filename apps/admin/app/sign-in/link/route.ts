import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/src/server/env.ts";
import { OUTAGE_PATH, isUnanswered } from "@/src/server/outage.ts";
import { authClient } from "@/src/server/supabase.ts";
import { SESSION_COOKIE, cookieOptions, encodeSession } from "@/src/server/session-cookie.ts";

export const dynamic = "force-dynamic";

/**
 * Sign-in from the link in the email: `/sign-in/link?token_hash=…&type=email` (or `magiclink`).
 * The auth server checks the one-time token; the staff check happens on the next page as always.
 * For staging and production the email template should point here with `{{ .TokenHash }}`, or
 * show `{{ .Token }}` so staff can type the code instead (README: "Email template").
 */
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash") ?? "";
  const type = request.nextUrl.searchParams.get("type") === "magiclink" ? "magiclink" : "email";
  // A relative Location keeps the browser on the host it came in on (the cookie belongs to it).
  const back = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path } });
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(tokenHash)) return back("/sign-in");
  const { data, error } = await authClient().auth.verifyOtp({ token_hash: tokenHash, type });
  if (isUnanswered(error)) return back(OUTAGE_PATH);
  if (error || !data.session) return back("/sign-in?expired=1");
  // The link was opened from an email (another site), so a redirect would arrive without the
  // SameSite=Strict cookie. A tiny page that moves on by itself starts a same-site visit instead.
  const res = new NextResponse(
    '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/"><title>Signing in</title><p>Signing in… <a href="/">Continue</a></p>',
    { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
  res.cookies.set(
    SESSION_COOKIE,
    encodeSession({ accessToken: data.session.access_token, refreshToken: data.session.refresh_token, expiresAt: data.session.expires_at ?? 0 }),
    cookieOptions(env().production),
  );
  return res;
}
