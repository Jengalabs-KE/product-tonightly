import type { MetadataRoute } from "next";
import { SITE_URL } from "@/src/consumer/lib/config";

// Public listings are open to search engines; private and per-person pages are not.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/plans", "/me", "/sign-in", "/ask", "/cards/", "/api/", "/p/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
