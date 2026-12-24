/** pwfix-takedowns: swap a wrong listing on an open request, a reason to remove, and what each role reads. Made-up rows only. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { COLUMNS } from "../../src/lib/columns.ts";
import { Db, codeOf, expectOk, pwfixTakedownsMigrations } from "./harness.ts";

const db = new Db();
beforeAll(() => db.open());
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

const R = "A reason for the test";
const status = async (table: string, id: string) =>
  (await db.one<{ listing_status: string }>(`select listing_status from public.${table} where id = $1`, [id])).listing_status;
const state = async (id: string) => (await db.one<{ state: string }>(`select state from public.takedown_requests where id = $1`, [id])).state;
const place = (id: string) => ({ table: "places", id });

async function request(opts: { legal?: boolean; type?: string } = {}): Promise<string> {
  return (await db.one<{ id: string }>(`insert into public.takedown_requests (channel, scope, legal_notice, request_type, due_at)
    values ('email', 'item', $1, $2, now()) returning id`, [opts.legal ?? false, opts.type ?? null])).id;
}
async function hidden(id: string, targets: unknown[], opts = {}): Promise<string> {
  const t = await request(opts);
  expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: targets.length ? targets : [place(id)] }));
  expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "hide" }));
  return t;
}

describe("a wrong listing", () => {
  it("is swapped: shown again, the right one hidden, the request still open; Remove then takes the right one only", async () => {
    const { place: wrong, place2: right } = db.world;
    const t = await hidden(wrong, []);
    const r = expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [place(right)] }));
    expect(r).toMatchObject({ shown_again: 1, still_hidden: 0 });
    expect(await status("places", wrong)).toBe("live");
    expect(await status("places", right)).toBe("hidden");
    expect(await state(t)).toBe("hidden");
    expect((await db.audit("admin.takedown.targets", t)).at(-1)!.detail).toMatchObject({ shown_again: [place(wrong)], hid: [place(right)] });
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "remove", reason: R }));
    expect(await status("places", wrong)).toBe("live");
    expect(await status("places", right)).toBe("removed");
  });

  it("stays hidden when it was hidden before, or another open request covers it", async () => {
    const { place: a, place2: b } = db.world;
    expectOk(await db.act("curator", "listing.status", { table: "places", id: a, status: "hidden", reason: R }));
    const other = await request();
    expectOk(await db.act("curator", "takedown.targets", { requestId: other, targets: [place(b)] }));
    const t = await hidden(a, [place(a), place(b)]);
    const r = expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [] }));
    expect(r).toMatchObject({ shown_again: 0, still_hidden: 2 });
    expect(await status("places", a)).toBe("hidden");
    expect(await status("places", b)).toBe("hidden");
  });

  it("goes back to what it was: one not published yet is not published by the swap or a reject", async () => {
    const { place: a } = db.world;
    await db.q(`update public.places set listing_status = 'candidate' where id = $1`, [a]);
    const t = await hidden(a, []);
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [] }));
    expect(await status("places", a)).toBe("candidate");
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [place(a)] }));
    expect(await status("places", a)).toBe("hidden");
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "reject", reason: R }));
    expect(await status("places", a)).toBe("candidate");
  });

  it("a later reject does not show a listing the request let go and staff hid for another reason", async () => {
    const { place: a, place2: b } = db.world;
    const t = await hidden(a, []);
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [place(b)] }));
    expectOk(await db.act("curator", "listing.status", { table: "places", id: a, status: "hidden", reason: R }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "reject", reason: R }));
    expect(await status("places", a)).toBe("hidden");
    expect(await status("places", b)).toBe("live");
  });

  it("on a legal notice only the founder swaps it", async () => {
    const { place: a, place2: b } = db.world;
    const t = await hidden(a, [], { legal: true });
    expect(codeOf(await db.act("curator", "takedown.targets", { requestId: t, targets: [place(b)] }))).toBe("forbidden");
    expect(await status("places", a)).toBe("hidden");
    expectOk(await db.act("founder", "takedown.targets", { requestId: t, targets: [place(b)] }));
    expect(await status("places", a)).toBe("live");
  });

  it("a listing that was removed cannot be taken off", async () => {
    const { place: a } = db.world;
    const t = await hidden(a, [place(a), `item:take:${a}`]);
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "remove", reason: R }));
    expect(await state(t)).toBe("hidden"); // a named item is left
    expect(codeOf(await db.act("curator", "takedown.targets", { requestId: t, targets: [] }))).toBe("conflict");
    expect(await status("places", a)).toBe("removed");
  });
});

describe("remove", () => {
  it("is refused without a reason, by the contract and by the database, and the record keeps the reason", async () => {
    const t = await hidden(db.world.place, []);
    expect(codeOf(await db.act("curator", "takedown.act", { requestId: t, action: "remove" }))).toBe("invalid");
    await db.q("savepoint raw");
    await expect(db.q(`select private.admin_takedown_act($1, $2, 'remove')`, [db.world.users.curator, t])).rejects.toMatchObject({ code: "22023" });
    await db.q("rollback to savepoint raw");
    expect(await status("places", db.world.place)).toBe("hidden");
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "remove", reason: R }));
    expect((await db.one<{ decision_reason: string }>(`select decision_reason from public.takedown_requests where id = $1`, [t])).decision_reason).toBe(R);
  });
});

describe("what a role reads of a request", () => {
  it("staff read the console's columns and no others", async () => {
    const t = await request();
    for (const who of ["curator", "ops", "founder"] as const) {
      expect(await db.asUser(who, `select ${COLUMNS.takedown_requests} from public.takedown_requests where id = $1`, [t])).toHaveLength(1);
      for (const c of ["requester_contact_enc", "contact_hash", "contact"]) {
        await expect(db.asUser(who, `select ${c} from public.takedown_requests where id = $1`, [t]), `${who} ${c}`).rejects.toMatchObject({ code: "42501" });
      }
    }
    expect(await db.asUser("moderator", `select id from public.takedown_requests where id = $1`, [t])).toHaveLength(0);
    expect(await db.asUser("member", `select id from public.takedown_requests where id = $1`, [t])).toHaveLength(0);
  });

  it("requests about waitlist details go to those who read the waitlist", async () => {
    const t = await request({ type: "remove_my_data" });
    const seen = async (who: "curator" | "ops" | "founder") => (await db.asUser(who, `select id from public.takedown_requests where id = $1`, [t])).length;
    expect([await seen("curator"), await seen("ops"), await seen("founder")]).toEqual([0, 1, 1]);
  });
});

it("the database step can be run twice", async () => {
  for (const sql of pwfixTakedownsMigrations()) await db.q(sql);
});
