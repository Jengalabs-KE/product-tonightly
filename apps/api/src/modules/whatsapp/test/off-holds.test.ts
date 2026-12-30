/**
 * "WhatsApp off" is a person's no. It holds from the moment it is saved, also while the job that tells the
 * gateway can not be carried out, and it reaches people the gateway knows only from a 1:1 plan on WhatsApp.
 * The gateway here is the pretend host: nothing leaves the machine. All people and numbers are made up.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { tomorrowEvening } from "../../../../test/helpers";
import type { Deps } from "../../../deps";
import { Worker } from "../../../worker/worker";
import { whatsappJobHandlers, whatsappNotifyOutbox } from "../jobs";
import { api, signIn, waEnv, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => e.close());
beforeEach(async () => {
  await e.admin.sql`delete from public.jobs where kind like 'whatsapp.%'`;
});

type Person = Awaited<ReturnType<typeof signIn>>;
const ON = { planUpdates: true, marketing: true, noticeVersion: "app-wa-v1" };
const YES = { type: "whatsapp_reminders", granted: true, wordingVersion: "v1", surface: "test" };
const NO = { ...YES, granted: false };

async function settings(m: Person, answer: typeof YES): Promise<void> {
  expect((await api(m, "POST", "/me/consents", answer)).status).toBe(201);
}
async function digitsOf(m: Person): Promise<string> {
  const [r] = await e.admin.sql<{ phone: string }[]>`select private.wa_user_phone(${m.userId}) as phone`;
  return r!.phone.replace("+", "");
}
async function latest(m: Person, type = "whatsapp_reminders"): Promise<boolean | undefined> {
  const [r] = await e.admin.sql<{ granted: boolean }[]>`
    select granted from public.consents where user_id = ${m.userId} and type = ${type} order by seq desc limit 1`;
  return r?.granted;
}
const sentTo = (digits: string) => e.graph.to(digits).length;
const holds = (digits: string, kind: "wa_plan_updates" | "wa_marketing" = "wa_plan_updates") => {
  const c = e.rt.gateway!.ctx;
  return c.consent.has(c.hasher.hash(digits), kind);
};

/** The off jobs fail while `cause.on`, as they do when what they need is broken. Everything else runs. */
function breakOff() {
  const cause = { on: true };
  const errors: { message: string; name: unknown }[] = [];
  const deps: Deps = { ...e.deps, log: { ...e.deps.log, error: (message: string, d?: Record<string, unknown>) => void errors.push({ message, name: d?.kind }) } };
  const real = whatsappJobHandlers(e.rt);
  const w = new Worker(deps, {
    ...real,
    "whatsapp.command": async (d, job) => {
      if (cause.on && /_off$/.test(String(job.payload.name))) throw new Error("the gateway can not be reached");
      return real["whatsapp.command"]!(d, job);
    },
  }, {});
  /** Runs everything due, `times` times, bringing the next try of the off jobs forward each time. */
  const run = async (times: number) => {
    for (let i = 0; i < times; i++) {
      await e.admin.sql`update public.jobs set run_at = now() where kind = 'whatsapp.command' and state = 'queued' and payload ->> 'name' like '%\\_off'`;
      await w.tick(100);
    }
  };
  return { cause, errors, w, run };
}
const offJobs = (m: Person) => e.admin.sql<{ id: number; name: string; state: string; attempts: number; wait: number }[]>`
  select id, payload ->> 'name' as name, state, attempts, extract(epoch from run_at - now())::int as wait from public.jobs
   where kind = 'whatsapp.command' and payload ->> 'userId' = ${m.userId} and payload ->> 'name' like '%\\_off' order by id`;
const alarms = (m: Person) => e.admin.sql`select 1 from public.audit_log where action = 'whatsapp_off_failing' and target_id = ${m.userId}`;

