/**
 * A no that is not given by the switch in the app: asking to delete the account, the account going, and STOP on
 * WhatsApp. It holds from the moment it is given, the job for it is never dropped, and the app says what is so.
 * The pretend host: nothing leaves the machine. All people, venues and numbers are made up.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fakePhone } from "../../../../test/helpers";
import { buildApp } from "../../../app";
import type { Deps } from "../../../deps";
import { jobHandlers } from "../../../worker/handlers";
import { Worker } from "../../../worker/worker";
import { whatsappJobHandlers } from "../jobs";
import { api, signIn, venueWithNumber, VENUE_NUMBER_ID, waEnv, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => e.close());
beforeEach(async () => {
  await e.admin.sql`delete from public.jobs where kind like 'whatsapp.%'`;
  e.clock.set(new Date());
});

type Person = Awaited<ReturnType<typeof signIn>>;
const RUN = Date.now();
let n = 0;
const YES = { type: "whatsapp_reminders", granted: true, wordingVersion: "v1", surface: "test" };

type Known = { m: Person; digits: string; hash: string };
/** Said yes to a 1:1 plan in the chat (what people/service.ts records). Nothing links the number to the account. */
async function yesInChat(digits: string, hash: string): Promise<void> {
  await e.say(digits, "help");
  await e.rt.run(async (gw) => gw.ctx.consent.record({ subject: hash as never, kind: "wa_plan_updates", granted: true, source: "whatsapp_reply", noticeVersion: "c-wac-v1", at: gw.ctx.clock.now() }));
}
/** With an account already: the chat's yes is saved as its answer too. */
async function fromChat(): Promise<Known> {
  const m = await signIn(e);
  const p = { m, digits: m.phone!.slice(1), hash: e.rt.hashOf(m.phone!.slice(1)) };
  await yesInChat(p.digits, p.hash);
  return p;
}
/** The account comes after the chat: no answer is saved for it. */
async function chatFirst(): Promise<Known> {
  const phone = fakePhone();
  const p = { digits: phone.slice(1), hash: e.rt.hashOf(phone) };
  await yesInChat(p.digits, p.hash);
  return { ...p, m: await signIn(e, { phone }) };
}
/** One plan message, with the template. Did it go? */
async function message(hash: string): Promise<boolean> {
  const r = await e.rt.run((gw) => gw.ctx.sender.send(hash as never, { type: "template", name: "its_on", vars: ["Made-up Cafe", "Fri 4 Dec", "8pm"], buttonPayloads: ["v1:out:demo"] }, { purpose: "t", idempotencyKey: `ways:${RUN}:${++n}` }));
  return r.ok;
}
const has = (hash: string) => e.rt.gateway!.ctx.consent.has(hash as never, "wa_plan_updates");
const knows = (hash: string) => e.rt.gateway!.ctx.vault.get(hash as never) !== undefined;
const row = async (m: Person) => ((await api(m, "GET", "/me/consents")).json.consents as { type: string; granted: boolean; surface: string; wordingVersion: string }[]).find((c) => c.type === "whatsapp_reminders");
const page = async (m: Person) => (await api(m, "GET", "/me/whatsapp")).json.whatsapp.planUpdates as boolean;
const ask = async (m: Person) => expect((await api(m, "POST", "/me/account-deletion", { confirm: "DELETE" })).status).toBe(202);
const keep = async (m: Person) => expect((await api(m, "DELETE", "/me/account-deletion")).status).toBe(200);
const gone = async (m: Person) => {
  await e.admin.sql`update public.users set deleted_at = now() where id = ${m.userId}`;
  await jobHandlers["system.retention_sweep"]!(e.deps, { id: 0, kind: "system.retention_sweep", payload: {}, attempts: 1, maxAttempts: 3 });
};
const waiting = (name: string) => e.admin.sql<{ payload: Record<string, unknown>; state: string }[]>`
  select payload, state from public.jobs where kind = 'whatsapp.command' and payload ->> 'name' = ${name} order by id`;
