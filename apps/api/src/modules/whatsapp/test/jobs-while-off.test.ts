/**
 * Every job that can be left for the WhatsApp worker, with WhatsApp never on and switched off after it was on: does one
 * stay that nobody takes, does the server's health check count it, and does the no hold on the day WhatsApp comes on?
 * One table, made here line by line. JOBS_TABLE_OUT=<file> writes it as Markdown. The health check's own question to
 * the database is read from its script. The pretend host only. All people, venues and numbers are made up.
 */
import { appendFileSync, readFileSync } from "node:fs";
import type { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../../app";
import { jobHandlers } from "../../../worker/handlers";
import { enqueue } from "../../../worker/queue";
import { Worker } from "../../../worker/worker";
import { clearAfterNo } from "../../consents/clear";
import { mountWhatsappFor } from "../index";
import { queueTimers, whatsappNotifyOutbox } from "../jobs";
import { restWhatsappJobs, restWhileOff, wakeWhatsappJobs } from "../rest";
import { api, signIn, venueWithNumber, waEnv, type WaEnv } from "./wa-helpers";

let e: WaEnv;
/** The API as every server runs it today: WhatsApp not mounted. */
let offApp: Hono;
let health: string;
beforeAll(async () => {
  e = await waEnv({ WA_DAILY_BUDGET_USD: "1000" });
  const deps = { ...e.deps };
  offApp = buildApp(deps);
  mountWhatsappFor(offApp, deps, e.deps.config, {});
  const script = readFileSync(new URL("../../../../../../infra/monitoring/healthcheck.sh", import.meta.url), "utf8");
  const sql = /src_jobs\(\) \{ src jobs\.tsv sh_psql "([^"]+)"/.exec(script)?.[1];
  if (!sql?.includes("min(run_at)")) throw new Error("the health check asks in another way now: read it, then change this test");
  // Half an hour after it was left, which is a red queue for the check (15 minutes).
  health = sql.replaceAll("$JOB_STUCK_MINUTES", "10").replaceAll("now()", "(now() + interval '30 minutes')");
});
afterAll(async () => {
  await e.admin.sql`delete from public.jobs`;
  await e.close();
});

