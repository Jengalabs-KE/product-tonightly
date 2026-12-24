import type { MetadataRoute } from "next";
import { siteOrigin } from "@/src/site-origin";

// Public listings are open to search engines; private and per-person pages are not. Next serves
// robots only from the app root. Share cards (/cards/) stay open so link previews can fetch them.
export default async function robots(): Promise<MetadataRoute.Robots> {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/plans", "/me", "/sign-in", "/ask", "/api/", "/p/"] }],
    sitemap: `${await siteOrigin()}/sitemap.xml`,
  };
}