const comesIn = async (digits: string, text: string, at = new Date(), venueLine = false) => {
  e.inbound.useNumber(venueLine ? VENUE_NUMBER_ID : e.wa.gateway.phoneNumberId);
  expect((await e.deliver(e.inbound.text(digits, text, at))).status).toBe(200);
};

/** Every WhatsApp job fails while `on`; the error names a number, as a database error can. */
function broken(digits: string) {
  const cause = { on: true };
  const seen: string[] = [];
  const keepLog = (message: string, d?: Record<string, unknown>) => void seen.push(JSON.stringify([message, d]));
  const deps: Deps = { ...e.deps, log: { ...e.deps.log, error: keepLog, warn: keepLog } };
  const real = whatsappJobHandlers(e.rt);
  const fail = (k: string): typeof real[string] => async (d, job) => {
    if (cause.on) throw new Error(`the gateway can not be reached for +${digits}`);
    return real[k]!(d, job);
  };
  const w = new Worker(deps, { "whatsapp.command": fail("whatsapp.command"), "whatsapp.inbound": fail("whatsapp.inbound") }, {});
  const run = async (times: number) => {
    for (let i = 0; i < times; i++) {
      await e.admin.sql`update public.jobs set run_at = now() where kind like 'whatsapp.%' and state = 'queued'`;
      await w.tick(50);
    }
  };
  return { cause, seen, run };
}
const alarmsSince = (id: number) => e.admin.sql<{ targetTable: string | null; targetId: string | null; detail: Record<string, unknown> }[]>`
  select target_table, target_id, detail from public.audit_log where action = 'whatsapp_off_failing' and seq > ${id} order by seq`;
const lastAlarm = async () => Number((await e.admin.sql<{ id: number }[]>`select coalesce(max(seq), 0) as id from public.audit_log`)[0]!.id);

describe("asking to delete the account is a no", () => {
  it("an account marked for deletion says no to the sender, whatever it answered before", async () => {
    const p = await fromChat();
    await api(p.m, "POST", "/me/consents", YES);
    expect(await message(p.hash)).toBe(true);
    // Only the mark: no answer is saved with it (as for accounts marked before the answer was saved too).
    await e.admin.sql`update public.users set deleted_at = now() + interval '7 days' where id = ${p.m.userId}`;
    expect(await message(p.hash)).toBe(false);
  });

  it("the off that still waits then reaches the number, though the account is marked", async () => {
    const p = await fromChat();
    await api(p.m, "POST", "/me/consents", { ...YES, granted: false });
    await e.admin.sql`update public.users set deleted_at = now() + interval '7 days' where id = ${p.m.userId}`;
    await e.drain();
    expect(has(p.hash)).toBe(false);
  });

  it("taken back within the seven days: WhatsApp stays off, and the app says off, until they turn it on", async () => {
    const p = await chatFirst();
    await ask(p.m);
    await keep(p.m);
    // Also while the off is still to be carried out.
    expect(await message(p.hash)).toBe(false);
    expect([await row(p.m), await page(p.m)]).toMatchObject([{ granted: false, wordingVersion: "account-delete-v1" }, false]);
    await e.drain();
    expect(has(p.hash)).toBe(false);
    await api(p.m, "POST", "/me/consents", YES);
    await e.drain();
    expect(await message(p.hash)).toBe(true);
    expect([(await row(p.m))!.granted, await page(p.m)]).toEqual([true, true]);
  });

  it("marked before a no was saved with it: the no is saved when it is taken back", async () => {
    const p = await fromChat();
    await api(p.m, "POST", "/me/consents", YES);
    await e.admin.sql`update public.users set deleted_at = now() + interval '7 days' where id = ${p.m.userId}`;
    await e.admin.sql`insert into public.data_requests (user_id, type, detail) values (${p.m.userId}, 'delete', '{}')`;
    await keep(p.m);
    expect((await row(p.m))!.granted).toBe(false);
    expect(await message(p.hash)).toBe(false);
  });

  it("a START in the waiting days is their own yes: it counts if they keep the account, not before", async () => {
    const p = await fromChat();
    await ask(p.m);
    await e.drain();
    await e.say(p.digits, "START");
    expect(await message(p.hash)).toBe(false);
    await keep(p.m);
    expect((await row(p.m))!.granted).toBe(true);
    expect(await message(p.hash)).toBe(true);
  });
});

