/** Open minors of the WhatsApp gateway closed on 23 Dec 2026. Each test failed before its fix. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enqueue } from "../../../worker/queue";
import { Worker } from "../../../worker/worker";
import { enqueueWhatsapp, whatsappJobHandlers } from "../jobs";
import { WhatsappRuntime } from "../runtime";
import { api, signIn, venueWithNumber, waEnv, waNumber, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => {
  await e.close();
});

/** The next unit of work does its work and its sends, then its save fails (the database went away). */
function failNextSave() {
  const rt = e.rt as unknown as { save: (...a: unknown[]) => Promise<void> };
  const save = rt.save;
  rt.save = async () => {
    rt.save = save;
    throw new Error("the database went away");
  };
}

/** The next unit of work fails before it does anything. */
function failNextUnit() {
  const rt = e.rt as unknown as { refreshTemplates: () => Promise<void> };
  const refresh = rt.refreshTemplates;
  rt.refreshTemplates = async () => {
    rt.refreshTemplates = refresh;
    throw new Error("the database went away");
  };
}

/** Jobs waiting for a retry are due now. */
const retryNow = () => e.admin.sql`update public.jobs set run_at = now() where state = 'queued' and kind like 'whatsapp.%'`;

async function claim(v: { placeId: string; digits: string }) {
  const owner = await signIn(e);
  const c = await api(owner, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: "v1", whatsappBookings: true });
  await e.say(v.digits, `CLAIM ${c.json.whatsappCode.code}`, { venueLine: true });
  return { ...v, owner };
}

describe("a venue claim and the number's own STOP", () => {
  it("the claim counts but the STOP stays, also after a restart; START turns booking requests on", async () => {
    const v = await venueWithNumber(e);
    await e.say(v.digits, "help");
    await e.say(v.digits, "STOP");
    const { owner } = await claim(v);
    const h = e.rt.gateway!.ctx.hasher.hash(v.digits);
    const stops = () => e.admin.sql`select 1 from public.whatsapp_optouts where phone_hash = ${h}`;
    expect(e.lastTo(v.digits)?.text).toContain("is confirmed");
    expect(await stops()).toHaveLength(1);
    const [row] = await e.admin.sql<{ optedOutAt: Date | null; offReason: string | null }[]>`
      select opted_out_at, off_reason from public.venue_messaging_optins where place_id = ${v.placeId}`;
    expect(row!.optedOutAt).not.toBeNull();
    expect(row!.offReason).toBe("stop");
    expect(await e.admin.sql`select 1 from public.whatsapp_consent_log where phone_hash = ${h} and granted and kind = 'venue_booking_requests'`).toHaveLength(0);
    expect((await api(owner, "GET", `/venues/${v.placeId}/whatsapp`)).json.whatsapp.state).toBe("stopped");
    await e.restart();
    await e.say(v.digits, "START", { venueLine: true });
    expect(await stops()).toHaveLength(0);
    expect((await api(owner, "GET", `/venues/${v.placeId}/whatsapp`)).json.whatsapp.state).toBe("on");
  });
});

