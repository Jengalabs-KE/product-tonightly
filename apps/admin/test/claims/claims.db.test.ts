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

/**
 * The read the detail page makes, as the signed-in staff member under row-level security. Needs a
 * database with every migration of this branch (policy audit_log_claims_read, pladm2_01).
 */
const TRAIL = `select action, actor_role, detail from public.audit_log where target_table = 'venue_claims' and target_id = $1 order by seq`;

describe("who can read a claim's decision trail", () => {
  it("a curator, ops and the founder each read the decision, the staff role and the reason", async () => {
    const id = await appClaim(db.world.users.member);
    expectOk(await db.act("curator", "claim.decide", { claimId: id, decision: "reject", reason: "Documents do not match" }));
    for (const who of ["curator", "ops", "founder"] as const) {
      const rows = await db.asUser<{ action: string; actor_role: string; detail: Record<string, unknown> }>(who, TRAIL, [id]);
      expect(rows, who).toHaveLength(1);
      expect(rows[0]!.action, who).toBe("admin.claim.reject");
      expect(rows[0]!.detail, who).toMatchObject({ reason: "Documents do not match", staff_role: "curator" });
    }
  });

  it("an approval is readable the same way", async () => {
    const id = await appClaim(db.world.users.member);
    expectOk(await db.act("ops", "claim.decide", { claimId: id, decision: "verify", reason: "Licence matches the listing" }));
    for (const who of ["curator", "ops", "founder"] as const) {
      const rows = await db.asUser<{ action: string; detail: Record<string, unknown> }>(who, TRAIL, [id]);
      expect(rows, who).toHaveLength(1);
      expect(rows[0]!.action, who).toBe("admin.claim.verify");
      expect(rows[0]!.detail, who).toMatchObject({ reason: "Licence matches the listing", staff_role: "ops" });
    }
  });

  it("a moderator, a plain member and a suspended curator read nothing", async () => {
    const id = await appClaim(db.world.users.member);
    expectOk(await db.act("ops", "claim.decide", { claimId: id, decision: "reject", reason: "Not the owner" }));
    for (const who of ["moderator", "member", "suspended"] as const) {
      expect(await db.asUser(who, TRAIL, [id]), who).toHaveLength(0);
      expect(await db.asUser(who, `select 1 from public.audit_log`), who).toHaveLength(0);
    }
  });

  it("a curator reads no audit row about any other table", async () => {
    const id = await appClaim(db.world.users.member);
    expectOk(await db.act("curator", "claim.decide", { claimId: id, decision: "reject", reason: "Documents do not match" }));
    const other = randomUUID();
    await db.q(`insert into public.audit_log (action, target_table, target_id, detail) values ('test.other', 'places', $1, '{}')`, [other]);
    const OTHER = `select 1 from public.audit_log where target_table = 'places' and target_id = $1`;
    expect(await db.asUser("ops", OTHER, [other])).toHaveLength(1); // the row is there
    expect(await db.asUser("curator", OTHER, [other])).toHaveLength(0);
    const seen = await db.asUser<{ target_table: string | null }>("curator", `select target_table from public.audit_log`);
    expect(seen.length).toBeGreaterThan(0);
    for (const r of seen) expect(r.target_table).toBe("venue_claims");
    // Rows with no target table (null) stay closed to a curator too.
    await db.q(`insert into public.audit_log (action, detail) values ('test.no_target', '{}')`);
    expect(await db.asUser("curator", `select 1 from public.audit_log where action = 'test.no_target'`)).toHaveLength(0);
    expect(await db.asUser("founder", `select 1 from public.audit_log where action = 'test.no_target'`)).toHaveLength(1);
  });

  it("a curator signed in without the second factor reads nothing where it is required", async () => {
    const id = await appClaim(db.world.users.member);
    expectOk(await db.act("curator", "claim.decide", { claimId: id, decision: "reject", reason: "Documents do not match" }));
    await db.q(`update public.app_config set value = 'true' where scope = 'global' and key = 'admin.require_aal2'`);
    expect(await db.asUser("curator", TRAIL, [id], "aal1", "https://auth.example.test")).toHaveLength(0);
    expect(await db.asUser("curator", TRAIL, [id], "aal2", "https://auth.example.test")).toHaveLength(1);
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

describe("a code claim and its code (needs migration pwfix_claims_01)", () => {
  const code = (claim: string, used: boolean, purpose = "claim") =>
    db.q(
      `insert into public.whatsapp_claim_codes (claim_id, place_id, purpose, code_hash, expected_hash, terms_version, expires_at, used_at)
       values ($1, $2, $3, md5($4) || md5($4), 'ph_' || md5($4), 'v1', now() + interval '7 days', case when $5::boolean then now() end)`,
      [claim, db.world.place, purpose, randomUUID(), used],
    );
  const status = async (id: string) => (await db.one<{ status: string }>(`select status from public.venue_claims where id = $1`, [id])).status;
  const ANSWER = `select code_came_back from public.admin_claim_codes where claim_id = $1`;

  it("asks for another check and a reason, then records both", async () => {
    const id = await appClaim(db.world.users.member, "code");
    await code(id, false);
    await code(id, true, "optin"); // a booking-number code says nothing about the claim
    expect(codeOf(await db.act("curator", "claim.decide", { claimId: id, decision: "verify", reason: "Looks right" }))).toBe("conflict");
    expect(codeOf(await db.act("curator", "claim.decide", { claimId: id, decision: "verify", checkedAnotherWay: true }))).toBe("invalid");
    expect(await status(id)).toBe("pending");
    expect(await db.audit("admin.claim.verify", id)).toHaveLength(0);
    expectOk(await db.act("curator", "claim.decide", { claimId: id, decision: "verify", checkedAnotherWay: true, reason: "Phoned the venue" }));
    expect(await status(id)).toBe("verified");
    expect((await db.audit("admin.claim.verify", id))[0]!.detail).toMatchObject({ reason: "Phoned the venue", checked_another_way: true });
  });

  it("the database asks for the reason itself", async () => {
    const id = await appClaim(db.world.users.member, "code");
    await expect(db.q(`select private.admin_claim_decide($1, $2, 'verify', null, '  ', true)`, [db.world.users.curator, id])).rejects.toThrow(/reason/);
  });

  it("a code that came back needs no tick, and a reject never does", async () => {
    const a = await appClaim(db.world.users.member, "code");
    expectOk(await db.act("curator", "claim.decide", { claimId: a, decision: "reject", reason: "Not the owner" }));
    const b = await appClaim(db.world.users.member, "code");
    await code(b, true);
    expectOk(await db.act("curator", "claim.decide", { claimId: b, decision: "verify", reason: "The code came back" }));
    expect((await db.audit("admin.claim.verify", b))[0]!.detail).not.toHaveProperty("checked_another_way");
  });

  it("the yes or no is for the roles that decide claims", async () => {
    const id = await appClaim(db.world.users.member, "code");
    for (const who of ["curator", "ops", "founder"] as const) expect(await db.asUser(who, ANSWER, [id]), who).toEqual([{ code_came_back: false }]);
    for (const who of ["moderator", "member", "suspended"] as const) expect(await db.asUser(who, ANSWER, [id]), who).toHaveLength(0);
    await code(id, true);
    expect(await db.asUser("curator", ANSWER, [id])).toEqual([{ code_came_back: true }]);
  });
});