/** Someone with a locked-in yes on a Plan: the Plan's "It's on" can be sent to them. */
async function linked(): Promise<{ m: Person; digits: string; planId: string }> {
  const m = await signIn(e);
  const digits = await digitsOf(m);
  expect((await api(m, "PUT", "/me/whatsapp", ON)).status).toBe(200);
  const { plan } = await m.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
  await e.drain();
  return { m, digits, planId: plan.id };
}
let round = 0;
/** One Plan message to this person, by the gateway's own command. Each has a key of its own. */
async function planMessage(k: { m: Person; planId: string }): Promise<void> {
  await e.rt.run(async (gw) => gw.notifyMember(k.m.userId, { kind: "vote_reminder", planId: k.planId, round: `t${++round}` }));
}
async function news(k: { m: Person }): Promise<void> {
  await e.rt.run(async (gw) => gw.notifyMember(k.m.userId, { kind: "weekend_ideas", crewId: k.m.userId, crewName: "Demo Crew", ideas: ["Made-up Cafe"], round: `t${++round}` }));
}

describe("an off that can not be carried out", () => {
  it("is tried until it works, with longer waits and one alarm", async () => {
    const k = await linked();
    const b = breakOff();
    await settings(k.m, NO);
    await b.run(5);
    expect(await alarms(k.m)).toHaveLength(0);
    await b.run(1);
    expect(await offJobs(k.m)).toMatchObject([{ state: "queued", attempts: 6 }]);
    expect(await alarms(k.m)).toHaveLength(1);
    const waits: number[] = [];
    for (let i = 0; i < 6; i++) {
      waits.push((await offJobs(k.m))[0]!.wait);
      await b.run(1);
    }
    expect(waits.every((w, i) => i === 0 || w >= waits[i - 1]! - 2)).toBe(true);
    expect(waits[0]).toBeGreaterThan(250);
    expect(waits.at(-1)).toBeGreaterThan(3500);
    expect(Math.max(...waits)).toBeLessThanOrEqual(3600);
    // A second no of the same person fails too: still the one alarm. No age ends it.
    await settings(k.m, NO);
    await settings(k.m, { ...NO, type: "marketing" });
    await e.admin.sql`update public.jobs set created_at = now() - interval '60 days' where kind = 'whatsapp.command'`;
    await b.run(8);
    expect(await alarms(k.m)).toHaveLength(1);
    expect(b.errors).toHaveLength(1);
    expect((await offJobs(k.m)).map((j) => j.state)).toEqual(["queued", "queued", "queued"]);

    b.cause.on = false;
    await b.run(1);
    expect((await offJobs(k.m)).map((j) => j.state)).toEqual(["done", "done", "done"]);
    expect([holds(k.digits), holds(k.digits, "wa_marketing")]).toEqual([false, false]);
    expect(e.rt.gateway!.ctx.contacts.resolve(k.m.userId)).toBeUndefined();
  });

  it("an alarm that is over does not hide the next one", async () => {
    const k = await linked();
    const b = breakOff();
    for (const want of [1, 2]) {
      b.cause.on = true;
      await settings(k.m, NO);
      await b.run(7);
      expect(await alarms(k.m)).toHaveLength(want);
      b.cause.on = false;
      await b.run(1);
    }
  });

  it("other jobs that run out of tries still end", async () => {
    const k = await linked();
    await e.admin.sql`insert into public.jobs (kind, payload, attempts, max_attempts)
      values ('whatsapp.command', ${e.admin.sql.json({ name: "plan_invite", planId: "not-a-plan", userId: k.m.userId })}, 5, 6)`;
    await e.waWorker.tick();
    expect(await e.admin.sql`select 1 from public.jobs where state = 'failed' and payload ->> 'name' = 'plan_invite'`).toHaveLength(1);
  });

  it("the worker stops on a late try: it is not ended, whoever takes over", async () => {
    const k = await linked();
    const b = breakOff();
    await settings(k.m, NO);
    await b.run(6);
    await e.admin.sql`update public.jobs set run_at = now() where kind = 'whatsapp.command' and state = 'queued'`;
    const held = (await b.w.claim())!;
    expect(held).toMatchObject({ kind: "whatsapp.command", attempts: 7 });
    await e.admin.sql`update public.jobs set locked_at = now() - interval '11 minutes' where id = ${held.id}`;
    await b.w.releaseStale();
    expect(await offJobs(k.m)).toMatchObject([{ state: "queued", attempts: 7 }]);
    await e.restart();
    await e.drain();
    expect(await offJobs(k.m)).toMatchObject([{ state: "done" }]);
    expect(holds(k.digits)).toBe(false);
  });

  it("handed back because another worker holds the gateway: still there, still one alarm", async () => {
    const k = await linked();
    const b = breakOff();
    await settings(k.m, NO);
    await b.run(6);
    expect(await alarms(k.m)).toHaveLength(1);
    // Someone else holds the gateway now, so the job is put back.
    await e.rt.stop();
    await e.admin.sql`update public.whatsapp_lease set holder = 'someone-else', epoch = epoch + 1, lease_until = now() + interval '1 minute'`;
    b.cause.on = false;
    await e.admin.sql`update public.jobs set run_at = now() where kind = 'whatsapp.command' and state = 'queued'`;
    await b.w.tick(1);
    expect((await offJobs(k.m)).filter((j) => j.state === "queued")).toHaveLength(1);
    await e.admin.sql`delete from public.whatsapp_lease`;
    b.cause.on = true;
    await b.run(8);
    expect((await offJobs(k.m)).filter((j) => j.state === "queued")).toHaveLength(1);
    expect(await alarms(k.m)).toHaveLength(1);
    b.cause.on = false;
    await b.run(1);
    expect(holds(k.digits)).toBe(false);
  });
});

