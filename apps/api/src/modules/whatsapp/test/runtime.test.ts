/**
 * The WhatsApp worker's own rules: one holder of the gateway at a time, a stale holder cannot
 * write or send, the database round-trips the gateway's state exactly, and a failed unit of work
 * leaves nothing half-saved in memory.
 */
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LostLease } from "../lease";
import { VENUE_TERMS_VERSION } from "@tonightly/contracts";
import { testEnv } from "../../../../test/helpers";
import { WA_TEST_KEYS } from "../../../../test/wa-keys";
import { mountWhatsappFor } from "../index";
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

describe("load, renew and fence", () => {
  it("a load that fails half-way is never used or saved: the opt-outs survive and the next unit loads cleanly", async () => {
    await e.restart();
    const who = waNumber();
    await e.say(who, "STOP");
    const hash = e.rt.gateway!.ctx.hasher.hash(who);
    await e.admin.sql`insert into public.whatsapp_state (kind, key, value) values ('pendingPoster', 'ph_broken', '{"not":"a list"}')`;
    await e.restart();
    await expect(e.rt.run(async () => 1)).rejects.toThrow();
    expect(e.rt.gateway).toBeNull();
    await expect(e.rt.run(async () => 1)).rejects.toThrow();
    const [o] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.whatsapp_optouts where phone_hash = ${hash}`;
    expect(o!.n).toBe(1);
    await e.admin.sql`delete from public.whatsapp_state where kind = 'pendingPoster' and key = 'ph_broken'`;
    expect(await e.rt.run(async (gw) => gw.ctx.optOut.has(hash))).toBe(true);
  });

  it("renew extends the lease at the same epoch only", async () => {
    await e.restart();
    await e.rt.run(async () => 0);
    const [before] = await e.admin.sql<{ until: Date; epoch: number }[]>`select lease_until as until, epoch from public.whatsapp_lease`;
    await new Promise((r) => setTimeout(r, 20));
    expect(await e.rt.renew()).toBe(true);
    const [after] = await e.admin.sql<{ until: Date; epoch: number }[]>`select lease_until as until, epoch from public.whatsapp_lease`;
    expect(after!.epoch).toBe(before!.epoch);
    expect(new Date(after!.until).getTime()).toBeGreaterThan(new Date(before!.until).getTime());
    await e.admin.sql`update public.whatsapp_lease set holder = 'wa-other', epoch = epoch + 1`;
    expect(await e.rt.renew()).toBe(false);
    await e.admin.sql`delete from public.whatsapp_lease`;
  });

  it("a worker taking over waits for a save still in progress", async () => {
    await e.restart();
    await e.rt.run(async () => 0);
    await e.admin.sql`update public.whatsapp_lease set lease_until = now() + interval '200 milliseconds'`;
    const other = new WhatsappRuntime(e.deps, e.wa, { transport: e.graph, holder: "wa-taker", clock: e.clock });
    let taken = false;
    await e.admin.sql.begin(async (tx) => {
      // The share lock a save's fence takes.
      await tx`select 1 from public.whatsapp_lease where name = 'gateway' for share`;
      await new Promise((r) => setTimeout(r, 300)); // the lease has lapsed meanwhile
      const p = other.hold().then((v) => (taken = v));
      await new Promise((r) => setTimeout(r, 300));
      expect(taken).toBe(false); // still waiting for this "save" to commit
      void p;
    });
    await new Promise((r) => setTimeout(r, 200));
    expect(taken).toBe(true);
    await other.stop();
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
    await e.admin.sql`insert into public.whatsapp_send_keys (key, state, holder) values (${`${CRASHED}:sweep`}, 'claimed', 'wa-dead')`;
    await e.admin.sql`insert into public.whatsapp_send_keys (key, state, holder, sent_at) values (${`${FRESH}:sweep`}, 'sent', 'wa-x', now() - interval '8 days')`;
    await e.admin.sql`update public.whatsapp_send_keys set claimed_at = now() - interval '1 hour' where key = ${`${CRASHED}:sweep`}`;
    await e.admin.sql`insert into public.whatsapp_inbound (event_key, kind, event_at, sealed, handled_at) values (${`m:sweep:${run}`}, 'message', now(), '\\x01'::bytea, now())`;
    const [r] = await e.admin.sql<{ report: { sendKeys: number; staleClaims: number } }[]>`select private.wa_retention_sweep() as report`;
    expect(r!.report.sendKeys).toBeGreaterThanOrEqual(1);
    const [gone] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.whatsapp_send_keys where key = ${`${FRESH}:sweep`}`;
    expect(gone!.n).toBe(0);
    expect(r!.report.staleClaims).toBeGreaterThanOrEqual(1);
    const [left] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.whatsapp_inbound where sealed is not null and handled_at is not null`;
    expect(left!.n).toBe(0);
  });
});

// pwfix36 (Nf): without WA_WITH_API the venue pages still have their claim list, and no page hears "No such endpoint".
describe("the API without its WhatsApp setting", () => {
  async function off() {
    const t = await testEnv();
    mountWhatsappFor(t.app, t.deps, t.config, {});
    const who = await signIn(t as WaEnv);
    const call = async (method: string, path: string, body?: unknown) => {
      const r = await t.app.request(`http://api.test${path}`, {
        method,
        headers: { authorization: `Bearer ${who.token}`, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: r.status, json: (await r.json()) as { claims?: unknown[]; error: { message: string } } };
    };
    return { t, call };
  }

  it("anyone is told that claims are not open, and that they are once WhatsApp is mounted", async () => {
    const open = async (env: NodeJS.ProcessEnv) => {
      const t = await testEnv();
      mountWhatsappFor(t.app, t.deps, t.config, env);
      const r = await t.app.request("http://api.test/venue-claims/open");
      const json = await r.json();
      await t.close();
      return { status: r.status, json };
    };
    expect(await open({})).toEqual({ status: 200, json: { open: false } });
    expect(await open({ WA_WITH_API: "1", ...WA_TEST_KEYS })).toEqual({ status: 200, json: { open: true } });
  });

  it("starts in staging and production with no WhatsApp setting at all", async () => {
    const t = await testEnv();
    for (const env of ["staging", "production"] as const) expect(() => mountWhatsappFor(new Hono(), t.deps, { ...t.config, env }, {})).not.toThrow();
    await t.close();
  });

  it("the claim list answers with the switch off", async () => {
    const { t, call } = await off();
    const r = await call("GET", "/me/venue-claims");
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ claims: [] });
    await t.close();
  });

  it("a claim and booking requests are answered with 'open soon', and the webhook stays closed", async () => {
    const { t, call } = await off();
    const claim = await call("POST", "/venue-claims", { placeId: randomUUID(), method: "site_link", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: false, siteLink: "https://made-up.example/about" });
    expect(claim.status).toBe(409);
    expect(claim.json.error.message).toBe("Claims open soon.");
    const on = await call("PUT", `/venues/${randomUUID()}/whatsapp`, { whatsappNumber: "+254700000000", termsVersion: VENUE_TERMS_VERSION, termsAccepted: true, agree: true });
    expect(on.status).toBe(409);
    expect(on.json.error.message).toBe("Booking requests by WhatsApp open soon.");
    expect((await t.app.request("http://api.test/webhooks/whatsapp")).status).toBe(404);
    await t.close();
  });
});
