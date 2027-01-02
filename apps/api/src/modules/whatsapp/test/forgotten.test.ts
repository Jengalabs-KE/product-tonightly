/**
 * A number is forgotten: its account went, or it was silent for 12 months. Whose yes ends by that, what the proof of
 * consent says, what a message counts that was sent before it, and what a second request to delete the account does.
 * The pretend host: nothing leaves the machine. All people and numbers are made up.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fakePhone } from "../../../../test/helpers";
import { jobHandlers } from "../../../worker/handlers";
import { api, signIn, waEnv, type WaEnv } from "./wa-helpers";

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
type Known = { m: Person; digits: string; hash: string };
const RUN = Date.now();
let n = 0;
const YES = { type: "whatsapp_reminders", granted: true, wordingVersion: "v1", surface: "test" };

async function onInApp(): Promise<Known> {
  const m = await signIn(e);
  const p = { m, digits: m.phone!.slice(1), hash: e.rt.hashOf(m.phone!.slice(1)) };
  expect((await api(m, "PUT", "/me/whatsapp", { planUpdates: true, marketing: true, noticeVersion: "app-wa-v1" })).status).toBe(200);
  await e.drain();
  expect(await message(p.hash)).toBe(true);
  return p;
}
/** The yes of a chat (what a 1:1 plan leaves behind). */
async function yesInChat(digits: string): Promise<string> {
  const hash = e.rt.hashOf(digits);
  await e.say(digits, "help");
  await e.rt.run(async (gw) => gw.ctx.consent.record({ subject: hash as never, kind: "wa_plan_updates", granted: true, source: "whatsapp_reply", noticeVersion: "c-wac-v1", at: gw.ctx.clock.now() }));
  return hash;
}
async function message(hash: string): Promise<boolean> {
  const r = await e.rt.run((gw) => gw.ctx.sender.send(hash as never, { type: "template", name: "its_on", vars: ["Made-up Cafe", "Fri 4 Dec", "8pm"], buttonPayloads: ["v1:out:demo"] }, { purpose: "t", idempotencyKey: `forgotten:${RUN}:${++n}` }));
  return r.ok;
}
const has = (hash: string, kind: "wa_plan_updates" | "wa_marketing" = "wa_plan_updates") => e.rt.gateway!.ctx.consent.has(hash as never, kind);
const knows = (hash: string) => e.rt.gateway!.ctx.vault.get(hash as never) !== undefined;
const page = async (m: Person) => (await api(m, "GET", "/me/whatsapp")).json.whatsapp.planUpdates as boolean;
const ask = async (m: Person) => expect((await api(m, "POST", "/me/account-deletion", { confirm: "DELETE" })).status).toBe(202);
const keep = async (m: Person) => expect((await api(m, "DELETE", "/me/account-deletion")).status).toBe(200);
const sweep = () => jobHandlers["system.retention_sweep"]!(e.deps, { id: 0, kind: "system.retention_sweep", payload: {}, attempts: 1, maxAttempts: 3 });
const mark = (m: Person) => e.admin.sql`update public.users set deleted_at = now() where id = ${m.userId}`;
/** Twelve months pass without a word: the nightly clean-up takes the number away. */
async function silent(hash: string): Promise<void> {
  await e.admin.sql`update public.whatsapp_contacts set last_inbound_at = now() - interval '13 months', last_seen_at = now() - interval '13 months', created_at = now() - interval '13 months' where phone_hash = ${hash}`;
  await e.restart(); // the gateway reads that, too
}
const proof = async (hash: string) => (await e.admin.sql<{ noticeVersion: string; granted: boolean }[]>`
  select notice_version, granted from public.whatsapp_consent_log where phone_hash = ${hash} and kind = 'wa_plan_updates' order by seq desc limit 1`)[0]!;
/** It came in; nobody has handled it yet. */
const comesIn = async (digits: string, text: string, at = new Date()) => {
  e.inbound.useNumber(e.wa.gateway.phoneNumberId);
  expect((await e.deliver(e.inbound.text(digits, text, at))).status).toBe(200);
};
const later = (ms = 2000) => new Date(Date.now() + ms);
const pause = () => new Promise((r) => setTimeout(r, 15));

