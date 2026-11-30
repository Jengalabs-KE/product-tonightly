import type { MetadataRoute } from "next";
import { SITE_URL } from "@/src/consumer/lib/config";

// Public listings are open to search engines; private and per-person pages are not. Next serves
// robots only from the app root. Share cards (/cards/) stay open so link previews can fetch them.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/plans", "/me", "/sign-in", "/ask", "/api/", "/p/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