describe("the account is gone", () => {
  it("the gateway forgets the account's own number, also of someone who came in only by a 1:1 plan", async () => {
    const p = await fromChat();
    await ask(p.m);
    await e.admin.sql`delete from public.jobs where kind like 'whatsapp.%'`;
    await gone(p.m);
    const jobs = await waiting("forget_number");
    expect(jobs.length).toBeGreaterThan(0);
    expect(JSON.stringify(jobs)).not.toContain(p.digits);
    expect(await message(p.hash)).toBe(false); // while the job waits
    await e.drain();
    expect([knows(p.hash), has(p.hash)]).toEqual([false, false]);
    expect(await e.admin.sql`select 1 from public.whatsapp_contacts where phone_hash = ${p.hash}`).toHaveLength(0);
    // The proof of what they said stays.
    expect((await e.admin.sql`select 1 from public.whatsapp_consent_log where phone_hash = ${p.hash}`).length).toBeGreaterThan(1);
  });

  it("someone new on the number starts with no yes, and is not forgotten by the old account's job", async () => {
    const p = await fromChat();
    await gone(p.m);
    await e.admin.sql`update public.jobs set run_at = now() + interval '1 hour' where payload ->> 'name' = 'forget_number'`;
    await e.say(p.digits, "help", { at: new Date(Date.now() + 2000) });
    expect(e.lastTo(p.digits)!.text).toContain("plans number"); // they get their answer
    expect([knows(p.hash), has(p.hash)]).toEqual([true, false]);
    expect((await waiting("forget_number")).at(-1)!.state).toBe("cancelled");
    expect(await message(p.hash)).toBe(false);
  });

  it("a venue that takes booking requests on the same number keeps it for those", async () => {
    const p = await fromChat();
    const v = await venueWithNumber(e);
    await e.admin.sql`insert into public.venue_messaging_optins (place_id, channel, whatsapp_number, opted_in_at, how, evidence_ref, phone_hash, recorded_by)
      values (${v.placeId}, 'whatsapp', ${`+${p.digits}`}, now(), 'recorded_call', 'demo', ${p.hash}, 'staff:demo')`;
    await e.admin.sql`insert into public.jobs (kind, payload) values ('whatsapp.command', ${e.admin.sql.json({ name: "venue_optin", placeId: v.placeId })})`;
    await e.drain();
    await gone(p.m);
    await e.drain();
    expect([knows(p.hash), has(p.hash)]).toEqual([true, false]);
    expect(e.rt.gateway!.ctx.consent.has(p.hash as never, "venue_booking_requests")).toBe(true);
  });

  it("the job is never dropped: one alarm for all of them, with no person, number or hash in it", async () => {
    const [a, b] = [await fromChat(), await fromChat()];
    await e.admin.sql`update public.users set deleted_at = now() where id = ${a.m.userId}`;
    await gone(b.m);
    await e.admin.sql`insert into public.jobs (kind, payload, priority, max_attempts) values
      ('whatsapp.command', ${e.admin.sql.json({ name: "forget", userId: a.m.userId })}, 4, 6),
      ('whatsapp.command', ${e.admin.sql.json({ name: "forget_hash", phoneHash: a.hash, at: new Date().toISOString() })}, 4, 6)`;
    const since = await lastAlarm();
    const x = broken(a.digits);
    await x.run(9);
    for (const name of ["forget", "forget_hash", "forget_number"]) expect((await waiting(name)).map((j) => j.state), name).not.toContain("failed");
    const alarms = await alarmsSince(since);
    expect(alarms).toHaveLength(1);
    expect(alarms[0]).toMatchObject({ targetId: null });
    const errors = JSON.stringify(await e.admin.sql`select last_error from public.jobs where kind like 'whatsapp.%'`);
    for (const secret of [a.digits, b.digits]) for (const text of [JSON.stringify(alarms), x.seen.join(), errors]) expect(text).not.toContain(secret);
    expect(JSON.stringify(alarms)).not.toContain(a.hash);
    expect([await message(a.hash), await message(b.hash)]).toEqual([false, false]);
    x.cause.on = false;
    await x.run(1);
    expect([knows(a.hash), knows(b.hash)]).toEqual([false, false]);
  });
});

