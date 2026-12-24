// The footer and the site map both list the terms of use.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SITE_URL } from "@/src/consumer/lib/config";
import { Footer } from "@/src/consumer/components/Nav";
import sitemap from "../sitemap";

vi.mock("@/src/consumer/lib/server-api", () => ({ sharedServerApi: () => ({ call: () => Promise.reject(new Error("no API in this test")) }) }));
vi.mock("@/src/consumer/lib/collections", () => ({ collectionHref: (id: string) => `/collections/${id}`, publishedCollections: async () => ({ list: [] }) }));
vi.mock("@/src/consumer/components/LowDataSwitch", () => ({ LowDataSwitch: () => null }));

describe("/terms is listed", () => {
  it("in the footer", () => {
    expect(renderToStaticMarkup(<Footer />)).toMatch(/<a href="\/terms">Terms/);
  });
  it("in the site map, with the other legal pages", async () => {
    const urls = (await sitemap()).map((u) => u.url);
    for (const path of ["/privacy", "/terms", "/community-rules", "/takedown-policy", "/child-safety", "/delete-account"]) {
      expect(urls).toContain(`${SITE_URL}${path}`);
    }
  });
});