describe("whose yes ends, and what the proof says", () => {
  it("12 silent months, and the account stays: its yes stays, and what the app says is so when they write again", async () => {
    const p = await onInApp();
    await silent(p.hash);
    await sweep();
    await e.drain();
    expect([knows(p.hash), has(p.hash), has(p.hash, "wa_marketing"), await page(p.m)]).toEqual([false, true, true, true]);
    expect(await message(p.hash)).toBe(false); // no number, so nothing can go
    await e.restart();
    await e.say(p.digits, "help", { at: later() });
    expect([await message(p.hash), await page(p.m)]).toEqual([true, true]);
    expect((await proof(p.hash)).granted).toBe(true);
    // It is still this account's number: a no in the app reaches it.
    await api(p.m, "POST", "/me/consents", { ...YES, granted: false });
    await e.drain();
    expect(has(p.hash)).toBe(false);
  });

  it("also when the gateway no longer has the number, and nothing links it to the account", async () => {
    const m = await signIn(e);
    const digits = m.phone!.slice(1);
    const hash = await yesInChat(digits);
    await silent(hash);
    await sweep();
    await e.restart(); // without the number, which is gone from the table
    await e.drain();
    expect([knows(hash), has(hash)]).toEqual([false, true]);
  });

  it("12 silent months of a number that no account has: the yes ends, and the proof says so", async () => {
    const hash = await yesInChat(fakePhone().slice(1));
    await silent(hash);
    await sweep();
    await e.drain();
    expect([knows(hash), has(hash)]).toEqual([false, false]);
    expect(await proof(hash)).toEqual({ granted: false, noticeVersion: "silent-12-months-v1" });
  });

  it("the account goes: the yes ends, and the proof says that, however it came in", async () => {
    const p = await onInApp();
    const m = await signIn(e);
    const chat = await yesInChat(m.phone!.slice(1));
    await mark(p.m);
    await mark(m);
    await sweep();
    await e.drain();
    for (const h of [p.hash, chat]) expect([knows(h), has(h), await proof(h)]).toEqual([false, false, { granted: false, noticeVersion: "account-deleted-v1" }]);
  });

  it("silent for 12 months on the night the account goes: the account is the reason", async () => {
    const p = await onInApp();
    await silent(p.hash);
    await mark(p.m);
    await sweep();
    await e.drain();
    expect([has(p.hash), await proof(p.hash)]).toEqual([false, { granted: false, noticeVersion: "account-deleted-v1" }]);
  });

  it("a new account on the number by then has given no answer: the old yes ends", async () => {
    const p = await onInApp();
    await mark(p.m);
    await sweep();
    await pause();
    await e.admin.sql`delete from public.rate_limits`;
    const next = await signIn(e, { phone: p.m.phone! });
    await e.drain();
    expect([has(p.hash), await page(next)]).toEqual([false, false]);
  });
});

