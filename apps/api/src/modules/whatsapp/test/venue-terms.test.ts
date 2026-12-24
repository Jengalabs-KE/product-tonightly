/**
 * While the full venue terms have blanks, nobody can accept them: the server refuses both ways in,
 * and nothing is filed.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { api, signIn, venueWithNumber, waEnv, type WaEnv } from "./wa-helpers";

const LINE = "Our venue terms are not final yet; we will write to you";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => {
  await e.close();
});

const filed = async (userId: string) =>
  (await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.venue_claims where user_id = ${userId}`)[0]!.n;

describe("venue terms still a draft", () => {
  it("refuses a venue claim, by every method", async () => {
    const v = await venueWithNumber(e);
    const m = await signIn(e);
    for (const body of [
      { method: "code", role: "owner" },
      { method: "site_link", role: "manager", siteLink: "https://example.com/tonightly" },
      { method: "documents", role: "owner", documentPaths: [`${m.userId}/licence.pdf`] },
    ]) {
      const r = await api(m, "POST", "/venue-claims", { placeId: v.placeId, termsVersion: "VT-1", ...body });
      expect(r.status).toBe(409);
      expect(r.json.error.message).toBe(LINE);
    }
    expect(await filed(m.userId)).toBe(0);
  });

  it("refuses a claim request from the place page", async () => {
    const v = await venueWithNumber(e);
    const m = await signIn(e);
    const r = await api(m, "POST", `/places/${v.placeId}/claim-requests`, { role: "owner", link: "https://example.com/about", termsVersion: "VT-1" });
    expect(r.status).toBe(409);
    expect(r.json.error.message).toBe(LINE);
    expect(await filed(m.userId)).toBe(0);
  });
});
