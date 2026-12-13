/**
 * Link-out minor findings (plmin2-fix1), checked without a database: the route table says `to` is
 * refused, and previews, prefetch and HEAD are not counted as a person.
 */
import { describe, expect, it } from "vitest";
import { LinkOutQuery } from "../../apps/api/src/modules/linkouts/contract";
import { countsAsPerson } from "../../apps/api/src/modules/linkouts";

type Ctx = Parameters<typeof countsAsPerson>[0];
const ctx = (method: string, headers: Record<string, string> = {}) =>
  ({ req: { method, header: (n: string) => headers[n.toLowerCase()] } }) as unknown as Ctx;

describe("LinkOutQuery", () => {
  it("refuses a `to`, even an empty one, as the handler does", () => {
    expect(LinkOutQuery.safeParse({ to: "https://evil.example" }).success).toBe(false);
    expect(LinkOutQuery.safeParse({ to: "" }).success).toBe(false);
  });
  it("still accepts utm_* and fbclid", () => {
    expect(LinkOutQuery.safeParse({ utm_source: "x", fbclid: "y", map: "google" }).success).toBe(true);
  });
});

describe("countsAsPerson", () => {
  const browser = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";
  it("counts a browser GET", () => expect(countsAsPerson(ctx("GET", { "user-agent": browser }))).toBe(true));
  it("does not count HEAD", () => expect(countsAsPerson(ctx("HEAD", { "user-agent": browser }))).toBe(false));
  it("does not count a chat preview or a crawler", () => {
    expect(countsAsPerson(ctx("GET", { "user-agent": "WhatsApp/2.23" }))).toBe(false);
    expect(countsAsPerson(ctx("GET", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }))).toBe(false);
    expect(countsAsPerson(ctx("GET", { "user-agent": "facebookexternalhit/1.1" }))).toBe(false);
  });
  it("does not count the named preview agents", () => {
    for (const ua of ["LinkedInBot/1.0", "Pinterestbot/1.0", "Twitterbot/1.0", "TelegramBot (like TwitterBot)", "Slackbot-LinkExpanding 1.0", "Mozilla/5.0 (compatible; Discordbot/2.0)", "Mozilla/5.0 SkypeUriPreview Preview/0.5"]) {
      expect(countsAsPerson(ctx("GET", { "user-agent": ua }))).toBe(false);
    }
  });
  it("counts a person in an app's built-in browser", () => {
    const inApp = `${browser} [LinkedInApp]/9.30`;
    expect(countsAsPerson(ctx("GET", { "user-agent": inApp }))).toBe(true);
    expect(countsAsPerson(ctx("GET", { "user-agent": `${browser} [Pinterest/iOS]` }))).toBe(true);
  });
  it("does not count browser prefetch", () => expect(countsAsPerson(ctx("GET", { "user-agent": browser, "sec-purpose": "prefetch" }))).toBe(false));
});