describe("STOP on WhatsApp", () => {
  it("is never dropped, holds while it waits, and raises one alarm that names nobody", async () => {
    const p = await fromChat();
    expect(await message(p.hash)).toBe(true);
    await comesIn(p.digits, "Please stop!");
    expect(await message(p.hash)).toBe(false);
    const since = await lastAlarm();
    const x = broken(p.digits);
    await x.run(12);
    const [job] = await e.admin.sql<{ state: string; attempts: number; wait: number; lastError: string }[]>`
      select state, attempts, extract(epoch from run_at - now())::int as wait, last_error from public.jobs where kind = 'whatsapp.inbound' order by id desc limit 1`;
    expect(job).toMatchObject({ state: "queued", attempts: 12 });
    expect(job!.wait).toBeGreaterThan(3500);
    expect(await message(p.hash)).toBe(false);
    const alarms = await alarmsSince(since);
    expect(alarms).toMatchObject([{ targetId: null, detail: { name: "stop" } }]);
    for (const text of [JSON.stringify(alarms), x.seen.join(), job!.lastError]) for (const secret of [p.digits, p.hash]) expect(text).not.toContain(secret);
    x.cause.on = false;
    await x.run(1);
    expect(e.rt.gateway!.ctx.optOut.has(p.hash as never)).toBe(true);
    expect(e.lastTo(p.digits)!.text).toContain("START"); // the one answer to STOP
  });

  it("the worker dies on its last try: the STOP goes back in the queue", async () => {
    const p = await fromChat();
    await comesIn(p.digits, "stop");
    await e.admin.sql`update public.jobs set attempts = 7 where kind = 'whatsapp.inbound' and state = 'queued'`;
    await e.waWorker.claim();
    await e.admin.sql`update public.jobs set locked_at = now() - interval '11 minutes' where kind = 'whatsapp.inbound' and state = 'running'`;
    await e.waWorker.releaseStale();
    expect((await e.admin.sql<{ state: string }[]>`select state from public.jobs where kind = 'whatsapp.inbound' order by id desc limit 1`)[0]!.state).toBe("queued");
  });

  it("its words are gone before it could be handled (2 days): it still holds, and a later START waits for it", async () => {
    const p = await fromChat();
    await comesIn(p.digits, "stop");
    await e.admin.sql`update public.whatsapp_inbound set sealed = null, received_at = now() - interval '3 days' where handled_at is null`;
    await e.admin.sql`update public.jobs set run_at = now() + interval '1 hour' where kind = 'whatsapp.inbound' and state = 'queued'`;
    await comesIn(p.digits, "start", new Date(Date.now() + 2000));
    await e.waWorker.tick(1);
    expect(await message(p.hash)).toBe(false);
    await e.admin.sql`update public.jobs set run_at = now() where payload ? 'stop' and state = 'queued'`;
    await e.waWorker.tick(1);
    expect(e.rt.gateway!.ctx.optOut.has(p.hash as never)).toBe(true);
    expect(has(p.hash)).toBe(false);
    await e.admin.sql`update public.jobs set run_at = now() where kind = 'whatsapp.inbound' and state = 'queued'`;
    await e.drain();
    expect(await message(p.hash)).toBe(true); // START was their last word
  });

  it("other messages from them still end after their tries, and carry no hash", async () => {
    const p = await fromChat();
    await comesIn(p.digits, "the matatu stop is far");
    const [job] = await e.admin.sql<{ payload: object }[]>`select payload from public.jobs where kind = 'whatsapp.inbound' and state = 'queued'`;
    expect(Object.keys(job!.payload)).toEqual(["inboundId"]);
    await broken(p.digits).run(8);
    expect((await e.admin.sql<{ state: string }[]>`select state from public.jobs where kind = 'whatsapp.inbound' order by id desc limit 1`)[0]!.state).toBe("failed");
  });

  it("a venue's booking talk is not taken for a STOP; its STOP is, and its page says so at once", async () => {
    const v = await venueWithNumber(e);
    const hash = e.rt.hashOf(v.digits);
    await e.admin.sql`insert into public.venue_messaging_optins (place_id, channel, whatsapp_number, opted_in_at, how, evidence_ref, phone_hash, recorded_by)
      values (${v.placeId}, 'whatsapp', ${`+${v.digits}`}, now(), 'recorded_call', 'demo', ${hash}, 'staff:demo')`;
    const owner = await signIn(e);
    await e.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${v.placeId}, ${owner.userId}, 'owner')`;
    const state = async () => (await api(owner, "GET", `/venues/${v.placeId}/whatsapp`)).json.whatsapp.state;
    await comesIn(v.digits, "stop, we only have space at 9", new Date(), true);
    expect(await e.admin.sql`select 1 from public.jobs where payload ? 'stop'`).toHaveLength(0);
    expect(await state()).toBe("on");
    await comesIn(v.digits, "STOP", new Date(), true);
    expect(await state()).toBe("stopped");
  });
});

describe("what the app says", () => {
  it("a yes from a chat, before any answer in the app, is in the list of consents", async () => {
    const p = await chatFirst();
    expect(await row(p.m)).toMatchObject({ granted: true, surface: "whatsapp", wordingVersion: "c-wac-v1" });
    expect(await page(p.m)).toBe(true);
    // Turned off from that line, with its own wording sent back, as the web page does.
    expect((await api(p.m, "POST", "/me/consents", { ...YES, granted: false, wordingVersion: "c-wac-v1" })).status).toBe(201);
    expect([(await row(p.m))!.granted, await page(p.m)]).toEqual([false, false]);
    await e.drain();
    expect(has(p.hash)).toBe(false);
  });

  it("never a yes they did not give: nobody else's, none that is taken back, none of a gone account", async () => {
    const never = await signIn(e);
    expect(await row(never)).toBeUndefined();
    const other = await signIn(e);
    const p = await chatFirst();
    await e.admin.sql`update public.whatsapp_contacts set user_id = ${other.userId} where phone_hash = ${p.hash}`;
    expect([await row(p.m), await page(p.m)]).toEqual([undefined, false]);
    await e.admin.sql`update public.whatsapp_contacts set user_id = null where phone_hash = ${p.hash}`;
    await e.admin.sql`delete from public.jobs where payload ->> 'name' = 'forget_hash'`; // a link that goes makes one
    expect((await row(p.m))!.granted).toBe(true);
    await e.admin.sql`insert into public.jobs (kind, payload) values ('whatsapp.command', ${e.admin.sql.json({ name: "forget_hash", phoneHash: p.hash, at: new Date().toISOString() })})`;
    expect([await row(p.m), await page(p.m)]).toEqual([undefined, false]);
  });

  it("STOP shows as off at once, also over a yes in the app, until START", async () => {
    const p = await fromChat();
    await api(p.m, "POST", "/me/consents", YES);
    await comesIn(p.digits, "stop");
    expect([await row(p.m), await page(p.m)]).toMatchObject([{ granted: false, surface: "whatsapp" }, false]);
    await e.drain();
    await api(p.m, "POST", "/me/consents", YES);
    await e.drain();
    expect([(await row(p.m))!.granted, await page(p.m), await message(p.hash)]).toEqual([false, false, false]);
    await e.say(p.digits, "start", { at: new Date(Date.now() + 1000) });
    expect([(await row(p.m))!.granted, await page(p.m), await message(p.hash)]).toEqual([true, true, true]);
  });

  it("where WhatsApp is not set up, the list holds the stored answers alone", async () => {
    const p = await chatFirst();
    const res = await buildApp({ ...e.deps }).request("http://api.test/me/consents", { headers: { authorization: `Bearer ${p.m.token}`, "x-forwarded-for": "10.0.0.2" } });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { consents: { type: string }[] }).consents.some((c) => c.type === "whatsapp_reminders")).toBe(false);
  });
});