describe("no message goes to a person who said no", () => {
  it("not even while the off job waits; the app says off; on again, messages come again", async () => {
    const k = await linked();
    await planMessage(k);
    expect(sentTo(k.digits)).toBe(1);
    await settings(k.m, NO);
    expect((await api(k.m, "GET", "/me/whatsapp")).json.whatsapp).toMatchObject({ planUpdates: false, marketing: false });
    expect(holds(k.digits)).toBe(true); // the gateway has not heard yet
    await planMessage(k);
    await news(k);
    expect(sentTo(k.digits)).toBe(1);
    await settings(k.m, YES);
    await planMessage(k);
    expect(sentTo(k.digits)).toBe(2);
    await e.drain();
    await planMessage(k);
    expect(sentTo(k.digits)).toBe(3);
  });

  it("news and offers off: that alone is held back while its job waits", async () => {
    const k = await linked();
    await news(k);
    expect(sentTo(k.digits)).toBe(1);
    await settings(k.m, { ...NO, type: "marketing" });
    await news(k);
    expect(sentTo(k.digits)).toBe(1);
    await planMessage(k);
    expect(sentTo(k.digits)).toBe(2);
  });

  it("off twice, then on: one yes, and nothing of the two noes comes back", async () => {
    const k = await linked();
    await settings(k.m, NO);
    await settings(k.m, NO);
    await planMessage(k);
    expect(sentTo(k.digits)).toBe(0);
    await settings(k.m, YES);
    await e.drain();
    expect(await latest(k.m)).toBe(true);
    await planMessage(k);
    expect(sentTo(k.digits)).toBe(1);
  });

  it("off while a message is on its way to a second try: the second try is not made", async () => {
    const k = await linked();
    const request = e.graph.request.bind(e.graph);
    let tries = 0;
    e.graph.request = async (r) => {
      if (!r.path.endsWith("/messages")) return request(r);
      tries++;
      await settings(k.m, NO);
      return { status: 503, json: { error: { code: 131016, message: "try again" } } };
    };
    try {
      await planMessage(k);
    } finally {
      e.graph.request = request;
    }
    expect(tries).toBe(1);
    expect(sentTo(k.digits)).toBe(0);
  });

  it("the setting can not be read: nothing is sent, and the message can go later", async () => {
    const k = await linked();
    const service = e.deps.db.service;
    const broken = async (...a: Parameters<typeof service>) => {
      if (String(a[1]).includes("personSaysNo")) throw new Error("the database is away");
      return service.apply(e.deps.db, a);
    };
    e.deps.db.service = broken as typeof service;
    try {
      await expect(e.rt.run(async (gw) => gw.notifyMember(k.m.userId, { kind: "vote_reminder", planId: k.planId, round: "away" }))).rejects.toThrow("away");
    } finally {
      e.deps.db.service = service;
    }
    expect(sentTo(k.digits)).toBe(0);
    await e.rt.run(async (gw) => gw.notifyMember(k.m.userId, { kind: "vote_reminder", planId: k.planId, round: "away" }));
    expect(sentTo(k.digits)).toBe(1);
  });

  it("off after a message was handed over, in the quiet hours and after: it is never sent on WhatsApp", async () => {
    const k = await linked();
    const { sql } = e.admin;
    await sql`insert into public.consents (user_id, type, granted, wording_version, surface) values (${k.m.userId}, 'notifications', true, 'v1', 'test')`;
    const [n] = await sql<{ id: string }[]>`
      insert into public.notifications (user_id, type, payload, state, channel, class)
      values (${k.m.userId}, 'plan_nudge', ${sql.json({ planId: k.planId })}, 'whatsapp_queued', 'whatsapp', 'plan') returning id`;
    await e.deps.db.service(null, (tx) => whatsappNotifyOutbox.enqueue(tx, { notificationId: n!.id } as never));
    const b = breakOff();
    await settings(k.m, NO);
    e.clock.advance(12 * 3_600_000); // 00:00 in the city: held back
    await b.run(2);
    expect(sentTo(k.digits)).toBe(0);
    e.clock.advance(12 * 3_600_000); // noon again: handed over once more, by a decision made before the no
    await e.deps.db.service(null, (tx) => tx`update public.notifications set state = 'whatsapp_queued', channel = 'whatsapp' where id = ${n!.id}`);
    await e.deps.db.service(null, (tx) => whatsappNotifyOutbox.enqueue(tx, { notificationId: n!.id } as never));
    await b.run(2);
    e.clock.advance(-24 * 3_600_000);
    expect(sentTo(k.digits)).toBe(0);
    expect(await sql`select 1 from public.notifications where id = ${n!.id} and state in ('sent', 'delivered')`).toHaveLength(0);
  });

  it("two workers: the one that takes over sends nothing either, and carries the off out", async () => {
    const k = await linked();
    const b = breakOff();
    await settings(k.m, NO);
    await b.run(1);
    await e.restart("second-worker");
    await planMessage(k);
    expect(sentTo(k.digits)).toBe(0);
    await e.admin.sql`update public.jobs set run_at = now() where kind = 'whatsapp.command' and state = 'queued'`;
    await e.drain();
    expect(holds(k.digits)).toBe(false);
    expect(await latest(k.m)).toBe(false);
  });

  it("the worker stops after the gateway saved the off and before the job was closed: the next try changes nothing", async () => {
    const k = await linked();
    await settings(k.m, NO);
    const held = (await e.waWorker.claim())!;
    expect(held.payload.name).toBe("contact_off");
    await whatsappJobHandlers(e.rt)["whatsapp.command"]!(e.deps, held); // carried out; the worker dies here
    await settings(k.m, YES);
    await e.restart();
    await e.admin.sql`update public.jobs set locked_at = now() - interval '11 minutes' where id = ${held.id}`;
    await e.drain();
    expect(await latest(k.m)).toBe(true);
    expect(holds(k.digits)).toBe(true); // the newer yes stands
  });
});

