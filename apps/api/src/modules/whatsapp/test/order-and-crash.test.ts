/**
 * Message order, retries, hand-backs and crashes in the WhatsApp worker (23 Dec 2026). Each fix has a test
 * that failed before it. "Failed for good" and "unreadable message" passed before too: they guard the new wait.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enqueue } from "../../../worker/queue";
import { Worker } from "../../../worker/worker";
import { enqueueWhatsapp, whatsappJobHandlers } from "../jobs";
import { WhatsappRuntime } from "../runtime";
import { api, signIn, venueWithNumber, waEnv, waNumber, type WaEnv } from "./wa-helpers";
import { VENUE_TERMS, VENUE_TERMS_VERSION } from "@tonightly/contracts";

// The claim flows as they run once the venue terms are final (venue-terms.test.ts holds them closed).
VENUE_TERMS.final = true;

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
  const c = await api(owner, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: true });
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
    // The job links a number only for someone whose latest answers say yes, as PUT /me/whatsapp records them.
    await e.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface) values
      (${m.userId}, 'whatsapp_reminders', true, 'app-wa-v1', 'app'), (${m.userId}, 'marketing', true, 'app-wa-v1', 'app')`;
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
    // The gateway's own day: another file's test moves its clock past midnight and leaves a later day here.
    const today = await e.rt.run(async (gw) => gw.costReport().day);
    const [day] = await e.admin.sql<{ n: number }[]>`select spend_micro_usd as n from public.budget_days where service = 'whatsapp' and day = ${today}`;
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
    // A name of this run's own: a used database still holds the jobs of earlier runs.
    const probe = `handback-crash-${randomUUID()}`;
    await e.say(waNumber(), "help"); // e.rt holds the lease
    await e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.tick", { probe }, { maxAttempts: 3 }));
    const jobs = () => e.admin.sql<{ id: number; state: string; attempts: number; result: Record<string, unknown> | null }[]>`
      select id, state, attempts, result from public.jobs where payload ->> 'probe' = ${probe} order by id`;
    const standby = new WhatsappRuntime(e.deps, e.wa, { transport: e.graph, holder: "wa-dies", clock: e.clock });
    const handlers = whatsappJobHandlers(standby);
    const w = new Worker(e.deps, handlers, {});
    const job = (await w.claim())!;
    expect(job.payload).toEqual({ probe });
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
    // A name of this run's own: a used database still holds the jobs of earlier runs.
    const probe = `handback-late-${randomUUID()}`;
    await e.say(waNumber(), "help");
    await e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.tick", { probe }, { maxAttempts: 3 }));
    const standby = new WhatsappRuntime(e.deps, e.wa, { transport: e.graph, holder: "wa-late", clock: e.clock });
    const handlers = whatsappJobHandlers(standby);
    const job = (await new Worker(e.deps, handlers, {}).claim())!;
    await e.admin.sql`update public.jobs set locked_at = now() - interval '11 minutes' where id = ${job.id}`;
    await e.drain(); // the stale lock is released and the job runs
    await handlers["whatsapp.tick"]!(e.deps, job);
    expect(await e.admin.sql`select 1 from public.jobs where payload ->> 'probe' = ${probe}`).toHaveLength(1);
  });
});

describe("a job whose worker stalled past the stale lock", () => {
  const stops = (who: string) => e.admin.sql`select 1 from public.whatsapp_optouts where phone_hash = ${e.rt.gateway!.ctx.hasher.hash(who)}`;
  /** A STOP is waiting, and a worker without the lease has claimed it. */
  async function claimedStop() {
    const who = waNumber();
    await e.say(who, "help");
    const standby = new WhatsappRuntime(e.deps, e.wa, { transport: e.graph, holder: "wa-stalled", clock: e.clock });
    const w = new Worker(e.deps, whatsappJobHandlers(standby), {});
    await e.deliver(e.inbound.useNumber(e.wa.gateway.phoneNumberId).text(who, "STOP", new Date()));
    const job = (await w.claim())!;
    expect(job.kind).toBe("whatsapp.inbound");
    await e.admin.sql`update public.jobs set locked_at = now() - interval '11 minutes' where id = ${job.id}`;
    return { who, w, job };
  }

  it("released, not yet taken again: the late worker leaves it alone, and the STOP is saved", async () => {
    const { who, w, job } = await claimedStop();
    await e.waWorker.releaseStale();
    expect(await w.runJob(job)).toBe("lost");
    const [j] = await e.admin.sql<{ state: string }[]>`select state from public.jobs where id = ${job.id}`;
    expect(j!.state).toBe("queued");
    await e.drain();
    expect(await stops(who)).toHaveLength(1);
  });

  it("taken by a second worker that then dies: the STOP is still saved", async () => {
    const { who, w, job } = await claimedStop();
    await e.waWorker.releaseStale();
    expect((await e.waWorker.claim())!.id).toBe(job.id); // and this one never finishes it
    expect(await w.runJob(job)).toBe("lost");
    const [j] = await e.admin.sql<{ state: string; attempts: number }[]>`select state, attempts from public.jobs where id = ${job.id}`;
    expect(j).toEqual({ state: "running", attempts: 2 });
    await e.admin.sql`update public.jobs set locked_at = now() - interval '11 minutes' where id = ${job.id}`;
    await e.drain();
    expect(await stops(who)).toHaveLength(1);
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

  it("the new number sent STOP before the command ran: the gateway leaves the old number, with requests off", async () => {
    const v = await claim(await venueWithNumber(e));
    const newNumber = waNumber();
    const newHash = e.rt.gateway!.ctx.hasher.hash(newNumber);
    const ops = await signIn(e);
    await e.admin.sql`insert into public.staff_roles (user_id, role) values (${ops.userId}, 'ops') on conflict do nothing`;
    const r = await api(ops, "POST", `/staff/venues/${v.placeId}/whatsapp`, { whatsappNumber: `+${newNumber}`, how: "recorded_call", evidenceRef: "call-note-22" });
    expect(r.status).toBe(200);
    await e.say(newNumber, "STOP", { venueLine: true });
    const venue = () => e.rt.run(async (gw) => gw.ctx.venues.get(v.placeId)!);
    expect(await venue()).toMatchObject({ phoneHash: newHash, optedIn: false, revokedBy: "stop" });
    await e.restart();
    expect(await venue()).toMatchObject({ phoneHash: newHash, optedIn: false, revokedBy: "stop" });
    expect(await e.admin.sql`select 1 from public.whatsapp_optouts where phone_hash = ${newHash}`).toHaveLength(1);
    // The new number's own START switches requests on.
    await e.say(newNumber, "START", { venueLine: true });
    expect(await venue()).toMatchObject({ phoneHash: newHash, optedIn: true });
  });
});

