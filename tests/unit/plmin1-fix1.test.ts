/**
 * plmin1 fix1: the plan card's head count line, the guest reset, and the re-open cutoff.
 * These run on a scripted fake database handle: every query is matched by its text and the
 * text of each query is recorded, so a test can say what was (and was not) sent.
 */
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = (p: string) => fileURLToPath(new URL(`../../apps/api/src/modules/plans/${p}`, import.meta.url));

type Responder = [RegExp, unknown[] | ((sql: string, values: unknown[]) => unknown[])];

function fakeTx(responders: Responder[]) {
  const log: { sql: string; values: unknown[] }[] = [];
  const tx = ((strings: TemplateStringsArray | unknown[], ...values: unknown[]) => {
    if (!Array.isArray((strings as TemplateStringsArray).raw)) return strings; // tx(list) helper
    const sql = (strings as TemplateStringsArray).join("?").replace(/\s+/g, " ").trim();
    log.push({ sql, values });
    const hit = responders.find(([re]) => re.test(sql));
    const out = hit ? (typeof hit[1] === "function" ? hit[1](sql, values) : hit[1]) : [];
    return Promise.resolve(out);
  }) as unknown as import("../../apps/api/src/lib/db").Tx;
  (tx as unknown as { json: (v: unknown) => unknown }).json = (v) => v;
  return { tx, log, ran: (re: RegExp) => log.some((l) => re.test(l.sql)) };
}

describe("card head count line: a claimed name joined from the link", () => {
  it("counts a claimed name under joined here, and an unclaimed one under added by", async () => {
    const { planCard } = await import("../../apps/api/src/modules/plans/card");
    const { tx } = fakeTx([
      [/from public\.plan_members where plan_id = \? and user_id/, [{ state: "in", joinApproved: true }]],
      [/from public\.plan_changes/, []],
      [/count\(\*\) filter \(where state = 'in'\)/, [{ inCount: 1, pending: 0 }]],
      [/from public\.plan_guests where plan_id = \? and join_approved/, [
        { kind: "named", state: "in", addedBy: "org", claimed: true },
        { kind: "named", state: "in", addedBy: "org", claimed: false },
      ]],
      [/from public\.users/, [{ id: "org", firstName: "Wanjiru" }]],
      [/from public\.plan_members\s*where plan_id = \? and join_approved and state = 'in' and user_id/, [{ userId: "org" }]],
      [/from public\.votes v/, []],
    ]);
    const card = await planCard(tx, { id: "p", status: "gathering", organiserId: "org", headCount: null, lockReason: null }, "me");
    expect(card.headCount.total).toBe(3);
    expect(card.headCount.line).toBe("3 going: 2 joined here, 1 added by Wanjiru");
  });

  it("a claimed name stays claimed after a reset on a happened plan (token gone, joined by name chip)", async () => {
    const { planCard } = await import("../../apps/api/src/modules/plans/card");
    // The fake stands in for the database: it applies the card's own claimed test to a row whose
    // token_hash was cleared by the reset but whose joined_via is still 'name_chip'.
    const row = { kind: "named", state: "in", added_by: "org", token_hash: null, joined_via: "name_chip" };
    const { tx, log } = fakeTx([
      [/from public\.plan_members where plan_id = \? and user_id/, [{ state: "in", joinApproved: true }]],
      [/from public\.plan_changes/, []],
      [/count\(\*\) filter \(where state = 'in'\)/, [{ inCount: 1, pending: 0 }]],
      [/from public\.plan_guests where plan_id = \? and join_approved/, (sql) => {
        const chip = /token_hash is not null or joined_via = 'name_chip'/.test(sql);
        return [{ kind: row.kind, state: row.state, addedBy: row.added_by, claimed: chip ? row.token_hash !== null || row.joined_via === "name_chip" : row.token_hash !== null }];
      }],
      [/from public\.users/, [{ id: "org", firstName: "Wanjiru" }]],
      [/from public\.plan_members\s*where plan_id = \? and join_approved and state = 'in' and user_id/, [{ userId: "org" }]],
      [/from public\.votes v/, []],
    ]);
    const card = await planCard(tx, { id: "p", status: "happened", organiserId: "org", headCount: null, lockReason: null }, "me");
    expect(log.some((l) => /token_hash is not null or joined_via = 'name_chip'/.test(l.sql))).toBe(true);
    expect(card.headCount.total).toBe(2);
    expect(card.headCount.line).toContain("2 joined here");
    expect(card.headCount.line).not.toContain("added by");
  });
});

