// Where the web's legal links go. The full notices and the removal form live on the landing site, which has no
// address yet: a build without NEXT_PUBLIC_LANDING_URL must never link to it. Next.js writes the value in at build.

/** A page on the landing site, or null when the site has no address. */
export function landingPage(path: string): string | null {
  const site = process.env.NEXT_PUBLIC_LANDING_URL?.trim().replace(/\/+$/, "");
  return site ? `${site}${path}` : null;
}

/** The app's privacy notice: the landing site's, or this app's own summary. Never /privacy on the site, which
 *  covers only the website's forms. */
export const privacyHref = () => landingPage("/privacy/app/") ?? "/privacy";

/** The contact in docs/legal/05-takedown-policy.md. */
export const SUPPORT_EMAIL = "support@nucleus.business";
