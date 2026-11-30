/**
 * The WhatsApp worker's own rules: one holder of the gateway at a time, a stale holder cannot
 * write or send, the database round-trips the gateway's state exactly, and a failed unit of work
 * leaves nothing half-saved in memory.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LostLease } from "../lease";
import { diffSnapshots } from "../lib";
import { loadSnapshot } from "../persist";
import { NotLeader, WhatsappRuntime } from "../runtime";
import { signIn, venueWithNumber, waEnv, waNumber, type WaEnv } from "./wa-helpers";

let e: WaEnv;
const run = randomUUID().slice(0, 8);
const CRASHED = `test:crashed:${run}`;
const FRESH = `test:fresh:${run}`;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => {
  await e.close();
});

describe("one worker holds the gateway", () => {
  it("a second worker is refused while the first holds the lease, and takes over when it lapses", async () => {
    await e.say(waNumber(), "help");
    const second = new WhatsappRuntime(e.deps, e.wa, { transport: e.graph, holder: "wa-second", clock: e.clock });
    await expect(second.run(async () => 1)).rejects.toBeInstanceOf(NotLeader);
    await e.admin.sql`update public.whatsapp_lease set lease_until = now() - interval '1 second'`;
    expect(await second.run(async () => 2)).toBe(2);
    // The first worker comes back: it may not write over the new holder.
    await expect(e.rt.run(async () => 3)).rejects.toBeInstanceOf(NotLeader);
    await second.stop();
  });

  it("a worker whose lease moved during its work saves nothing and cannot send", async () => {
    await e.restart();
    const who = waNumber();
    await e.say(who, "help");
    const before = e.graph.to(who).length;
    await expect(
      e.rt.run(async (gw) => {
        // Someone else takes the gateway while this unit runs.
        await e.admin.sql`update public.whatsapp_lease set holder = 'wa-intruder', epoch = epoch + 1, lease_until = now() + interval '1 minute'`;
        return gw.ctx.sender.send(gw.ctx.hasher.hash(who), { type: "text", body: "should not go" }, { purpose: "test", idempotencyKey: "test:fence" });
      }),
    ).rejects.toBeInstanceOf(LostLease);
    expect(e.graph.to(who).length).toBe(before);
    const [k] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.whatsapp_send_keys where key = 'test:fence'`;
    expect(k!.n).toBe(0);
    await e.admin.sql`delete from public.whatsapp_lease`;
  });

  it("a job taken while another worker holds the gateway goes back to the queue without losing a try", async () => {
    await e.restart();
    const { Worker } = await import("../../../worker/worker");
    const { whatsappJobHandlers } = await import("../jobs");
    await e.say(waNumber(), "help"); // e.rt holds the lease now
    const standby = new WhatsappRuntime(e.deps, e.wa, { transport: e.graph, holder: "wa-standby", clock: e.clock });
    const w = new Worker(e.deps, whatsappJobHandlers(standby), {});
    await e.deps.db.service(null, async (tx) => {
      const { enqueue } = await import("../../../worker/queue");
      await enqueue(tx, "whatsapp.tick", { probe: "handback" }, { maxAttempts: 3 });
    });
    const r = await w.tick(5);
    expect(r.jobs.some((j) => j.kind === "whatsapp.tick" && j.outcome === "done")).toBe(true);
    const [again] = await e.admin.sql<{ attempts: number; state: string }[]>`
      select attempts, state from public.jobs where kind = 'whatsapp.tick' and payload ->> 'probe' = 'handback' order by id desc limit 1`;
    expect(again).toEqual({ attempts: 0, state: "queued" });
    await e.drain();
  });
});

describe("the database holds the gateway's state", () => {
  it("what a worker saved loads back exactly (no change on the first diff)", async () => {
    await e.restart();
    const venue = await venueWithNumber(e);
    const ops = await signIn(e);
    await e.admin.sql`insert into public.staff_roles (user_id, role) values (${ops.userId}, 'ops') on conflict do nothing`;
    await ops.raw("POST", `/staff/venues/${venue.placeId}/whatsapp`, { whatsappNumber: `+${venue.digits}`, how: "recorded_email", evidenceRef: "email-ref-9" });
    const a = waNumber();
    await e.say(a, "help");
    await e.say(a, "STOP");
    await e.say(a, "START");
    await e.drain();
    const live = e.rt.gateway!.exportState();
    const loaded = await e.deps.db.service(null, (tx) => loadSnapshot(tx));
    // Load into a new gateway and compare with what the live one holds.
    const { Gateway } = await import("../lib");
    const gw = new Gateway(e.wa.gateway, { transport: e.graph, clock: e.clock });
    gw.importState(loaded);
    expect(diffSnapshots(live, gw.exportState())).toEqual([]);
    const [opt] = await e.admin.sql<{ how: string; recordedBy: string }[]>`select how, recorded_by from public.venue_messaging_optins where place_id = ${venue.placeId}`;
    expect(opt!.how).toBe("recorded_email");
    expect(opt!.recordedBy).toBe(`staff:${ops.userId}`);
  });

  it("a unit of work that fails leaves the database as it was and the next unit starts from it", async () => {
    await e.restart();
    const who = waNumber();
    await e.say(who, "help");
    const hash = e.rt.gateway!.ctx.hasher.hash(who);
    await expect(
      e.rt.run(async (gw) => {
        gw.ctx.optOut.add(hash, new Date());
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await e.rt.run(async (gw) => gw.ctx.optOut.has(hash))).toBe(false);
    const [n] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.whatsapp_optouts where phone_hash = ${hash}`;
    expect(n!.n).toBe(0);
  });

  it("a send key claimed but never finished blocks that message for good (at most once)", async () => {
    await e.restart();
    const who = waNumber();
    await e.say(who, "help");
    await e.admin.sql`insert into public.whatsapp_send_keys (key, state, holder) values (${CRASHED}, 'claimed', 'wa-dead')`;
    const r = await e.rt.run((gw) => gw.ctx.sender.send(gw.ctx.hasher.hash(who), { type: "text", body: "again?" }, { purpose: "test", idempotencyKey: CRASHED }));
    expect(r).toMatchObject({ ok: false, reason: "duplicate" });
    const ok = await e.rt.run((gw) => gw.ctx.sender.send(gw.ctx.hasher.hash(who), { type: "text", body: "first time" }, { purpose: "test", idempotencyKey: FRESH }));
    expect(ok.ok).toBe(true);
    const [k] = await e.admin.sql<{ state: string; messageId: string }[]>`select state, message_id from public.whatsapp_send_keys where key = ${FRESH}`;
    expect(k!.state).toBe("sent");
    expect(k!.messageId).toMatch(/^wamid\./);
  });

  it("the hourly sweep clears handled inbox bodies and old keys, and reports stale claims", async () => {
    await e.admin.sql`update public.whatsapp_send_keys set claimed_at = now() - interval '1 hour' where key = ${CRASHED}`;
    await e.admin.sql`update public.whatsapp_send_keys set sent_at = now() - interval '8 days' where key = ${FRESH}`;
    const [r] = await e.admin.sql<{ report: { sendKeys: number; staleClaims: number } }[]>`select private.wa_retention_sweep() as report`;
    expect(r!.report.sendKeys).toBeGreaterThanOrEqual(1);
    expect(r!.report.staleClaims).toBeGreaterThanOrEqual(1);
    const [left] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.whatsapp_inbound where sealed is not null and handled_at is not null`;
    expect(left!.n).toBe(0);
  });
});