describe("a person who came in only by a 1:1 plan on WhatsApp", () => {
  // The flow's own database step is not in supabase/migrations yet. It is put on this scratch database for these
  // tests, and taken off again, so the other files see the database as it is.
  let check: string;
  beforeAll(async () => {
    const [c] = await e.admin.sql<{ def: string }[]>`select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'whatsapp_state_kind_check'`;
    check = c!.def;
    await e.admin.sql.unsafe(readFileSync(new URL("../people.migration.sql", import.meta.url), "utf8"));
  });
  afterAll(async () => {
    await e.admin.sql`delete from public.whatsapp_state where kind = 'peopleSession'`;
    await e.admin.sql.unsafe(`alter table public.whatsapp_state drop constraint whatsapp_state_kind_check; alter table public.whatsapp_state add constraint whatsapp_state_kind_check ${check}`);
    e.rt.drop();
  });
  /** An organiser and a friend with accounts of their own, no link from the app, in one plan. */
  async function plan() {
    const [org, friend] = [await signIn(e), await signIn(e)];
    const [o, f] = [await digitsOf(org), await digitsOf(friend)];
    await e.say(o, "start planning dinner tomorrow at 8pm", { name: "Wanjiru" });
    const s = e.rt.gateway!.people.store.all().find((x) => x.organiser === e.rt.gateway!.ctx.hasher.hash(o))!;
    await e.tap(o, `v1:pp:cy:${s.id}`);
    await e.say(f, `JOIN ${s.code}`, { name: "Brian Demo" });
    await e.tap(f, `v1:pp:cy:${s.id}`);
    for (const m of [org, friend]) {
      expect(e.rt.gateway!.ctx.contacts.resolve(m.userId)).toBeUndefined();
      expect(await e.admin.sql`select 1 from public.whatsapp_contacts where user_id = ${m.userId}`).toHaveLength(0);
    }
    return { org, friend, o, f, id: s.id };
  }
  /** The organiser calls the plan off: everyone who is in hears so. */
  const callOff = (p: { o: string; id: string }) => e.tap(p.o, `v1:pp:cancel:${p.id}`);

  it("off reaches the gateway, nothing more is sent, and no row of the plan goes", async () => {
    const p = await plan();
    expect(holds(p.f)).toBe(true);
    await settings(p.friend, NO);
    await e.drain();
    expect(holds(p.f)).toBe(false);
    const before = sentTo(p.f);
    await callOff(p);
    expect(e.lastTo(p.o)).toBeDefined();
    expect(sentTo(p.f)).toBe(before);
    expect(Object.keys(e.rt.gateway!.people.store.get(p.id)!.participants)).toHaveLength(2);
    expect(await e.admin.sql`select 1 from public.whatsapp_contacts where phone_hash = ${e.rt.gateway!.ctx.hasher.hash(p.f)}`).toHaveLength(1);
  });

  it("nothing is sent while the off waits, inside the 24 hours too; without the no it is sent", async () => {
    const [p, q] = [await plan(), await plan()];
    const [before, other] = [sentTo(p.f), sentTo(q.f)];
    await settings(p.friend, NO);
    await e.rt.run(async (gw) => {
      for (const x of [p, q]) await gw.people.organiserCommand(x.id, gw.ctx.hasher.hash(x.o), { kind: "cancel" });
    });
    expect(sentTo(q.f)).toBe(other + 1);
    expect(sentTo(p.f)).toBe(before);
  });

  it("on again after off: they hear from the plan again", async () => {
    const p = await plan();
    await settings(p.friend, NO);
    await e.drain();
    expect(holds(p.f)).toBe(false);
    await settings(p.friend, YES);
    await e.drain();
    expect(holds(p.f)).toBe(true);
    const before = sentTo(p.f);
    await callOff(p);
    expect(sentTo(p.f)).toBe(before + 1);
  });

  it("their yes and their STOP on WhatsApp show in the app", async () => {
    const p = await plan();
    expect(await latest(p.friend)).toBe(true);
    expect((await api(p.friend, "GET", "/me/whatsapp")).json.whatsapp.planUpdates).toBe(true);
    await e.say(p.f, "STOP");
    expect(await latest(p.friend)).toBe(false);
  });

  it("an account made after the plan: the app says on, for messages do come; and off reaches them", async () => {
    const p = await plan();
    // As if they had no account when they answered on WhatsApp.
    const late = await signIn(e);
    const digits = await digitsOf(late);
    await e.say(digits, `JOIN ${e.rt.gateway!.people.store.get(p.id)!.code}`);
    await e.tap(digits, `v1:pp:cy:${p.id}`);
    await e.admin.sql.unsafe("alter table public.consents disable trigger consents_append_only");
    await e.admin.sql`delete from public.consents where user_id = ${late.userId}`;
    await e.admin.sql.unsafe("alter table public.consents enable trigger consents_append_only");
    expect((await api(late, "GET", "/me/whatsapp")).json.whatsapp.planUpdates).toBe(true);
    await settings(late, NO);
    expect((await api(late, "GET", "/me/whatsapp")).json.whatsapp.planUpdates).toBe(false);
    await e.drain();
    expect(holds(digits)).toBe(false);
  });

  it("writing to us while the off waits is not a yes: they are asked again", async () => {
    const [p, q] = [await plan(), await plan()];
    await settings(p.friend, NO);
    await e.admin.sql`update public.jobs set run_at = now() + interval '1 hour' where kind = 'whatsapp.command' and state = 'queued'`;
    const code = e.rt.gateway!.people.store.get(q.id)!.code;
    await e.say(p.f, `JOIN ${code}`);
    expect(await latest(p.friend)).toBe(false);
    expect(holds(p.f)).toBe(false);
    expect(e.rt.gateway!.people.store.get(q.id)!.participants[e.rt.gateway!.ctx.hasher.hash(p.f)]!.consent).toBe("pending");
    // Their yes to that question is one, and a late off job does not take it back.
    await e.tap(p.f, `v1:pp:cy:${q.id}`);
    expect(await latest(p.friend)).toBe(true);
    await e.admin.sql`update public.jobs set run_at = now() where kind = 'whatsapp.command' and state = 'queued'`;
    await e.drain();
    expect(holds(p.f)).toBe(true);
  });
});