describe("one person's messages while an earlier one waits for its retry", () => {
  const texts = (who: string) => e.graph.to(who).map((m) => (m.body as { text?: { body: string } }).text?.body ?? "");
  /** The last job there is now. What comes after it is this test's own: a used database holds older ones. */
  const lastJob = async () => (await e.admin.sql<{ id: number }[]>`select coalesce(max(id), 0) as id from public.jobs`)[0]!.id;
  const live = (who: string, since: number) => e.admin.sql<{ attempts: number }[]>`
    select attempts from public.jobs where kind = 'whatsapp.inbound' and state = 'queued' and id > ${since} order by id`.then((r) => ({ who, jobs: r }));

  it("are handled in the order they were sent; other people do not wait", async () => {
    const who = waNumber();
    const since = await lastJob();
    failNextUnit();
    await e.say(who, "help");
    await e.say(who, "START");
    await e.say(who, "what's the weather in Mombasa");
    expect(texts(who)).toEqual([]);
    const other = waNumber();
    await e.say(other, "help");
    expect(texts(other)).toHaveLength(1);
    // Waiting costs no tries: only the one that failed spent one.
    expect((await live(who, since)).jobs.map((j) => j.attempts).sort()).toEqual([0, 0, 1]);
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

  const optedOut = async (who: string) => (await e.admin.sql`select 1 from public.whatsapp_optouts where phone_hash = ${e.rt.gateway!.ctx.hasher.hash(who)}`).length === 1;
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);

  it("a START sent before the STOP but delivered after it does not lift it, also after a restart; one sent later does", async () => {
    const who = waNumber();
    await e.say(who, "STOP", { at: ago(20) });
    await e.say(who, "START", { at: ago(30) });
    expect(await optedOut(who)).toBe(true);
    await e.restart();
    await e.say(who, "START", { at: ago(25) });
    expect(await optedOut(who)).toBe(true);
    await e.say(who, "START", { at: ago(10) });
    expect(await optedOut(who)).toBe(false);
  });

  it("a START sent after the STOP but delivered before it, and waiting for its retry, still lifts it", async () => {
    const who = waNumber();
    await e.say(who, "help", { at: ago(40) });
    failNextUnit();
    await e.say(who, "START", { at: ago(20) });
    await e.say(who, "STOP", { at: ago(30) });
    expect(await optedOut(who)).toBe(true);
    await retryNow();
    await e.drain();
    expect(await optedOut(who)).toBe(false);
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
