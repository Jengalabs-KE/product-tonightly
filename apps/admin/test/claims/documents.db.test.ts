import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Db } from "../db/harness.ts";

/**
 * Round 3 major 2: staff open claim documents through public.staff_claim_document_open, which
 * checks the role, checks the path against the claim and logs each open. The migration is applied
 * inside the test transaction, like the harness does for the b21 files.
 */
const dir = join(import.meta.dirname, "../../../../supabase/migrations");
const file = readdirSync(dir).find((f) => f.endsWith("_b44v_03_claim_document_access.sql"))!;
const db = new Db();
beforeAll(async () => {
  await db.open();
  await db.client.query(readFileSync(join(dir, file), "utf8"));
});
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

const PATH = "claims/test/licence.pdf";

async function claim(): Promise<string> {
  return (
    await db.one<{ id: string }>(
      `insert into public.venue_claims (place_id, user_id, method, terms_version, channel, evidence_paths)
       values ($1, $2, 'documents', 'v1', 'app', array[$3]) returning id`,
      [db.world.place, db.world.users.member, PATH],
    )
  ).id;
}

async function open(who: "curator" | "ops" | "moderator" | "member", id: string, path: string): Promise<{ ok: boolean; result?: unknown; error?: string }> {
  await db.client.query("savepoint open_doc");
  try {
    // As the console's server does: the service role, with the staff member its session check found.
    await db.client.query("set local role service_role");
    const r = await db.client.query(`select public.staff_claim_document_open($1, $2, $3) as r`, [db.world.users[who], id, path]);
    return { ok: true, result: r.rows[0].r };
  } catch (e) {
    await db.client.query("rollback to savepoint open_doc");
    return { ok: false, error: (e as Error).message };
  } finally {
    await db.client.query("reset role");
  }
}

describe("opening a claim document", () => {
  it("a claims role gets the bucket and path, and the open is written to the audit log", async () => {
    const id = await claim();
    const r = await open("curator", id, PATH);
    expect(r.ok).toBe(true);
    expect(r.result).toEqual({ bucket: "venue-claims", path: PATH });
    const log = await db.audit("admin.claim.document_open", id);
    expect(log).toHaveLength(1);
    expect(log[0]!.actor).toBe(db.world.users.curator);
    expect(log[0]!.detail).toMatchObject({ path: PATH, staff_role: "curator" });
  });

  it("a path that is not in the claim's evidence_paths is refused and nothing is logged", async () => {
    const id = await claim();
    for (const bad of ["claims/other/secret.pdf", "../venue-claims/x", ""]) {
      const r = await open("ops", id, bad);
      expect(r.ok, bad).toBe(false);
    }
    expect(await db.audit("admin.claim.document_open", id)).toHaveLength(0);
  });

  it("the browser's own token (authenticated) cannot call it at all", async () => {
    const id = await claim();
    await db.client.query("savepoint direct");
    await db.client.query("set local role authenticated");
    await expect(db.client.query(`select public.staff_claim_document_open($1, $2, $3)`, [db.world.users.curator, id, PATH])).rejects.toThrow(/permission denied/);
    await db.client.query("rollback to savepoint direct");
    await db.client.query("reset role");
  });

  it("a moderator and a plain member are refused", async () => {
    const id = await claim();
    for (const who of ["moderator", "member"] as const) {
      const r = await open(who, id, PATH);
      expect(r.ok, who).toBe(false);
    }
    expect(await db.audit("admin.claim.document_open", id)).toHaveLength(0);
  });
});
