/**
 * Yes, no, STOP, START, deletion and new accounts in random orders, while the worker runs, stands still, dies or fails,
 * messages are handled late, WhatsApp is down, or nothing can be saved. After every step, before and after the worker's turn: nothing is sent
 * after a no, the app never says "off" while messages go, its two pages agree, and in the end every no has arrived.
 * The same for venues below: one or two on a number, and one that is a person's own number.
 * The start is fixed, so every run is the same (RANDOM_SEED=<n> tries another). The pretend host only; all made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { jobHandlers } from "../../../worker/handlers";
import { enqueue } from "../../../worker/queue";
import { Worker } from "../../../worker/worker";
import { whatsappJobHandlers } from "../jobs";
import { api, hostDown, saveFails, signIn, VENUE_NUMBER_ID, venueWithNumber, waEnv, waNumber, type WaEnv } from "./wa-helpers";

const SEED = Number(process.env.RANDOM_SEED ?? 13);
const PEOPLE = 12;
const STEPS = 7;

let e: WaEnv;
const STARTED = new Date();
beforeAll(async () => {
  e = await waEnv({ WA_DAILY_BUDGET_USD: "1000" });
});
afterAll(async () => {
  await e.admin.sql`delete from public.jobs where kind like 'whatsapp.%'`;
  await e.admin.sql`update public.whatsapp_messages set charge_day = null where created_at >= ${STARTED}`;
  await e.close();
});

/** Small, and the same on every machine. */
function dice(seed: number): <T>(of: readonly T[]) => T {
  let a = seed >>> 0;
  return (of) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return of[Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * of.length)]!;
  };
}

type Account = Awaited<ReturnType<typeof signIn>>;
/** What the person has said, and so what may be sent. Nothing here asks the code. */
interface Who {
  phone: string;
  digits: string;
  hash: string;
  m: Account | null;
  yes: boolean;
  stopped: boolean;
  deleting: boolean;
  story: string[];
}
const WORDS = ["yes", "no", "no", "STOP", "START", "delete", "keep", "gone", "new account", "two noes at one moment"] as const;
const WEATHER = ["runs", "runs", "stands still", "dies", "fails", "messages wait", "messages wait", "WhatsApp is down", "can not save"] as const;
const mayGo = (w: Who) => w.yes && !w.stopped && !w.deleting;

const consent = async (m: Account, granted: boolean) => expect((await api(m, "POST", "/me/consents", { type: "whatsapp_reminders", granted, wordingVersion: "v1", surface: "test" })).status).toBe(201);
const writes = async (w: Who, text: string) => {
  e.inbound.useNumber(e.wa.gateway.phoneNumberId);
  expect((await e.deliver(e.inbound.text(w.digits, text, new Date()))).status).toBe(200);
};

/** Does the word, if it can be said now. */
async function say(w: Who, word: (typeof WORDS)[number]): Promise<boolean> {
  const { m } = w;
  switch (word) {
    case "STOP":
      await writes(w, "STOP");
      w.stopped = true;
      w.yes = false;
      return true;
    case "START":
      await writes(w, "START");
      w.stopped = false;
      w.yes = true;
      return true;
    case "new account":
      if (m) return false;
      w.m = await signIn(e, { phone: w.phone });
      return true;
    default:
  }
  if (!m) return false;
  if (word === "keep") {
    if (!w.deleting) return false;
    expect((await api(m, "DELETE", "/me/account-deletion")).status).toBe(200);
    w.deleting = false;
    return true;
  }
  if (word === "gone") {
    await e.admin.sql`update public.users set deleted_at = now() where id = ${m.userId}`;
    await jobHandlers["system.retention_sweep"]!(e.deps, { id: 0, kind: "system.retention_sweep", payload: {}, attempts: 1, maxAttempts: 3 });
    Object.assign(w, { m: null, yes: false, deleting: false });
    return true;
  }
  if (w.deleting && word !== "delete") return false; // the app of an account that is to be deleted has no such switch
  if (word === "yes") {
    await consent(m, true);
    w.yes = !w.stopped; // a STOP is lifted by START alone, and the page says so
  } else if (word === "no") {
    await consent(m, false);
    w.yes = false;
  } else if (word === "delete") {
    expect((await api(m, "POST", "/me/account-deletion", { confirm: "DELETE" })).status).toBe(202);
    Object.assign(w, { deleting: true, yes: false });
  } else {
    await Promise.all([consent(m, false), writes(w, "STOP")]);
    Object.assign(w, { stopped: true, yes: false });
  }
  return true;
}

