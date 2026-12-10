// Staging "Open as guest": drops this link's guest cookie (httpOnly, so only the server can), then
// sends the reviewer to /p/<code> as a brand-new guest. Anywhere but staging it is a 404.
import { guestCookieName, isLinkCode, viewAsAllowed } from "@/src/consumer/viewas/viewas";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ code: string }> }): Promise<Response> {
  if (!viewAsAllowed(process.env)) return new Response("Not found", { status: 404 });
  const { code } = await ctx.params;
  if (!isLinkCode(code)) return new Response("That is not a plan link.", { status: 400 });
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return new Response(null, {
    status: 303,
    headers: {
      // Same name and path as the guest page's own cookie, expired now.
      "set-cookie": `${guestCookieName(code)}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`,
      location: `/p/${code}`,
      "cache-control": "no-store",
    },
  });
}
