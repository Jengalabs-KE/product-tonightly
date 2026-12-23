import { describe, expect, it } from "vitest";
import type { WhatsappConfig } from "../config";
import { StaffClaimDecisionBody } from "../contract";
import { whatsappHandlers } from "../routes";

/** The staff decision on a venue claim, with a stand-in for the database that records what was run. */
const CLAIM = "00000000-0000-4000-8000-0000000000a1";
const PLACE = "00000000-0000-4000-8000-0000000000f1";
const cfg = { gateway: { phoneHashPepper: "x".repeat(32), displayNumber: "254700000001" } } as unknown as WhatsappConfig;

function setup(claim: { method: string; codeCameBack: boolean }) {
  const ran: { sql: string; values: unknown[] }[] = [];
  let status = "pending";
  const tx = Object.assign(
    (parts: TemplateStringsArray, ...values: unknown[]) => {
      const sql = parts.join("?").replace(/\s+/g, " ");
      ran.push({ sql, values });
      if (/update public\.venue_claims set status = '(verified|rejected)'.*where id/.test(sql)) status = /'(verified|rejected)'/.exec(sql)![1]!;
      const rows = sql.includes("from public.venue_claims vc")
        ? [{ id: CLAIM, placeId: PLACE, placeName: "Fixture Grill", role: "owner", status, whatsappBookings: false, createdAt: new Date(0), verifiedAt: null, venueLink: null, evidencePaths: [], claimantFirstName: "Test", userId: "u1", ...claim }]
        : sql.includes("select id from public.venue_claims")
          ? [{ id: CLAIM }]
          : [];
      return Promise.resolve(rows);
    },
    { json: (v: unknown) => v },
  );
  const deps = { db: { service: (_: unknown, fn: (t: unknown) => unknown) => fn(tx) } };
  const h = whatsappHandlers(cfg) as unknown as Record<string, (a: unknown) => Promise<Record<string, never>>>;
  const call = (name: string, extra: object) => h[name]!({ deps, user: { userId: "staff" }, params: { claimId: CLAIM }, ...extra });
  return { ran, decide: (body: object) => call("staffDecideVenueClaim", { body }), list: () => call("staffListVenueClaims", { query: { status: "pending" } }), status: () => status };
}

describe("a staff decision on a claim", () => {
  it("without the tick it asks for another check, and nothing changes", async () => {
    const s = setup({ method: "code", codeCameBack: false });
    await expect(s.decide({ decision: "verify" })).rejects.toMatchObject({ status: 409 });
    expect(s.status()).toBe("pending");
    expect(s.ran.filter((r) => /^\s*(update|insert|delete|select private\.log)/.test(r.sql))).toEqual([]);
  });

  it("with the tick and a reason it is approved, and both are logged", async () => {
    const s = setup({ method: "code", codeCameBack: false });
    await s.decide({ decision: "verify", checkedAnotherWay: true, reason: "Phoned the number on its website" });
    expect(s.status()).toBe("verified");
    expect(s.ran.find((r) => r.sql.includes("private.log"))!.values).toContainEqual({ by: "staff", reason: "Phoned the number on its website", checked_another_way: true });
  });

  it.each([
    { method: "code", codeCameBack: true },
    { method: "documents", codeCameBack: false },
    { method: "site_link", codeCameBack: false },
  ])("no tick is needed for %j", async (claim) => {
    const s = setup(claim);
    await s.decide({ decision: "verify" });
    expect(s.status()).toBe("verified");
  });

  it("a reject needs no tick", async () => {
    const s = setup({ method: "code", codeCameBack: false });
    await s.decide({ decision: "reject" });
    expect(s.status()).toBe("rejected");
  });

  it("the list gives a yes or no, never the code", async () => {
    const s = setup({ method: "code", codeCameBack: false });
    const { claims } = (await s.list()) as unknown as { claims: Record<string, unknown>[] };
    expect(claims[0]).toMatchObject({ codeCameBack: false });
    expect(JSON.stringify(claims)).not.toMatch(/hash|"code":/);
  });

  it("the tick needs a reason", () => {
    expect(StaffClaimDecisionBody.safeParse({ decision: "verify", checkedAnotherWay: true }).success).toBe(false);
    expect(StaffClaimDecisionBody.safeParse({ decision: "verify", checkedAnotherWay: true, reason: "  " }).success).toBe(false);
    expect(StaffClaimDecisionBody.safeParse({ decision: "verify", checkedAnotherWay: true, reason: "Phoned them" }).success).toBe(true);
    expect(StaffClaimDecisionBody.safeParse({ decision: "verify" }).success).toBe(true);
  });
});