const due = () => e.admin.sql`update public.jobs set run_at = now() where kind like 'whatsapp.%' and state = 'queued'`;
async function turn(weather: (typeof WEATHER)[number] | "the pages wait"): Promise<void> {
  const ticks = async (w: Worker, times: number) => {
    for (let i = 0; i < times; i++) {
      await due();
      await w.tick(200);
    }
  };
  if (weather === "runs") await ticks(e.waWorker, 2);
  else if (weather === "messages wait") await ticks(new Worker(e.deps, { "whatsapp.command": whatsappJobHandlers(e.rt)["whatsapp.command"]! }, {}), 2); // as after a failed try: what came in is handled later
  else if (weather === "the pages wait") await ticks(new Worker(e.deps, { "whatsapp.inbound": whatsappJobHandlers(e.rt)["whatsapp.inbound"]! }, {}), 2);
  else if (weather === "WhatsApp is down") await hostDown(e, () => ticks(e.waWorker, 2));
  else if (weather === "can not save") await saveFails(e, () => ticks(e.waWorker, 2));
  else if (weather === "dies") {
    await due();
    for (let i = 0; i < 3; i++) await e.waWorker.claim();
    await e.restart();
    await e.admin.sql`update public.jobs set locked_at = now() - interval '11 minutes' where kind like 'whatsapp.%' and state = 'running'`;
    await e.waWorker.releaseStale();
  } else if (weather === "fails") {
    const broken = async () => {
      throw new Error("the gateway can not be reached");
    };
    await ticks(new Worker(e.deps, Object.fromEntries(Object.keys(whatsappJobHandlers(e.rt)).map((k) => [k, broken])), {}), 10);
  }
}

let n = 0;
/** One plan message with a template and one plain one. How many reach WhatsApp? */
async function probe(w: Who): Promise<number> {
  const before = e.graph.sent.length;
  const o = { purpose: "table", idempotencyKey: `random:${STARTED.getTime()}:${++n}`, essential: true };
  await e.rt.run(async (gw) => {
    await gw.ctx.sender.send(w.hash as never, { type: "template", name: "its_on", vars: ["Made-up Cafe", "Fri 4 Dec", "8pm"], buttonPayloads: ["v1:out:demo"] }, o);
    await gw.ctx.sender.send(w.hash as never, { type: "text", body: "made-up plan news" }, { ...o, idempotencyKey: `${o.idempotencyKey}:plain` });
  });
  return e.graph.sent.length - before;
}
/** What the list of consents and the WhatsApp page say. Null: nobody is signed in to read them. */
async function app(w: Who): Promise<{ list: boolean; page: boolean } | null> {
  if (!w.m || w.deleting) return null;
  const list = (await api(w.m, "GET", "/me/consents")).json.consents as { type: string; granted: boolean }[];
  return { list: list.find((c) => c.type === "whatsapp_reminders")?.granted ?? false, page: (await api(w.m, "GET", "/me/whatsapp")).json.whatsapp.planUpdates as boolean };
}

it(`${PEOPLE} people, ${STEPS} words each, in a random order from a fixed start`, async () => {
  const roll = dice(SEED);
  const who: Who[] = [];
  for (let i = 0; i < PEOPLE; i++) {
    const m = await signIn(e);
    const digits = m.phone!.slice(1);
    who.push({ phone: m.phone!, digits, hash: e.rt.hashOf(digits), m, yes: false, stopped: false, deleting: false, story: [] });
    expect((await api(m, "PUT", "/me/whatsapp", { planUpdates: true, marketing: false, noticeVersion: "app-wa-v1" })).status).toBe(200);
    who[i]!.yes = true;
    await writes(who[i]!, "help");
  }
  e.clock.set(new Date());
  await e.drain();
  const wrong: string[] = [];
  let checks = 0;
  let went = 0;
  const check = async (when: string) => {
    for (const w of who) {
      const says = await app(w);
      const sent = await probe(w);
      checks++;
      went += sent;
      const tell = (what: string) => wrong.push(`${what}, ${when}: ${w.story.join(" > ")}`);
      if (sent && !mayGo(w)) tell("sent after a no");
      if (says && says.list !== says.page) tell("the two pages do not agree");
      if (says && !says.page && sent) tell('a false "off"');
    }
  };
  for (let step = 0; step < STEPS; step++) {
    // A message carries whole seconds: every step in a second of its own.
    await new Promise((r) => setTimeout(r, 1020 - (Date.now() % 1000)));
    await e.admin.sql`delete from public.rate_limits`;
    e.clock.set(new Date());
    const weather = roll(WEATHER);
    for (const w of who) {
      let word = roll(WORDS);
      while (!(await say(w, word))) word = roll(WORDS);
      w.story.push(`${word} (${weather})`);
    }
    await check("before the worker's turn");
    await turn(weather);
    await check("after it");
  }
  for (let i = 0; i < 3; i++) await turn("runs");
  await check("in the end");
  const { consent: log, optOut, vault } = e.rt.gateway!.ctx;
  const holds = (w: Who) => log.has(w.hash as never, "wa_plan_updates") && !optOut.has(w.hash as never) && vault.get(w.hash as never) !== undefined;
  for (const w of who) if (holds(w) && !mayGo(w) && !w.deleting) wrong.push(`a no did not arrive: ${w.story.join(" > ")}`);
  expect(wrong).toEqual([]);
  // The test must be able to see a message: some were sent, to people who had said yes.
  expect(checks).toBe(PEOPLE * (2 * STEPS + 1));
  expect(went).toBeGreaterThan(5);
}, 120_000);