describe("a message sent before the number was forgotten", () => {
  /** The account goes while this still waits. */
  async function goneWhile(p: Known, text: string): Promise<void> {
    await comesIn(p.digits, text);
    await e.admin.sql`update public.jobs set run_at = now() + interval '1 hour' where kind = 'whatsapp.inbound' and state = 'queued'`;
    await pause();
    // A message carries whole seconds: the account goes in a later one.
    await e.admin.sql`update public.users set deleted_at = now() where id = ${p.m.userId}`;
    await sweep();
  }
  const handle = async () => {
    await e.admin.sql`update public.jobs set run_at = now() where kind = 'whatsapp.inbound' and state = 'queued'`;
    await e.drain();
  };
  const newAccount = async (p: Known) => {
    await e.admin.sql`delete from public.rate_limits`;
    return signIn(e, { phone: p.m.phone! });
  };

  for (const text of ["START", "help"])
    for (const restarted of [false, true])
      it(`${text} is not acted on${restarted ? ", also after a restart" : ""}: a new account on the number starts with no`, async () => {
        const p = await onInApp();
        await goneWhile(p, text);
        await e.drain(); // forgotten
        expect(knows(p.hash)).toBe(false);
        if (restarted) await e.restart();
        const before = e.graph.to(p.digits).length;
        await handle();
        expect([knows(p.hash), has(p.hash), e.graph.to(p.digits).length]).toEqual([false, false, before]);
        expect(await e.admin.sql`select 1 from public.jobs where kind = 'whatsapp.inbound' and state <> 'done'`).toHaveLength(0);
        const next = await newAccount(p);
        expect([await page(next), await message(p.hash)]).toEqual([false, false]);
      });

  it("handled before the forgetting has run: the same", async () => {
    const p = await onInApp();
    await goneWhile(p, "START");
    await e.admin.sql`update public.jobs set run_at = now() + interval '1 hour' where kind = 'whatsapp.command' and state = 'queued'`;
    await handle();
    expect([has(p.hash), knows(p.hash)]).toEqual([false, false]);
  });

  it("of somebody the gateway held nothing of: the same", async () => {
    const m = await signIn(e);
    const p = { m, digits: m.phone!.slice(1), hash: e.rt.hashOf(m.phone!.slice(1)) };
    await goneWhile(p, "START");
    await e.drain();
    await handle();
    expect([has(p.hash), knows(p.hash)]).toEqual([false, false]);
  });

  it("a STOP sent before it still counts, and nobody is answered", async () => {
    const p = await onInApp();
    await goneWhile(p, "STOP");
    await e.drain();
    const before = e.graph.to(p.digits).length;
    await handle();
    expect([e.rt.gateway!.ctx.optOut.has(p.hash as never), knows(p.hash), e.graph.to(p.digits).length]).toEqual([true, false, before]);
  });

  it("sent between two accounts that went on the same number, all of it handled late: it ends with the second", async () => {
    const p = await onInApp();
    await mark(p.m);
    await sweep();
    await pause();
    const next = await newAccount(p);
    await comesIn(p.digits, "START", new Date());
    await new Promise((r) => setTimeout(r, 1020 - (Date.now() % 1000)));
    await mark(next);
    await sweep();
    await e.drain();
    expect([has(p.hash), knows(p.hash), await message(p.hash)]).toEqual([false, false, false]);
    // Another night, and nothing is left to do for it twice.
    await sweep();
    expect(await e.admin.sql`select 1 from public.jobs where payload ->> 'name' = 'forget_number' and state = 'queued'`).toHaveLength(0);
  });

  it("one sent after it is a new start", async () => {
    const p = await onInApp();
    await mark(p.m);
    await sweep();
    await e.drain();
    await e.say(p.digits, "START", { at: later() });
    expect(knows(p.hash)).toBe(true);
    const next = await newAccount(p);
    expect(await page(next)).toBe(has(p.hash));
  });
});

describe("the deletion is asked for twice", () => {
  const noes = (m: Person) => e.admin.sql`select 1 from public.consents where user_id = ${m.userId} and type = 'whatsapp_reminders' and not granted and wording_version = 'account-delete-v1'`;
  /** A message carries whole seconds: into the next one, so that it falls after what was said so far. */
  const nextSecond = () => new Promise((r) => setTimeout(r, 1020 - (Date.now() % 1000)));

  it("each request is a new no, and a START between them, handled late, does not win", async () => {
    const p = await onInApp();
    await ask(p.m);
    await nextSecond();
    await comesIn(p.digits, "START");
    await nextSecond();
    await e.admin.sql`update public.jobs set run_at = now() + interval '1 hour' where kind = 'whatsapp.inbound' and state = 'queued'`;
    await ask(p.m);
    expect(await noes(p.m)).toHaveLength(2);
    await e.admin.sql`update public.jobs set run_at = now() where kind = 'whatsapp.inbound' and state = 'queued'`;
    await e.drain();
    await keep(p.m);
    await e.drain();
    expect([await page(p.m), await message(p.hash)]).toEqual([false, false]);
  });

  it("a START after the last request is their last word, once they keep the account", async () => {
    const p = await onInApp();
    await ask(p.m);
    await ask(p.m);
    await nextSecond();
    await e.drain();
    await e.say(p.digits, "START");
    expect(await message(p.hash)).toBe(false);
    await keep(p.m);
    await e.drain();
    expect([await page(p.m), await message(p.hash)]).toEqual([true, true]);
  });
});