describe("a unit of work whose save failed, then retried", () => {
  it("tells the agents once: its events are saved with the unit or not at all", async () => {
    const who = waNumber();
    await e.say(who, "help");
    const ref = `wa:${e.rt.gateway!.ctx.hasher.hash(who)}`;
    const events = () => e.admin.sql<{ type: string }[]>`select type from public.whatsapp_agent_events where payload ->> 'memberRef' = ${ref}`;
    failNextSave();
    await e.say(who, "STOP");
    expect(await events()).toHaveLength(0);
    await retryNow();
    await e.drain();
    expect((await events()).map((x) => x.type)).toEqual(["opted_out"]);
    expect(e.graph.to(who).filter((m) => (m.body as { text?: { body: string } }).text?.body.startsWith("Done. You won't"))).toHaveLength(1);
  });

  it("keeps the delivery and cost rows of what it sent: the spend is counted, once, also after the retry and a restart", async () => {
    const m = await signIn(e);
    await e.deps.db.service(null, (tx) => enqueueWhatsapp(tx, { name: "contact_on", userId: m.userId, marketing: true, noticeVersion: "app-wa-v1" }));
    await e.drain();
    const month = () => e.rt.run(async (gw) => gw.costReport().serviceThisMonth);
    const spent = () => e.rt.run(async (gw) => gw.costReport().spentUsd);
    const before = await spent();
    const link = `${e.wa.gateway.appLinkBase}/take/${m.userId}`;
    const prompt = () => e.rt.run((gw) => gw.sendTakePrompt({ memberRef: m.userId, placeName: "Saffron Yard", takeLink: link }));
    failNextSave();
    await expect(prompt()).rejects.toThrow("went away");
    const hash = await e.rt.run(async (gw) => gw.ctx.contacts.resolve(m.userId)!);
    const rows = () => e.admin.sql<{ purpose: string; category: string; costMicroUsd: number; delivery: { status: string } | null }[]>`
      select purpose, category, cost_micro_usd, delivery from public.whatsapp_messages where to_hash = ${hash} and direction = 'outbound'`;
    expect(await rows()).toMatchObject([{ purpose: "take_prompt", category: "marketing", delivery: { status: "accepted" } }]);
    const cost = (await rows())[0]!.costMicroUsd / 1e6;
    expect(cost).toBeGreaterThan(0);
    expect(await spent()).toBeCloseTo(before + cost, 4);
    await prompt(); // the retry sends nothing and costs nothing more
    await e.restart();
    expect(await spent()).toBeCloseTo(before + cost, 4);
    expect(await rows()).toHaveLength(1);
    const [day] = await e.admin.sql<{ n: number }[]>`select spend_micro_usd as n from public.budget_days where service = 'whatsapp' order by day desc limit 1`;
    expect(day!.n / 1e6).toBeCloseTo(before + cost, 4);
    // Free-form replies count toward the month's free allowance in the same way.
    const who = waNumber();
    const n = await month();
    failNextSave();
    await e.say(who, "help");
    expect(await month()).toBe(n + 1);
    await retryNow();
    await e.drain();
    expect(await month()).toBe(n + 1);
    expect(e.graph.to(who)).toHaveLength(1);
  });
});

describe("a job handed back because the lease moved", () => {
  it("runs once, also when the worker dies right after handing it back", async () => {
    await e.say(waNumber(), "help"); // e.rt holds the lease
    await e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.tick", { probe: "handback-crash" }, { maxAttempts: 3 }));
    const jobs = () => e.admin.sql<{ id: number; state: string; attempts: number; result: Record<string, unknown> | null }[]>`
      select id, state, attempts, result from public.jobs where payload ->> 'probe' = 'handback-crash' order by id`;
    const standby = new WhatsappRuntime(e.deps, e.wa, { transport: e.graph, holder: "wa-dies", clock: e.clock });
    const handlers = whatsappJobHandlers(standby);
    const w = new Worker(e.deps, handlers, {});
    const job = (await w.claim())!;
    expect(job.payload).toEqual({ probe: "handback-crash" });
    await handlers["whatsapp.tick"]!(e.deps, job);
    // The worker dies here: it never marks the job it took as finished.
    expect((await jobs()).filter((j) => j.state === "queued" || j.state === "running")).toHaveLength(1);
    await e.admin.sql`update public.jobs set locked_at = now() - interval '11 minutes' where id = ${job.id}`;
    await e.drain();
    const all = await jobs();
    expect(all.every((j) => j.state === "done")).toBe(true);
    expect(all.filter((j) => j.result?.ok === true)).toHaveLength(1);
  });

  it("a worker that wakes up late does not hand back a job someone else already took over", async () => {
    await e.say(waNumber(), "help");
    await e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.tick", { probe: "handback-late" }, { maxAttempts: 3 }));
    const standby = new WhatsappRuntime(e.deps, e.wa, { transport: e.graph, holder: "wa-late", clock: e.clock });
    const handlers = whatsappJobHandlers(standby);
    const job = (await new Worker(e.deps, handlers, {}).claim())!;
    await e.admin.sql`update public.jobs set locked_at = now() - interval '11 minutes' where id = ${job.id}`;
    await e.drain(); // the stale lock is released and the job runs
    await handlers["whatsapp.tick"]!(e.deps, job);
    expect(await e.admin.sql`select 1 from public.jobs where payload ->> 'probe' = 'handback-late'`).toHaveLength(1);
  });
});