// ---- Venues --------------------------------------------------------------------------------------------------------

interface Room { placeId: string; owner: Account; off: boolean }
/** A number with its venues. `who`: the person whose own number it is, too. */
interface Line { digits: string; hash: string; stopped: boolean; rooms: Room[]; who: Who | null; story: string[] }
const VENUE_WORDS = ["page off", "page off", "page on", "STOP", "START", "START", "START to the people number", "talk", "off, and START, at one moment"] as const;
const OWN_WORDS = [...VENUE_WORDS, "the person's yes", "the person's no", "the account goes"] as const;
const VENUE_WEATHER = [...WEATHER, "the pages wait", "the pages wait"] as const;
const VENUE_SEEDS = [13, 14, 15];

const toUs = async (l: Line, text: string, venueLine: boolean) => {
  e.inbound.useNumber(venueLine ? VENUE_NUMBER_ID : e.wa.gateway.phoneNumberId);
  expect((await e.deliver(e.inbound.text(l.digits, text, new Date()))).status).toBe(200);
};
const optin = (placeId: string) => e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.command", { name: "venue_optin", placeId }, { maxAttempts: 6 }));
async function room(digits: string): Promise<Room> {
  const { placeId } = await venueWithNumber(e);
  const owner = await signIn(e);
  await e.admin.sql`insert into public.venue_messaging_optins (place_id, channel, whatsapp_number, opted_in_at, how, evidence_ref, phone_hash, recorded_by)
    values (${placeId}, 'whatsapp', ${`+${digits}`}, now() - interval '1 hour', 'recorded_call', ${`demo:${placeId}`}, ${e.rt.hashOf(digits)}, 'staff:demo')`;
  await e.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${placeId}, ${owner.userId}, 'owner')`;
  await optin(placeId);
  return { placeId, owner, off: false };
}
const pageOff = async (r: Room) => expect((await api(r.owner, "DELETE", `/venues/${r.placeId}/whatsapp`)).status).toBe(200);
const pageSays = async (r: Room) => (await api(r.owner, "GET", `/venues/${r.placeId}/whatsapp`)).json.whatsapp.state as string;

/** Does the word, if it can be said now. `r`: the venue whose page it is. */
async function venueSays(l: Line, r: Room, word: (typeof OWN_WORDS)[number]): Promise<boolean> {
  const person = l.who?.m;
  switch (word) {
    case "page off":
      await pageOff(r);
      r.off = true;
      return true;
    case "page on":
      if (l.stopped) return false; // the page says that only a START does it
      // What the page writes for a yes (routes.ts, putVenueWhatsapp), with terms that are not final yet.
      await e.admin.sql`update public.venue_messaging_optins set opted_out_at = null, off_reason = null, opted_in_at = now(), evidence_ref = ${`again:${++n}`} where place_id = ${r.placeId}`;
      await optin(r.placeId);
      r.off = false;
      return true;
    case "STOP":
      await toUs(l, "STOP", true);
      l.stopped = true;
      return true;
    case "START":
    case "START to the people number":
      await toUs(l, "START", word === "START");
      l.stopped = false;
      return true;
    case "off, and START, at one moment":
      await Promise.all([pageOff(r), toUs(l, "START", true)]);
      r.off = true;
      l.stopped = false;
      return true;
    case "talk":
      await toUs(l, "we have a table at 9", true);
      return true;
    default:
  }
  if (!person) return false;
  if (word === "the account goes") {
    await e.admin.sql`update public.users set deleted_at = now() where id = ${person.userId}`;
    await jobHandlers["system.retention_sweep"]!(e.deps, { id: 0, kind: "system.retention_sweep", payload: {}, attempts: 1, maxAttempts: 3 });
    l.who!.m = null;
  } else await consent(person, word === "the person's yes");
  return true;
}

/** The organiser asks this venue for a table. How many messages reach its number? At night one that waits for the morning counts too. */
async function request(l: Line, r: Room): Promise<number> {
  const before = e.graph.to(l.digits).length;
  const asked = await e.rt.run((gw) => {
    const now = gw.ctx.clock.now();
    const slot = new Date(now.getTime() + 30 * 3_600_000);
    return gw.requestBooking({
      bookingId: randomUUID(), planId: randomUUID(), venueId: r.placeId, placeName: "Made-up Cafe", partySize: 3, slot, windowStart: slot, windowEnd: slot,
      guestFirstName: "Wanjiru", organiserRef: "demo", approvedAt: now,
    });
  });
  return e.graph.to(l.digits).length - before + (asked.route === "queued" && asked.sendAt > e.clock.now() ? 1 : 0);
}

// The gateway's clock at noon: ahead of the database's in the morning, behind it later. And the true time.
for (const seed of process.env.RANDOM_SEED ? [SEED] : VENUE_SEEDS) for (const clock of ["noon", "the true time"] as const)
  it(`venues, one or two on a number and on a person's own, ${STEPS} words each, in a random order (start ${seed}, ${clock})`, async () => {
    const roll = dice(seed);
    const lines: Line[] = [];
    for (const [rooms, own] of [[1, false], [1, true], [2, false], [2, false], [2, true]] as const) {
      const m = own ? await signIn(e) : null;
      const digits = m ? m.phone!.slice(1) : waNumber();
      const hash = e.rt.hashOf(digits);
      const l: Line = { digits, hash, stopped: false, rooms: [], who: m ? { phone: m.phone!, digits, hash, m, yes: true, stopped: false, deleting: false, story: [] } : null, story: [] };
      if (m) expect((await api(m, "PUT", "/me/whatsapp", { planUpdates: true, marketing: false, noticeVersion: "app-wa-v1" })).status).toBe(200);
      for (let i = 0; i < rooms; i++) l.rooms.push(await room(digits));
      lines.push(l);
    }
    const setClock = () => e.clock.set(clock === "noon" ? new Date(`${new Date().toISOString().slice(0, 10)}T09:00:00Z`) : new Date());
    setClock();
    await e.drain();
    const wrong: string[] = [];
    let went = 0;
    const check = async (when: string, end = false) => {
      for (const l of lines) for (const [i, r] of l.rooms.entries()) {
        const says = await pageSays(r);
        const sent = await request(l, r);
        went += sent;
        const tell = (what: string) => wrong.push(`${what}, venue ${i + 1} of ${l.rooms.length}${l.who ? ", a person's own number" : ""}, ${when}: ${l.story.join(" > ")}`);
        if (sent && (l.stopped || r.off)) tell("sent after a no");
        if (sent && says !== "on") tell('a false "off"');
        if (says === "on" && (l.stopped || r.off)) tell('the page says "on" after a no');
        if (end && says === "on" && !sent) tell('the page says "on", and nothing goes');
        if (end && r.off && e.rt.gateway!.venueState(r.placeId)?.optedIn) tell("a no did not arrive");
      }
    };
    for (let step = 0; step < STEPS; step++) {
      await new Promise((r) => setTimeout(r, 1020 - (Date.now() % 1000)));
      await e.admin.sql`delete from public.rate_limits`;
      setClock();
      const weather = roll(VENUE_WEATHER);
      for (const l of lines) {
        let [r, word] = [roll(l.rooms), roll(OWN_WORDS)];
        while (!(await venueSays(l, r, word))) [r, word] = [roll(l.rooms), roll(OWN_WORDS)];
        l.story.push(`${word}${/page|off/.test(word) ? ` ${l.rooms.indexOf(r) + 1}` : ""} (${weather})`);
      }
      await check("before the worker's turn");
      await turn(weather);
      await check("after it");
    }
    for (let i = 0; i < 3; i++) await turn("runs");
    await e.restart(); // what is not saved is gone
    setClock();
    await check("in the end", true);
    expect(wrong).toEqual([]);
    expect(went).toBeGreaterThan(5);
  }, 120_000);