type Person = Awaited<ReturnType<typeof signIn>>;
interface Known { m: Person; digits: string; hash: string }
interface Case {
  what: string;
  /** What is left at the moment WhatsApp is switched off, or the no given while it is. */
  run: (p: Known, v: { placeId: string; digits: string; owner: Person }) => Promise<unknown>;
  /** On the day WhatsApp comes on: "no" to the person, "no" to the venue, or their yes that stands. "news no": plan messages go, news do not. */
  then: "no" | "yes" | "news no" | "venue no" | "venue yes";
  /** It can not come about while WhatsApp was never on: no page or route for it. */
  onlyAfterOn?: true;
}
const off = async (m: Person, method: string, path: string, body?: unknown) => {
  const r = await offApp.request(`http://api.test${path}`, { method, headers: { authorization: `Bearer ${m.token}`, "content-type": "application/json", "x-forwarded-for": "10.0.0.3" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return r.status;
};
const answer = (type: string, granted: boolean) => ({ type, granted, wordingVersion: "v1", surface: "test" });
const say = async (m: Person, type: string, granted: boolean) => expect(await off(m, "POST", "/me/consents", answer(type, granted))).toBe(201);
const askDelete = async (m: Person) => expect(await off(m, "POST", "/me/account-deletion", { confirm: "DELETE" })).toBe(202);
const sweep = () => jobHandlers["system.retention_sweep"]!(e.deps, { id: 0, kind: "system.retention_sweep", payload: {}, attempts: 1, maxAttempts: 3 });
const command = (payload: Record<string, unknown>) => e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.command", payload, { maxAttempts: 6 }));

const CASES: Case[] = [
  { what: "off in the app", then: "no", run: async ({ m }) => (await say(m, "whatsapp_reminders", false)) },
  { what: "news and offers off", then: "news no", run: async ({ m }) => (await say(m, "marketing", false)) },
  { what: "off, then on again", then: "yes", run: async ({ m }) => (await say(m, "whatsapp_reminders", false), await say(m, "whatsapp_reminders", true)) },
  { what: "the account is to be deleted", then: "no", run: async ({ m }) => askDelete(m) },
  { what: "the deletion is asked for twice", then: "no", run: async ({ m }) => (await askDelete(m), await askDelete(m)) },
  { what: "the deletion is taken back", then: "no", run: async ({ m }) => (await askDelete(m), expect(await off(m, "DELETE", "/me/account-deletion")).toBe(200)) },
  {
    what: "the account is gone (forget, forget_hash, forget_number)", then: "no",
    run: async ({ m }) => (await askDelete(m), await e.admin.sql`update public.users set deleted_at = now() where id = ${m.userId}`, void (await sweep())),
  },
  {
    what: "silent for 12 months", then: "yes",
    run: async ({ hash }) => (await e.admin.sql`update public.whatsapp_contacts set last_inbound_at = now() - interval '13 months', last_seen_at = now() - interval '13 months', created_at = now() - interval '13 months' where phone_hash = ${hash}`, void (await sweep())),
  },
  {
    what: "the clean-up of older withdrawals", then: "no", // what it does for each person; it is started by hand only
    run: async ({ m }) => (await e.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface) values (${m.userId}, 'whatsapp_reminders', false, 'v1', 'test')`, void (await e.deps.db.service(null, (tx) => clearAfterNo(tx, m.userId, "whatsapp_reminders", "v1")))),
  },
  { what: "a venue's off on its page", then: "venue no", run: async (_p, v) => expect(await off(v.owner, "DELETE", `/venues/${v.placeId}/whatsapp`)).toBe(200) },
  {
    what: "a no that failed six times before", then: "no", onlyAfterOn: true,
    run: async ({ m }) => (await say(m, "whatsapp_reminders", false), void (await e.admin.sql`update public.jobs set attempts = 6 where payload ->> 'name' = 'contact_off'`)),
  },
  {
    what: "STOP on WhatsApp, not handled yet", then: "no", onlyAfterOn: true,
    run: async ({ digits }) => {
      e.inbound.useNumber(e.wa.gateway.phoneNumberId);
      expect((await e.deliver(e.inbound.text(digits, "STOP", new Date()))).status).toBe(200);
    },
  },
  {
    what: "on in the app, not handled yet", then: "yes", onlyAfterOn: true,
    run: async ({ m }) => void expect((await api(m, "PUT", "/me/whatsapp", { planUpdates: true, marketing: false, noticeVersion: "app-wa-v1" })).status).toBe(200),
  },
  { what: "a venue's on, not handled yet", then: "venue yes", onlyAfterOn: true, run: async (_p, v) => command({ name: "venue_optin", placeId: v.placeId }) },
  {
    what: "a notification handed over", then: "yes", onlyAfterOn: true,
    run: async ({ m }) => {
      const [n] = await e.admin.sql<{ id: string }[]>`insert into public.notifications (user_id, type, payload, channel, state) values (${m.userId}, 'plan_reminder', '{}', 'whatsapp', 'whatsapp_queued') returning id`;
      await e.deps.db.service(null, (tx) => whatsappNotifyOutbox.enqueue(tx, { notificationId: n!.id } as never));
    },
  },
  {
    what: "a 1:1 plan's organiser acts from the app", then: "yes", onlyAfterOn: true,
    run: async ({ m }) => command({ name: "people_command", planId: "00000000-0000-4000-8000-000000000001", userId: m.userId, action: "cancel" }),
  },
  { what: "the worker's own minute and hour jobs", then: "yes", onlyAfterOn: true, run: async () => queueTimers(e.deps, { sweep: true }) },
];

interface Line { what: string; before: string; jobs: string; counted: boolean; held: boolean; later: string; ok: boolean }
const lines: Line[] = [];
let n = 0;
async function send(hash: string, line: "people" | "venue"): Promise<boolean> {
  const r = await e.rt.run((gw) => gw.ctx.sender.send(hash as never, line === "venue"
    ? { type: "template", name: "venue_booking_closed", vars: ["4", "Fri 4 Dec", "8pm"] }
    : { type: "template", name: "its_on", vars: ["Made-up Cafe", "Fri 4 Dec", "8pm"], buttonPayloads: ["v1:out:demo"] }, { purpose: "table", idempotencyKey: `off:${Date.now()}:${++n}`, line }));
  return r.ok;
}
const left = async () => (await e.admin.sql<{ name: string }[]>`select coalesce(payload ->> 'name', kind) as name from public.jobs where kind like 'whatsapp.%' and state in ('queued', 'running') order by id`).map((r) => r.name);
/** What the health check says: ready jobs, the oldest one's wait in seconds, stuck ones, failing ones. */
const checked = async () => {
  await e.admin.sql`delete from public.jobs where kind not like 'whatsapp.%'`; // other workers' jobs are theirs
  const [r] = await e.admin.sql.unsafe(health).values();
  return { ready: Number(r![0]), lag: Number(r![1]), stuck: Number(r![2]), failing: Number(r![3]) };
};
const GREEN = { ready: 0, lag: 0, stuck: 0, failing: 0 };
/** As a database where WhatsApp never was. The venues go first: a venue that is on keeps its number. */
const nobody = async () => {
  for (const t of ["venue_messaging_optins", "whatsapp_contacts", "whatsapp_consent_log", "whatsapp_member_links", "whatsapp_inbound", "whatsapp_optouts"]) await e.admin.sql.unsafe(`delete from public.${t}`);
  await e.admin.sql`delete from public.jobs`;
};

async function one(c: Case, wasOn: boolean): Promise<void> {
  await e.restart();
  await nobody();
  await e.admin.sql`delete from public.rate_limits`;
  const m = await signIn(e);
  const p: Known = { m, digits: m.phone!.slice(1), hash: e.rt.hashOf(m.phone!.slice(1)) };
  const place = await venueWithNumber(e);
  const v = { ...place, owner: await signIn(e) };
  const vHash = e.rt.hashOf(v.digits);
  await e.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${v.placeId}, ${v.owner.userId}, 'owner')`;
  /** Also here: a venue whose row was there before the worker started gets its number. */
  const come = async () => {
    expect((await api(m, "PUT", "/me/whatsapp", { planUpdates: true, marketing: true, noticeVersion: "app-wa-v1" })).status).toBe(200);
    await e.admin.sql`insert into public.venue_messaging_optins (place_id, channel, whatsapp_number, opted_in_at, how, evidence_ref, phone_hash, recorded_by)
      values (${v.placeId}, 'whatsapp', ${`+${v.digits}`}, now() - interval '1 hour', 'recorded_call', 'demo', ${vHash}, 'staff:demo')`;
    await command({ name: "venue_optin", placeId: v.placeId });
    await e.drain();
    expect([await send(p.hash, "people"), await send(vHash, "venue")]).toEqual([true, true]);
  };
  if (wasOn) await come();
  await e.rt.stop(); // no WhatsApp worker from here
  await c.run(p, v);
  const jobs = await left();
  await restWhatsappJobs(e.deps); // the API does this at its start and once a minute
  const [awake] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.jobs where kind like 'whatsapp.%' and state = 'queued' and run_at < now() + interval '1 year'`;
  const counted = JSON.stringify(await checked()) !== JSON.stringify(GREEN);
  expect(await left()).toEqual(jobs); // none is dropped

  // The day WhatsApp comes on (again).
  await e.restart();
  const venue = c.then.startsWith("venue");
  const hash = venue ? vHash : p.hash;
  const news = c.then === "news no";
  const wants = c.then.endsWith("yes") || news;
  await e.rt.run(async () => undefined);
  if (!wasOn) {
    // Never on, so the gateway knows nobody. Even with an old yes in it, a no in the app is asked for.
    const people = !venue && (await e.admin.sql`select 1 from public.users where id = ${m.userId}`).length > 0;
    if (people) {
      await e.rt.run(async (gw) => {
        gw.ctx.vault.put(hash as never, p.digits, gw.ctx.clock.now());
        gw.ctx.consent.record({ subject: hash as never, kind: "wa_plan_updates", granted: true, source: "app_settings", noticeVersion: "v1", at: gw.ctx.clock.now() });
      });
    }
  }
  const meanwhile = await send(hash, venue ? "venue" : "people"); // the jobs still wait
  await wakeWhatsappJobs(e.deps);
  await e.drain();
  const after = await left();
  const line = venue ? "venue" : "people";
  if (c.what === "silent for 12 months" && wasOn) await e.say(p.digits, "help", { at: new Date(Date.now() + 2000) }); // the number is gone until they write
  const sent = await send(hash, line);
  const known = wasOn || !(venue || c.what.startsWith("the account is gone"));
  const [saved] = await e.admin.sql<{ granted: boolean }[]>`select granted from public.consents where user_id = ${m.userId} and type = 'marketing' order by seq desc limit 1`;
  const newsHeld = !news || (saved?.granted === false && !e.rt.gateway!.ctx.consent.has(hash as never, "wa_marketing"));
  const held = wants ? newsHeld && sent === known : !meanwhile && !sent;
  const ok = !counted && held && !after.length && (wasOn || !jobs.length);
  lines.push({ what: c.what, before: wasOn ? "off after it was on" : "never on", jobs: jobs.join(", ") || "none", counted, held, later: after.join(", ") || "none", ok });
  if (process.env.JOBS_TABLE_OUT)
    appendFileSync(process.env.JOBS_TABLE_OUT, `| ${c.what} | ${wasOn ? "off after it was on" : "never on"} | ${jobs.join(", ") || "none"} | ${jobs.length ? (awake!.n ? "**no**" : "yes") : "-"} | ${counted ? "**yes**" : "no"} | ${wants && !news ? (held ? "the yes stands" : "**no**") : held ? "yes" : "**no**"} | ${after.length ? `**${after.join(", ")}**` : "none"} | ${ok ? "right" : "**wrong**"} |\n`);
  expect(lines.at(-1)).toMatchObject({ ok: true });
}

describe("WhatsApp was never on", () => {
  for (const c of CASES.filter((x) => !x.onlyAfterOn)) it(`${c.what}: no job is left, and the no is kept`, async () => one(c, false), 60_000);

  it("the rest can not come about: no page or route takes it", async () => {
    const m = await signIn(e);
    const v = await venueWithNumber(e);
    await e.admin.sql`delete from public.jobs`;
    expect(await off(m, "PUT", "/me/whatsapp", { planUpdates: true, marketing: true, noticeVersion: "app-wa-v1" })).toBe(404);
    expect(await off(m, "POST", "/me/whatsapp/plans/00000000-0000-4000-8000-000000000001/command", { action: "lock" })).toBe(404);
    expect(await off(m, "PUT", `/venues/${v.placeId}/whatsapp`, { whatsappNumber: `+${v.digits}`, termsAccepted: true, termsVersion: "v1" })).toBeGreaterThanOrEqual(400);
    expect((await offApp.request("http://api.test/webhooks/whatsapp", { method: "POST", body: "{}" })).status).toBe(404);
    expect(await left()).toEqual([]);
  });
});

describe("WhatsApp was on, and is switched off", () => {
  for (const c of CASES) it(`${c.what}: what is left rests, is not counted, and is done when it comes on again`, async () => one(c, true), 60_000);
});

describe("jobs at rest", () => {
  const queued = () => e.admin.sql<{ id: number; far: boolean; attempts: number }[]>`select id, run_at > now() + interval '1 year' as far, attempts from public.jobs where kind like 'whatsapp.%' and state = 'queued' order by id`;
  it("only while no WhatsApp worker holds the gateway, and only its own jobs", async () => {
    await e.admin.sql`delete from public.jobs`;
    await e.restart();
    await e.rt.run(async () => undefined); // a worker holds it
    await command({ name: "plan_reminder", planId: "x" });
    await e.admin.sql`insert into public.jobs (kind, payload) values ('system.auth_cleanup', '{}')`;
    expect(await restWhatsappJobs(e.deps)).toBe(0);
    await e.rt.stop();
    expect(await restWhatsappJobs(e.deps)).toBe(1);
    expect(await restWhatsappJobs(e.deps)).toBe(0);
    expect((await queued()).map((j) => j.far)).toEqual([true]);
    expect((await e.admin.sql`select 1 from public.jobs where kind = 'system.auth_cleanup' and run_at <= now()`)).toHaveLength(1);
    expect(await wakeWhatsappJobs(e.deps)).toBe(1);
    expect((await queued()).map((j) => j.far)).toEqual([false]);
  });

  it("the API puts them to rest when it starts with WhatsApp off, and wakes them when it starts with it on", async () => {
    // Awake at first: on, nothing changes. Then off, and on again while no WhatsApp worker runs.
    for (const [on, far] of [["1", false], ["0", true], ["1", false]] as const) {
      const stop = restWhileOff(e.deps, e.deps.config, { WA_ENABLED: on });
      for (let i = 0; i < 40 && (await queued())[0]!.far !== far; i++) await new Promise((r) => setTimeout(r, 25));
      stop();
      expect((await queued())[0]!.far).toBe(far);
    }
  });

  it("WhatsApp is on and its worker does not start: the health check sees what waits", async () => {
    await e.admin.sql`delete from public.jobs`;
    await e.rt.stop();
    await command({ name: "plan_reminder", planId: "x" });
    await restWhatsappJobs(e.deps);
    expect(await checked()).toEqual(GREEN);
    const stop = restWhileOff(e.deps, e.deps.config, { WA_ENABLED: "1" });
    for (let i = 0; i < 40 && (await queued())[0]!.far; i++) await new Promise((r) => setTimeout(r, 25));
    stop();
    expect(await checked()).not.toEqual(GREEN);
  });

  it("the order stays: what was left first is done first", async () => {
    await e.admin.sql`delete from public.jobs`;
    for (const planId of ["a", "b", "c"]) await command({ name: "plan_reminder", planId });
    await restWhatsappJobs(e.deps);
    await wakeWhatsappJobs(e.deps);
    const seen: unknown[] = [];
    const w = new Worker(e.deps, { "whatsapp.command": async (_d, job) => (seen.push(job.payload.planId), {}) }, {});
    await w.tick(10);
    expect(seen).toEqual(["a", "b", "c"]);
  });
});