describe("reset of the plan link", () => {
  let planRow: Record<string, unknown>;
  beforeEach(() => {
    planRow = { id: "p", status: "booked", headCount: null, organiserId: "u1", kind: "plan", mode: "simple", shape: "group" };
    vi.resetModules();
    vi.doMock(api("engine"), () => ({ isLoop: () => true, lockPlanRow: async () => planRow }));
    vi.doMock(api("read"), () => ({ requireOrganiser: async () => undefined }));
  });

  const call = async (tx: unknown, confirm: boolean) => {
    const { guestAdminHandlers } = await import("../../apps/api/src/modules/plans/guests-admin");
    const deps = { db: { service: (_u: string, fn: (t: unknown) => unknown) => fn(tx) } };
    return (guestAdminHandlers.resetPlanLink as unknown as (c: unknown) => Promise<unknown>)({
      deps, user: { userId: "u1" }, params: { planId: "p" }, query: confirm ? { confirm: "true" } : {},
    });
  };
  const counts = (light: number, total: number): Responder => [/as light,/, [{ light, total }]];

  it("a head count set by hand is not said to move", async () => {
    planRow.headCount = 8;
    const { tx } = fakeTx([counts(2, 5)]);
    const err = await call(tx, false).catch((e: Error) => e);
    expect((err as Error).message).toContain("2 guests will need to rejoin");
    expect((err as Error).message).toContain("The head count stays at 8 (set by hand).");
    expect((err as Error).message).not.toContain("goes to");
  });

  it("a decided plan logs the new head count when light guests are dropped", async () => {
    const f = fakeTx([counts(2, 5), [/select\s*\(select count\(\*\) from public\.plan_members.*as total\s*$/, [{ total: 3 }]]]);
    await call(f.tx, true);
    const ins = f.log.find((l) => /insert into public\.plan_changes/.test(l.sql));
    expect(ins).toBeTruthy();
    expect(ins!.sql).toContain("'head_count'");
    expect(ins!.values).toContain("Head count: 3.");
  });

  it("logs nothing when the head count is set by hand", async () => {
    planRow.headCount = 8;
    const f = fakeTx([counts(2, 5)]);
    await call(f.tx, true);
    expect(f.ran(/insert into public\.plan_changes/)).toBe(false);
  });

  it("on a plan that is over, a claimed name keeps its votes and only loses its token", async () => {
    planRow.status = "happened";
    const f = fakeTx([counts(0, 2), [/kind = 'named' and token_hash is not null/, [{ id: "g1" }]]]);
    await call(f.tx, false);
    expect(f.ran(/delete from public\.votes/)).toBe(false);
    expect(f.ran(/set token_hash = null, updated_at = now\(\)/)).toBe(true);
    expect(f.ran(/delete from public\.plan_guests/)).toBe(false);
  });
});

describe("close and re-open", () => {
  const table = Date.parse("2026-12-10T18:00:00Z");
  const now = Date.parse("2026-12-10T14:00:00Z");
  let row: Record<string, unknown>;
  beforeEach(() => {
    row = { id: "p", status: "locked", shape: "group", organiserId: "u1", timeZone: "Africa/Nairobi", mode: "simple" };
    vi.resetModules();
    vi.doMock(api("engine"), () => ({ isLoop: () => true, lockPlanRow: async () => row }));
    vi.doMock(api("read"), () => ({ requireOrganiser: async () => undefined }));
    // Build @tonightly/geo and @tonightly/huddle-engine first (pnpm --filter ... build), or the
    // imports below fail. The two engine functions close.ts uses are stood in for.
    vi.doMock("@tonightly/huddle-engine", () => ({ v2: { cutoffOf: () => undefined, k2LockAt: (c: number) => c + 15 * 60_000 } }));
    vi.doMock(api("loop"), () => ({
      loadLoop: async () => ({ state: { now }, plan: { tableTime: table } }),
      settleLoop: async () => undefined,
    }));
    vi.doMock(fileURLToPath(new URL("../../apps/api/src/modules/bookings/self/routes", import.meta.url)), () => ({
      cancelText: () => "text", changeBooking: async () => undefined, COLUMNS: () => "", FINAL_STATES: [], isSelfRoute: () => true,
    }));
  });

  it("re-open drops the plan's open desk requests", async () => {
    const f = fakeTx([]);
    const { reopenLoop } = await import("../../apps/api/src/modules/plans/close");
    await reopenLoop(f.tx, row as never, "u1");
    expect(f.ran(/update public\.booking_desk_requests set status = 'dropped'/)).toBe(true);
    expect(f.ran(/booking_desk_requests set .*handled_by/)).toBe(false);
  });

  it("re-open keeps the cutoff a K2 gap before the table, never after", async () => {
    const f = fakeTx([]);
    const { reopenLoop } = await import("../../apps/api/src/modules/plans/close");
    await reopenLoop(f.tx, row as never, "u1", new Date(table).toISOString());
    const upd = f.log.find((l) => /update public\.plans set status = 'voting'/.test(l.sql))!;
    const deadline = upd.values.find((v) => v instanceof Date) as Date;
    expect(deadline.getTime()).toBe(table - 15 * 60_000);
  });

  it("re-open refuses when no room is left before the table", async () => {
    const f = fakeTx([]);
    const { reopenLoop } = await import("../../apps/api/src/modules/plans/close");
    await expect(reopenLoop(f.tx, row as never, "u1", new Date(table).toISOString().replace("18:00", "14:00"))).rejects.toThrow(
      /deadline must be at least a minute/,
    );
  });

  it("re-open says the table is too soon, with or without an asked deadline", async () => {
    vi.doMock(api("loop"), () => ({
      loadLoop: async () => ({ state: { now: table - 10 * 60_000 }, plan: { tableTime: table } }),
      settleLoop: async () => undefined,
    }));
    vi.resetModules();
    const f = fakeTx([]);
    const again = await import("../../apps/api/src/modules/plans/close");
    await expect(again.reopenLoop(f.tx, row as never, "u1")).rejects.toThrow("The table is too soon to open the vote again.");
    await expect(again.reopenLoop(f.tx, row as never, "u1", new Date(table).toISOString())).rejects.toThrow(
      "The table is too soon to open the vote again.",
    );
  });

  it("cancel drops the plan's open desk requests", async () => {
    row.status = "booked";
    const f = fakeTx([]);
    const { closePlan } = await import("../../apps/api/src/modules/plans/close");
    await closePlan(f.tx, "p", "u1");
    expect(f.ran(/update public\.booking_desk_requests set status = 'dropped'/)).toBe(true);
    expect(f.ran(/booking_desk_requests set .*handled_by/)).toBe(false);
  });
});
