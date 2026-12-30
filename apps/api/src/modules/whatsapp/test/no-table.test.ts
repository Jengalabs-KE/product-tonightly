/**
 * Every way to say no on WhatsApp, by how the person came in, by what fails, by what happens next: is anything
 * sent after the no, does the no arrive, and does the app say what is so. One table, made here line by line on the
 * pretend host. NO_TABLE_OUT=<file> writes it as Markdown. All people, venues and numbers are made up.
 */
import { appendFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { tomorrowEvening } from "../../../../test/helpers";
import { jobHandlers } from "../../../worker/handlers";
import { enqueue } from "../../../worker/queue";
import { Worker } from "../../../worker/worker";
import { whatsappJobHandlers } from "../jobs";
import { api, hostDown, saveFails, signIn, venueWithNumber, waEnv, VENUE_NUMBER_ID, type WaEnv } from "./wa-helpers";

let e: WaEnv;
let jobsBefore = 0;
const STARTED = new Date();
beforeAll(async () => {
  // Every message here counts, so the day's budget must not be what stops one.
  e = await waEnv({ WA_DAILY_BUDGET_USD: "1000" });
  jobsBefore = Number((await e.admin.sql<{ id: number }[]>`select coalesce(max(id), 0) as id from public.jobs`)[0]!.id);
  // Every message in the table gets its answer: the hourly limits of one plan or one person are not what is asked.
  e.clock.set(new Date());
});
afterAll(async () => {
  // The plans made here leave work for the other worker, which the next files' plans would wait behind.
  await e.admin.sql`delete from public.jobs where id > ${jobsBefore}`;
  await e.admin.sql`delete from public.rate_limits`;
  // And what these messages cost is not the next files' spend of the day.
  await e.admin.sql`update public.whatsapp_messages set charge_day = null where created_at >= ${STARTED}`;
  await e.close();
});

type Person = Awaited<ReturnType<typeof signIn>>;
const WAYS = ["off in the app", "STOP on WhatsApp", "account to be deleted", "account gone"] as const;
const ENTRIES = ["the app", "a plan's link", "a 1:1 plan", "linked later"] as const;
const FAILS = ["nothing", "the job, once", "the job, for hours", "the worker stopped", "the setting can not be read", "the host fails", "the save fails"] as const;
const NEXT = ["a message was waiting", "a new message", "on again", "a second no in another way", "the account deleted meanwhile", "START after it", "two noes at one moment"] as const;
/** These came later. They run for two of the four ways in: the other two differ only in what the first five and five ask. */
const LATER: readonly string[] = ["the host fails", "the save fails", "START after it", "two noes at one moment"];
const LATER_ENTRIES: readonly string[] = ["the app", "a 1:1 plan"];
const VENUE_WAYS = ["a venue's off on its page", "a venue's STOP on WhatsApp", "one of two venues on the number, on its page"] as const;
const VENUE_NEXT = ["a message was waiting", "a new message", "a second no in another way", "on again", "two noes at one moment", "START before it, handled after", "START after it"] as const;
/** Only for a venue's off on its page: a START does not undo the page. After its own STOP it does ("on again"). */
const STARTS: readonly string[] = ["START before it, handled after", "START after it"];
type Way = (typeof WAYS)[number] | (typeof VENUE_WAYS)[number];
type Fail = (typeof FAILS)[number];

const YES = { type: "whatsapp_reminders", granted: true, wordingVersion: "v1", surface: "test" };
const NO = { ...YES, granted: false };
const HOURS = 12;

interface Line {
  way: string;
  entry: string;
  fail: string;
  next: string;
  sentWhile: number;
  sentAfter: number;
  arrived: boolean;
  /** What the app says, and whether that is what happens. */
  app: string;
  appTrue: boolean;
  ok: boolean;
}
const lines: Line[] = [];
const write = (l: Line) => {
  lines.push(l);
  if (process.env.NO_TABLE_OUT)
    appendFileSync(process.env.NO_TABLE_OUT, `| ${l.way} | ${l.entry} | ${l.fail} | ${l.next} | ${l.sentWhile + l.sentAfter ? `**yes, ${l.sentWhile + l.sentAfter}**` : "no"} | ${l.arrived ? "yes" : "**no**"} | ${l.app}${l.appTrue ? "" : ", **not so**"} | ${l.ok ? "right" : "**wrong**"} |\n`);
};

/** The jobs that carry a no: they fail as told. A message that waits is a job too, and does not. */
function breaking() {
  const state = { left: 0 };
  const real = whatsappJobHandlers(e.rt);
  const isNo = (name: unknown) => /_off$|^forget|^venue_optin$/.test(String(name));
  return {
    state,
    worker: new Worker(e.deps, {
      ...real,
      "whatsapp.command": async (d, job) => {
        if (job.payload.name === "probe") return await probe(String(job.payload.hash), job.payload.venue === true), {};
        if (isNo(job.payload.name) && state.left-- > 0) throw new Error("the gateway can not be reached");
        return real["whatsapp.command"]!(d, job);
      },
      "whatsapp.inbound": async (d, job) => {
        if (state.left-- > 0) throw new Error("the gateway can not be reached");
        return real["whatsapp.inbound"]!(d, job);
      },
    }, {}),
  };
}
let n = 0;
const RUN = Date.now();
const PLAIN = "made-up plan news";
/** One message with a template and one plain one, as a plan (or a booking) sends them. What reaches the host counts. */
async function probe(hash: string, venue = false): Promise<void> {
  const opts = { purpose: "table", idempotencyKey: `table:${RUN}:${++n}`, essential: true, ...(venue ? { line: "venue" as const } : {}) };
  await e.rt.run(async (gw) => {
    const { sender } = gw.ctx;
    await sender.send(hash as never, venue
      ? { type: "template", name: "venue_booking_closed", vars: ["4", "Fri 4 Dec", "8pm"] }
      : { type: "template", name: "its_on", vars: ["Made-up Cafe", "Fri 4 Dec", "8pm"], buttonPayloads: ["v1:out:demo"] }, opts);
    await sender.send(hash as never, { type: "text", body: `${PLAIN} ${n}` }, { ...opts, idempotencyKey: `${opts.idempotencyKey}:plain` });
  });
}
const reached = (digits: string) => e.graph.to(digits).filter((m) => {
  const b = m.body as { type: string; text?: { body: string } };
  return b.type === "template" || (b.text?.body ?? "").startsWith(PLAIN);
}).length;
const due = () => e.admin.sql`update public.jobs set run_at = now() where kind like 'whatsapp.%' and state = 'queued'`;

async function tries(b: ReturnType<typeof breaking>, times: number): Promise<void> {
  for (let i = 0; i < times; i++) {
    await due();
    await b.worker.tick(20);
  }
}
/** What goes on failing while the next thing happens. (The host is back: a message must be able to go.) */
const under = (fail: Fail, run: () => Promise<void>): Promise<void> =>
  fail === "the setting can not be read" ? unreadable(run) : fail === "the save fails" ? saveFails(e, run) : run();

async function theNoFails(fail: Fail, b: ReturnType<typeof breaking>): Promise<void> {
  if (fail === "nothing" || fail === "the setting can not be read") return;
  if (fail === "the job, once") {
    b.state.left = 1;
    await b.worker.tick(1);
    return;
  }
  if (fail === "the job, for hours") {
    b.state.left = 1_000_000;
    return tries(b, HOURS);
  }
  if (fail === "the host fails") return hostDown(e, () => tries(b, 3));
  if (fail === "the save fails") return saveFails(e, () => tries(b, 3));
  // The worker takes the job and dies. Another one starts, and finds it ten minutes later.
  await b.worker.claim();
  await e.restart();
}
/** Nobody can read what the person said, while `run`. */
async function unreadable(run: () => Promise<void>): Promise<void> {
  const service = e.deps.db.service;
  e.deps.db.service = (async (...a: Parameters<typeof service>) => {
    if (/personSaysNo|noWaits/.test(String(a[1]))) throw new Error("the database is away");
    return service.apply(e.deps.db, a);
  }) as typeof service;
  try {
    await run().catch(() => {});
  } finally {
    e.deps.db.service = service;
  }
}
const recover = async (b: ReturnType<typeof breaking>) => {
  b.state.left = 0;
  const w = breaking().worker; // on the gateway that runs now
  for (let i = 0; i < 4; i++) {
    await e.admin.sql`update public.jobs set locked_at = now() - interval '11 minutes' where kind like 'whatsapp.%' and state = 'running'`;
    await due();
    if (!(await w.tick(50)).jobs.length) break;
  }
};

async function person(entry: (typeof ENTRIES)[number]): Promise<{ m: Person; digits: string; hash: string }> {
  // The waits between messages move the pretend clock ahead of the database's: together again before anybody is linked.
  const m = await signIn(e);
  const digits = m.phone!.slice(1);
  const hash = e.rt.hashOf(digits);
  if (entry === "the app") {
    e.clock.set(new Date());
    expect((await api(m, "PUT", "/me/whatsapp", { planUpdates: true, marketing: false, noticeVersion: "app-wa-v1" })).status).toBe(200);
    await e.drain();
    await e.say(digits, "help"); // so that a plain message may go, too
  } else if (entry === "a plan's link") {
    const org = await signIn(e);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", preset: "simple", ...tomorrowEvening() } });
    await e.say(digits, `JOIN ${plan.linkCode!}`, { name: "Amani Demo" });
  } else {
    // What the chat's own yes to a 1:1 plan leaves behind (people/service.ts, effect "consent").
    await e.say(digits, "help");
    await e.rt.run(async (gw) => {
      gw.ctx.consent.record({ subject: hash as never, kind: "wa_plan_updates", granted: true, source: "whatsapp_reply", noticeVersion: "c-wac-v1", at: gw.ctx.clock.now() });
    });
    if (entry === "linked later") {
      e.clock.set(new Date());
      await api(m, "PUT", "/me/whatsapp", { planUpdates: true, marketing: false, noticeVersion: "app-wa-v1" });
      await e.drain();
    }
  }
  const before = reached(digits);
  await probe(hash);
  expect(reached(digits), `${entry}: messages come before the no`).toBe(before + 2);
  return { m, digits, hash };
}

const askDelete = async (m: Person) => expect((await api(m, "POST", "/me/account-deletion", { confirm: "DELETE" })).status).toBe(202);
const gone = async (m: Person) => {
  await e.admin.sql`update public.users set deleted_at = now() where id = ${m.userId}`;
  await jobHandlers["system.retention_sweep"]!(e.deps, { id: 0, kind: "system.retention_sweep", payload: {}, attempts: 1, maxAttempts: 3 });
  expect(await e.admin.sql`select 1 from public.users where id = ${m.userId}`).toHaveLength(0);
};
/** STOP is taken in; nobody has handled it yet. */
const stop = async (digits: string, venueLine = false) => {
  e.inbound.useNumber(venueLine ? VENUE_NUMBER_ID : e.wa.gateway.phoneNumberId);
  expect((await e.deliver(e.inbound.text(digits, "Stop", new Date()))).status).toBe(200);
};
const waiting = (hash: string, venue = false) => e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.command", { name: "probe", hash, venue }, { runAt: new Date(Date.now() - 1000) }));

async function sayNo(way: Way, p: { m: Person; digits: string }): Promise<void> {
  if (way === "off in the app") expect((await api(p.m, "POST", "/me/consents", NO)).status).toBe(201);
  else if (way === "STOP on WhatsApp") await stop(p.digits);
  else {
    await askDelete(p.m);
    if (way === "account gone") await gone(p.m);
  }
}

/** What the two settings pages show: the list of consents, and the WhatsApp page of the account. */
async function appSays(m: Person | null): Promise<"on" | "off" | "signed out" | "two things"> {
  if (!m) return "signed out";
  const list = await api(m, "GET", "/me/consents");
  if (list.status !== 200) return "signed out";
  const row = (list.json.consents as { type: string; granted: boolean }[]).find((c) => c.type === "whatsapp_reminders");
  const page = (await api(m, "GET", "/me/whatsapp")).json.whatsapp.planUpdates as boolean;
  return (row?.granted ?? false) === page ? (page ? "on" : "off") : "two things";
}

async function one(way: (typeof WAYS)[number], entry: (typeof ENTRIES)[number], fail: Fail, next: (typeof NEXT)[number]): Promise<void> {
  await e.admin.sql`delete from public.jobs where kind like 'whatsapp.%'`;
  const p = await person(entry);
  const start = reached(p.digits);
  if (next === "a message was waiting") {
    await waiting(p.hash);
    await e.admin.sql`update public.jobs set run_at = now() + interval '1 hour' where payload ->> 'name' = 'probe' and state = 'queued'`;
  }
  if (next === "two noes at one moment") await Promise.all([sayNo(way, p), way === "STOP on WhatsApp" ? sayNo("off in the app", p) : stop(p.digits)]);
  else await sayNo(way, p);
  const b = breaking();
  await theNoFails(fail, b);
  const tell = (run: () => Promise<void>) => under(fail, run);

  // What happens next, while the no has not been carried out (or has, when nothing fails).
  if (fail === "nothing" && next !== "a message was waiting") await recover(b);
  let who: Person | null = way === "account gone" ? null : p.m;
  let yesAgain = false;
  if (next === "a message was waiting") {
    const w = breaking();
    w.state.left = b.state.left;
    await e.admin.sql`update public.jobs set run_at = now(), priority = 0 where payload ->> 'name' = 'probe' and state = 'queued'`;
    await tell(async () => void (await w.worker.tick(1)));
  } else if (next === "on again") {
    if (way === "account gone") {
      await e.admin.sql`delete from public.rate_limits`; // a second code within 30 seconds
      who = await signIn(e, { phone: p.m.phone! }); // the same number, a new account, no answer yet
    } else if (way === "account to be deleted") {
      expect((await api(p.m, "DELETE", "/me/account-deletion")).status).toBe(200);
    } else {
      await api(p.m, "POST", "/me/consents", YES);
      yesAgain = way === "off in the app"; // a STOP is lifted by START alone, as the page says
    }
  } else if (next === "a second no in another way") {
    if (way === "STOP on WhatsApp") await api(p.m, "POST", "/me/consents", NO);
    else await stop(p.digits);
  } else if (next === "the account deleted meanwhile" && who) {
    if (way !== "account to be deleted") await askDelete(p.m);
    await gone(p.m);
    who = null;
  }
  else if (next === "START after it") {
    // Their own last word, on WhatsApp. An account that is to be deleted still gets nothing.
    e.inbound.useNumber(e.wa.gateway.phoneNumberId);
    expect((await e.deliver(e.inbound.text(p.digits, "START", new Date(Date.now() + 2000)))).status).toBe(200);
    yesAgain = way !== "account to be deleted";
  }
  const offBefore = reached(p.digits);
  const said = await appSays(who);
  await tell(() => probe(p.hash));
  const went = reached(p.digits) - offBefore;
  const sentWhile = yesAgain ? 0 : reached(p.digits) - start;
  const readable = fail !== "the setting can not be read";

  await recover(b);
  const mid = reached(p.digits);
  const last = await appSays(who);
  await probe(p.hash);
  const after = reached(p.digits) - mid;
  const c = e.rt.gateway!.ctx;
  const h = p.hash as never;
  const holds = c.consent.has(h, "wa_plan_updates") && !c.optOut.has(h) && c.vault.get(h) !== undefined;
  // A START in the waiting days is kept for when they keep the account. Until then the account's no is what counts.
  const startKept = next === "START after it" && way === "account to be deleted";
  const arrived = yesAgain ? holds : startKept ? after === 0 : !holds;
  const fits = (s: typeof said, sent: number) => s === "signed out" || (s === "on" ? sent > 0 : s === "off" && sent === 0);
  const appTrue = (!readable || fits(said, went)) && fits(last, after);
  const sentAfter = yesAgain ? 0 : after;
  write({ way, entry, fail, next, sentWhile, sentAfter, arrived, app: said === last ? last : `${said}, then ${last}`, appTrue, ok: !sentWhile && !sentAfter && arrived && appTrue });
}

const stopsLeft = async (hash: string) => (await e.admin.sql`select 1 from public.jobs where kind = 'whatsapp.inbound' and state in ('queued', 'running') and payload ->> 'stop' = ${hash}`).length;

async function oneVenue(way: (typeof VENUE_WAYS)[number], fail: Fail, next: (typeof VENUE_NEXT)[number]): Promise<void> {
  await e.admin.sql`delete from public.jobs where kind like 'whatsapp.%'`;
  const v = await venueWithNumber(e);
  const hash = e.rt.hashOf(v.digits);
  await e.admin.sql`insert into public.venue_messaging_optins (place_id, channel, whatsapp_number, opted_in_at, how, evidence_ref, phone_hash, recorded_by)
    values (${v.placeId}, 'whatsapp', ${`+${v.digits}`}, now() - interval '1 hour', 'recorded_call', 'demo', ${hash}, 'staff:demo')`;
  const owner = await signIn(e);
  await e.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${v.placeId}, ${owner.userId}, 'owner')`;
  await e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.command", { name: "venue_optin", placeId: v.placeId }, { maxAttempts: 6 }));
  const shared = way === "one of two venues on the number, on its page";
  const other = shared ? await venueWithNumber(e) : null;
  if (other) {
    await e.admin.sql`insert into public.venue_messaging_optins (place_id, channel, whatsapp_number, opted_in_at, how, evidence_ref, phone_hash, recorded_by)
      values (${other.placeId}, 'whatsapp', ${`+${v.digits}`}, now() - interval '1 hour', 'recorded_call', 'demo-2', ${hash}, 'staff:demo')`;
    await e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.command", { name: "venue_optin", placeId: other.placeId }, { maxAttempts: 6 }));
  }
  await e.drain();
  if (other && STARTS.includes(next)) {
    // The venue that will say no is the one the number speaks for: the last one the gateway heard of.
    await e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.command", { name: "venue_optin", placeId: v.placeId }, { maxAttempts: 6 }));
    await e.drain();
  }
  await e.say(v.digits, "hello", { venueLine: true });
  const start0 = reached(v.digits);
  await probe(hash, true);
  expect(reached(v.digits)).toBe(start0 + 2);
  const start = reached(v.digits);
  const path = `/venues/${v.placeId}/whatsapp`;
  const page = async () => void expect((await api(owner, "DELETE", path)).status).toBe(200);
  const says = async () => ((await api(owner, "GET", path)).json.whatsapp.state === "on" ? "on" : "off");
  if (next === "a message was waiting") {
    await waiting(hash, true);
    await e.admin.sql`update public.jobs set run_at = now() + interval '1 hour' where payload ->> 'name' = 'probe' and state = 'queued'`;
  }
  const [no, another] = way === "a venue's STOP on WhatsApp" ? [() => stop(v.digits, true), page] : [page, () => stop(v.digits, true)];
  const starts = async (at: number) => {
    e.inbound.useNumber(VENUE_NUMBER_ID);
    expect((await e.deliver(e.inbound.text(v.digits, "START", new Date(at)))).status).toBe(200);
  };
  if (next === "START before it, handled after") {
    // It came in first. Nobody has handled it when the page says off, and its job is taken before the page's.
    await starts(Date.now() - 2000);
    await e.admin.sql`update public.jobs set priority = 0 where kind = 'whatsapp.inbound' and state = 'queued'`;
  }
  if (next === "two noes at one moment") await Promise.all([no(), another()]);
  else await no();
  if (next === "START after it") {
    await starts(Date.now() + 2000);
    await e.admin.sql`update public.jobs set priority = 0 where kind = 'whatsapp.inbound' and state = 'queued'`;
  }
  const b = breaking();
  await theNoFails(fail, b);
  if (fail === "nothing" && next !== "a message was waiting") await recover(b);
  const tell = (run: () => Promise<void>) => under(fail, run);
  let yesAgain = false;
  // For the other venue on the number messages go again, as soon as this one's off is carried out.
  let done = false;
  const carriedOut = () => shared && e.rt.gateway?.venueState(v.placeId)?.optedIn === false;
  if (next === "a message was waiting") {
    const w = breaking();
    await e.admin.sql`update public.jobs set run_at = now(), priority = 0 where payload ->> 'name' = 'probe' and state = 'queued'`;
    await tell(async () => void (await w.worker.tick(1)));
  } else if (next === "a second no in another way") await another();
  else if (next === "on again") {
    yesAgain = true;
    if (way === "a venue's STOP on WhatsApp") {
      e.inbound.useNumber(VENUE_NUMBER_ID);
      expect((await e.deliver(e.inbound.text(v.digits, "START", new Date(Date.now() + 2000)))).status).toBe(200);
    } else {
      // What the page writes for a yes (routes.ts, putVenueWhatsapp), with terms that are not final yet.
      await e.admin.sql`update public.venue_messaging_optins set opted_out_at = null, off_reason = null, opted_in_at = now(), evidence_ref = 'demo-again' where place_id = ${v.placeId}`;
      await e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.command", { name: "venue_optin", placeId: v.placeId }, { maxAttempts: 6 }));
    }
  }
  const said = await says();
  done = carriedOut() && (await stopsLeft(hash)) === 0;
  await tell(() => probe(hash, true));
  const sentWhile = yesAgain || done ? 0 : reached(v.digits) - start;
  await recover(b);
  const mid = reached(v.digits);
  await probe(hash, true);
  const rec = e.rt.gateway!.venueState(v.placeId);
  const last = await says();
  const after = reached(v.digits) - mid;
  const stopped = way === "a venue's STOP on WhatsApp" || next === "a second no in another way" || next === "two noes at one moment";
  /** The other venue on the number did not say no: its messages go. A STOP is the number's. */
  const othersGo = shared && !stopped;
  const arrived = rec?.optedIn === yesAgain && (!othersGo || (after === 2 && e.rt.gateway!.venueState(other!.placeId)?.optedIn === true));
  const sentAfter = yesAgain || othersGo ? 0 : after;
  const appTrue = yesAgain ? last === "on" && after === 2 : said === "off" && last === "off";
  write({ way, entry: "its page", fail, next, sentWhile, sentAfter, arrived, app: said === last ? last : `${said}, then ${last}`, appTrue, ok: !sentWhile && !sentAfter && arrived && appTrue });
}

describe("a no given in any way holds", () => {
  for (const way of WAYS)
    for (const entry of ENTRIES)
      it(`${way}, came in by ${entry}`, async () => {
        const from = lines.length;
        for (const fail of FAILS) for (const next of NEXT) {
          if (way === "account gone" && next === "the account deleted meanwhile") continue;
          if ((LATER.includes(fail) || LATER.includes(next)) && !LATER_ENTRIES.includes(entry)) continue;
          await one(way, entry, fail, next);
        }
        expect(lines.slice(from).filter((l) => !l.ok)).toEqual([]);
      }, 120_000);
  for (const way of VENUE_WAYS)
    it(way, async () => {
      const from = lines.length;
      for (const fail of FAILS) for (const next of VENUE_NEXT) {
        if (way === "a venue's STOP on WhatsApp" && STARTS.includes(next)) continue;
        await oneVenue(way, fail, next);
      }
      expect(lines.slice(from).filter((l) => !l.ok)).toEqual([]);
    }, 120_000);
});