describe("a booking number changed on the page while the gateway saves", () => {
  it("the old number's last words do not write its hash back over the new number", async () => {
    const v = await claim(await venueWithNumber(e));
    const oldHash = e.rt.gateway!.ctx.hasher.hash(v.digits);
    const newNumber = waNumber();
    const newHash = e.rt.gateway!.ctx.hasher.hash(newNumber);
    const ops = await signIn(e);
    await e.admin.sql`insert into public.staff_roles (user_id, role) values (${ops.userId}, 'ops') on conflict do nothing`;
    const row = async () => (await e.admin.sql<{ phoneHash: string; whatsappNumber: string; how: string; evidenceRef: string; optedOutAt: Date | null }[]>`
      select phone_hash, whatsapp_number, how, evidence_ref, opted_out_at from public.venue_messaging_optins where place_id = ${v.placeId}`)[0]!;
    // The row changes and its command waits. The old number's STOP is handled first (inbound goes before commands).
    const r = await api(ops, "POST", `/staff/venues/${v.placeId}/whatsapp`, { whatsappNumber: `+${newNumber}`, how: "recorded_call", evidenceRef: "call-note-21" });
    expect(r.status).toBe(200);
    const page = await row();
    expect(page.phoneHash).toBe(newHash);
    await e.say(v.digits, "STOP", { venueLine: true });
    expect(await row()).toEqual(page);
    expect(e.rt.gateway!.ctx.venues.get(v.placeId)).toMatchObject({ phoneHash: newHash, optedIn: true });
    // The old number's STOP is kept for the old number.
    expect(await e.admin.sql`select 1 from public.whatsapp_optouts where phone_hash = ${oldHash}`).toHaveLength(1);
    await e.restart();
    expect(await e.rt.run(async (gw) => gw.ctx.venues.isOptedIn(v.placeId))).toBe(true);
  });
});

describe("one person's messages while an earlier one waits for its retry", () => {
  const texts = (who: string) => e.graph.to(who).map((m) => (m.body as { text?: { body: string } }).text?.body ?? "");
  const live = (who: string) => e.admin.sql<{ attempts: number }[]>`
    select attempts from public.jobs where kind = 'whatsapp.inbound' and state = 'queued' order by id`.then((r) => ({ who, jobs: r }));

  it("are handled in the order they were sent; other people do not wait", async () => {
    const who = waNumber();
    failNextUnit();
    await e.say(who, "help");
    await e.say(who, "START");
    await e.say(who, "what's the weather in Mombasa");
    expect(texts(who)).toEqual([]);
    const other = waNumber();
    await e.say(other, "help");
    expect(texts(other)).toHaveLength(1);
    // Waiting costs no tries: only the one that failed spent one.
    expect((await live(who)).jobs.map((j) => j.attempts).sort()).toEqual([0, 0, 1]);
    await retryNow();
    await e.drain();
    const got = texts(who);
    expect(got).toHaveLength(3);
    expect(got[1]).toContain("Welcome back");
    expect(got[2]).toContain("I can only help with your Plansy plans");
  });

  it("a STOP never waits, and an earlier START that is retried later does not lift it", async () => {
    const who = waNumber();
    await e.say(who, "help");
    failNextUnit();
    await e.say(who, "START");
    await e.say(who, "STOP");
    const h = e.rt.gateway!.ctx.hasher.hash(who);
    const stops = () => e.admin.sql`select 1 from public.whatsapp_optouts where phone_hash = ${h}`;
    expect(await stops()).toHaveLength(1);
    const sent = texts(who).length;
    await retryNow();
    await e.drain();
    expect(await stops()).toHaveLength(1);
    expect(texts(who)).toHaveLength(sent);
    // A START sent after the STOP still works.
    await e.say(who, "START");
    expect(await stops()).toHaveLength(0);
  });

  it("an earlier message that failed for good no longer holds up the rest", async () => {
    const who = waNumber();
    failNextUnit();
    await e.say(who, "help");
    await e.admin.sql`update public.jobs set state = 'failed', finished_at = now() where kind = 'whatsapp.inbound' and state = 'queued'`;
    await e.say(who, "START");
    expect(texts(who)).toHaveLength(1);
  });
});

describe("an unreadable message in the inbox", () => {
  it("holds up nobody else", async () => {
    const [bad] = await e.admin.sql<{ id: number }[]>`
      insert into public.whatsapp_inbound (event_key, kind, event_at, sealed) values (${`m:unreadable:${waNumber()}`}, 'message', now(), '\\x0102'::bytea) returning id`;
    await e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.inbound", { inboundId: bad!.id }, { priority: 3, maxAttempts: 8, runAt: new Date(Date.now() + 60_000) }));
    const who = waNumber();
    await e.say(who, "help");
    expect(e.graph.to(who)).toHaveLength(1);
  });
});
