import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Db, codeOf, expectOk } from "../db/harness.ts";
import { CLAIM_COLUMNS } from "../../app/(console)/claims/model.ts";

/**
 * The claim decision against the local database (the same stand-in the API uses), each test
 * rolled back. Needs the local stack: pnpm --filter @tonightly/admin exec vitest run
 * -c test/claims/vitest.config.ts --project db
 */
const db = new Db();
beforeAll(() => db.open());
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

async function appClaim(user: string, method = "documents"): Promise<string> {
  return (
    await db.one<{ id: string }>(
      `insert into public.venue_claims (place_id, user_id, method, terms_version, channel, evidence_paths)
       values ($1, $2, $3, 'v1', 'app', array['claims/test/licence.pdf']) returning id`,
      [db.world.place, user, method],
    )
  ).id;
}

describe("claim decisions write the audit trail", () => {
  it("reject writes one audit row with the reason", async () => {
    const id = await appClaim(db.world.users.member);
    expect(codeOf(await db.act("curator", "claim.decide", { claimId: id, decision: "reject" }))).toBe("invalid");
    expect(await db.audit("admin.claim.reject", id)).toHaveLength(0);
    expectOk(await db.act("curator", "claim.decide", { claimId: id, decision: "reject", reason: "Documents do not match" }));
    const log = await db.audit("admin.claim.reject", id);
    expect(log).toHaveLength(1);
    expect(log[0]!.actor).toBe(db.world.users.curator);
    expect(log[0]!.detail).toMatchObject({ reason: "Documents do not match", staff_role: "curator" });
    expect((await db.one<{ status: string }>(`select status from public.venue_claims where id = $1`, [id])).status).toBe("rejected");
  });

  it("approve writes one audit row with the reason the screen sends", async () => {
    const id = await appClaim(db.world.users.member);
    expectOk(await db.act("ops", "claim.decide", { claimId: id, decision: "verify", reason: "Licence matches the listing" }));
    const log = await db.audit("admin.claim.verify", id);
    expect(log).toHaveLength(1);
    expect(log[0]!.detail).toMatchObject({ reason: "Licence matches the listing", staff_role: "ops", place_id: db.world.place });
    expect((await db.one<{ status: string }>(`select status from public.venue_claims where id = $1`, [id])).status).toBe("verified");
  });
});

const TRAIL = `select action, actor_role, detail from public.audit_log where target_table = 'venue_claims' and target_id = $1 order by seq`;

describe("the audit trail of a decided claim, read as the signed-in staff member", () => {
  it("a curator, ops and founder each read the decision, the staff role and the reason", async () => {
    const id = await appClaim(db.world.users.member);
    expectOk(await db.act("curator", "claim.decide", { claimId: id, decision: "reject", reason: "Documents do not match" }));
    for (const who of ["curator", "ops", "founder"] as const) {
      const rows = await db.asUser<{ action: string; actor_role: string; detail: Record<string, unknown> }>(who, TRAIL, [id]);
      expect(rows, who).toHaveLength(1);
      expect(rows[0]!.action).toBe("admin.claim.reject");
      expect(rows[0]!.detail).toMatchObject({ reason: "Documents do not match", staff_role: "curator" });
    }
  });

  it("a moderator, a plain member and a suspended curator read nothing", async () => {
    const id = await appClaim(db.world.users.member);
    expectOk(await db.act("ops", "claim.decide", { claimId: id, decision: "reject", reason: "Not a match" }));
    for (const who of ["moderator", "member", "suspended"] as const) {
      expect(await db.asUser(who, TRAIL, [id]), who).toHaveLength(0);
    }
  });

  it("a curator reads no audit row about another table", async () => {
    const other = randomUUID();
    await db.q(`insert into public.audit_log (action, target_table, target_id, detail) values ('test.other', 'places', $1, '{}')`, [other]);
    expect(await db.asUser("ops", `select 1 from public.audit_log where target_id = $1`, [other])).toHaveLength(1);
    expect(await db.asUser("curator", `select 1 from public.audit_log where target_id = $1`, [other])).toHaveLength(0);
    const mine = await db.asUser<{ target_table: string }>("curator", `select target_table from public.audit_log`);
    expect(mine.every((r) => r.target_table === "venue_claims")).toBe(true);
  });
});

describe("only the claims roles can decide", () => {
  it("a moderator, a plain member and a suspended curator are refused and nothing is written", async () => {
    const id = await appClaim(db.world.users.member);
    for (const who of ["moderator", "member", "suspended"] as const) {
      expect(codeOf(await db.act(who, "claim.decide", { claimId: id, decision: "reject", reason: "Not allowed" })), who).toBe("forbidden");
    }
    expect((await db.one<{ status: string }>(`select status from public.venue_claims where id = $1`, [id])).status).toBe("pending");
    expect(await db.audit("admin.claim.reject", id)).toHaveLength(0);
  });
});

describe("the claimant's contact stays sealed", () => {
  it("reading the screens' columns as a curator returns no contact, only the type", async () => {
    const id = (
      await db.one<{ id: string }>(
        `insert into public.venue_claims (channel, venue_name, area, claimant_name, role, contact_type, contact_enc, contact_hash, consent_version)
         values ('site', 'Fixture Grill', 'Westlands', 'Test Owner', 'owner', 'phone', $1, $2, 'v1') returning id`,
        [Buffer.from("sealed-test-bytes"), `h_${randomUUID()}`],
      )
    ).id;
    const rows = await db.asUser("curator", `select ${CLAIM_COLUMNS} from public.venue_claims where id = $1`, [id]);
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]!)).not.toEqual(expect.arrayContaining(["contact", "contact_enc", "contact_hash"]));
    expect(JSON.stringify(rows[0])).not.toContain("sealed-test-bytes");
    expect(rows[0]).toMatchObject({ contact_type: "phone" });
  });
});