describe("a yes on WhatsApp that is older than the no", () => {
  it("START sent before the off and read after it does not turn the no into a yes", async () => {
    const k = await linked();
    await settings(k.m, NO);
    await e.drain();
    const before = sentTo(k.digits);
    await e.say(k.digits, "START", { at: new Date(Date.now() - 120_000) });
    await e.drain();
    expect(await latest(k.m)).toBe(false);
    expect(holds(k.digits)).toBe(false);
    expect(sentTo(k.digits)).toBe(before);
    // One sent after it is their last word.
    await e.say(k.digits, "START", { at: new Date(Date.now() + 1000) });
    expect(await latest(k.m)).toBe(true);
    expect(holds(k.digits)).toBe(true);
  });

  it("a number that is someone else's now: their START is their yes, not the earlier account's", async () => {
    const [k, now] = [await linked(), await signIn(e)];
    const other = `+${(await digitsOf(now))}`;
    // The two accounts change numbers.
    await e.admin.sql`update public.users set phone_enc = null, phone_hash = null where id in (${k.m.userId}, ${now.userId})`;
    await e.admin.sql`select private.set_user_phone(${now.userId}, ${`+${k.digits}`})`;
    await e.admin.sql`select private.set_user_phone(${k.m.userId}, ${other})`;
    await settings(k.m, NO);
    await e.admin.sql`update public.jobs set run_at = now() + interval '1 hour' where kind = 'whatsapp.command' and state = 'queued'`;
    await planMessage(k);
    expect(sentTo(k.digits)).toBe(0); // linked by the account that said no, and the new owner has not answered
    await e.say(k.digits, "START", { at: new Date(Date.now() + 1000) });
    expect([await latest(k.m), await latest(now)]).toEqual([false, true]);
  });
});
