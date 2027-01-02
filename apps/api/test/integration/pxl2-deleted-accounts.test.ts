/**
 * pxL2: when an account is deleted, its name and its notes go everywhere they were promised to go. Through the real
 * routes, the worker's own jobs and the nightly clean-up. First one case at a time, then more than 400 made-up
 * accounts in every order, with a backup restored on the way by the repository's own deletion list.
 * All people, places and words are made up; the venues are demo venues with a script.
 */
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../src/app";
import { makeDeps } from "../../src/deps";
import { connect } from "../../src/lib/db";
import { NEW_NAME_LINE } from "../../src/modules/bookings/handoff";
import { OVER } from "../../src/modules/bookings/agent/handover";
import { ORGANISER_GONE_JOB } from "../../src/modules/plans/organiser-gone";
import { jobHandlers } from "../../src/worker/handlers";
import { Worker } from "../../src/worker/worker";
import { nairobi, signIn, TEST_DB_URL, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { call, ok, type Person } from "../contract/bookings-self-helpers";

let env: TestEnv;
let started: Date;
/** What other files left in the shared database: their accounts and plans, and the rows that hang on those. Read before this file makes its first account. */
let leftByOthers: Set<string>;
beforeAll(async () => {
  env = await testEnv();
  started = (await env.admin.sql<{ now: Date }[]>`select now() as now`)[0]!.now;
  leftByOthers = new Set((await env.admin.sql<{ id: string }[]>`
    select id from public.users union all select id from public.plans union all select id from public.bookings
    union all select id from public.booking_desk_requests union all select id from public.user_approvals`).map((r) => r.id));
});
/**
 * A row is another file's only when it was there first, everybody and every plan it names was there first too, and
 * it holds no word of ours. Any other row is looked at, wherever it stands.
 */
const ofAnotherFile = (ids: (string | null)[], words: (string | null)[]) =>
  ids.every((id) => id === null || leftByOthers.has(id)) && !words.some((w) => w !== null && /zq[nt][0-9a-f]{10}/i.test(w));
afterAll(async () => {
  // The files share a database: jobs left here would stand before the ones another file waits for, and a timer left
  // here becomes such a job when its time comes. Files run one by one, so all of these since the start are ours.
  // (Two runs on one database at one time would take each other's.)
  await env.admin.sql`delete from public.job_timers where fired_at is null and created_at >= ${started}`;
  await env.admin.sql`delete from public.jobs where state = 'queued' and (kind like 'booking.%' or kind like 'plan.%') and created_at >= ${started}`;
  await env.close();
});
beforeEach(async () => {
  await env.admin.sql`delete from public.rate_limits`;
  daytime();
});
afterEach(() => {
  vi.useRealTimers();
});

/** The agent sends from 09:00 to 21:00 Nairobi only: moves `Date` back into the day, or to 07:00 (`early`). */
function daytime(early = false) {
  vi.useRealTimers(); // first: a clock that was moved already would be moved again
  const real = new Date();
  const hour = (real.getUTCHours() + 3) % 24;
  const isDay = hour >= 10 && hour < 19;
  if (!early && isDay) return;
  // Hours back to noon. The early morning is that of the same day, so the clock never runs past anybody's sign-in.
  const noon = isDay ? hour - 12 : (hour + 12) % 24;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(real.getTime() - (early ? noon + 5 : noon) * 3600_000) });
}

const sql = () => env.admin.sql;
const base = (planId: string) => `/plans/${planId}/tilly-booking`;

/** A made-up person with a name and a note nobody else has: a search for either finds only theirs. */
type Who = Person & { name: string; note: string };
async function person(name?: string): Promise<Who> {
  const id = randomBytes(5).toString("hex");
  const p = Object.assign(await signIn(env), { name: name ?? `Zqn${id}`, note: `zqt${id}` });
  await sql()`update public.users set first_name = ${p.name} where id = ${p.userId}`;
  return p;
}

type Script = "confirms" | "silent" | "counter";
async function venue(script: Script): Promise<string> {
  const [p] = await sql()<{ id: string }[]>`
    insert into public.places (name, category, location, city_id, listing_status, price_per_head_minor, currency, booking_method)
    values (${`Test Terrace ${randomUUID().slice(0, 6)} (demo)`}, 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography,
            ${await nairobi(env)}, 'live', 180000, 'KES', 'whatsapp') returning id`;
  await sql()`insert into public.demo_venues (place_id, script, added_by) values (${p!.id}, ${script}, 'script')`;
  return p!.id;
}

interface Plan { id: string; people: Who[]; placeId: string; slot: string }
/** `sameName`: for each person, the place in the list of an earlier one whose first name they share. */
async function planOf(n: number, script: Script, sameName: Record<number, number> = {}): Promise<Plan> {
  const people: Who[] = [];
  for (let i = 0; i < n; i++) people.push(await person(people[sameName[i] ?? -1]?.name));
  const t = tomorrowEvening();
  const { plan } = await people[0]!.client.call("createPlan", { body: { occasion: "dinner", ...t } });
  for (const p of people.slice(1)) await p.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  await sql()`update public.plans set status = 'locked' where id = ${plan.id}`;
  return { id: plan.id, people, placeId: await venue(script), slot: t.proposedWindow.start };
}

const draft = async (p: Plan, who: Who, tableName = who.name) =>
  (await ok(who, "POST", base(p.id), { placeId: p.placeId, slot: p.slot, partySize: 4, tableName, notes: who.note }, 201)).booking;
const tap = async (who: Who, action: string, id: string, details: unknown): Promise<string> =>
  (await ok(who, "POST", "/approvals", { action, targetTable: "bookings", targetId: id, details }, 201)).approval.id;
const get = async (p: Plan, who: Who) => (await ok(who, "GET", base(p.id))).booking;
const send = async (p: Plan, who: Who, b: { id: string; approvalDetails: { booking_send: unknown } }) =>
  ok(who, "POST", `${base(p.id)}/${b.id}/send`, { approvalId: await tap(who, "booking_send", b.id, b.approvalDetails.booking_send) });
/**
 * What the demo venues answer, all of it. The agent's own timers do not run: when `daytime` moves the app's clock
 * back, and not the database's, they are due the moment they are set, and the request would end before the answer.
 */
async function venuesAnswer(): Promise<void> {
  for (let i = 0; i < 60; i++) {
    await sql()`update public.job_timers set due_at = now() + interval '1 day' where kind = 'booking_agent' and fired_at is null and due_at < now() + interval '1 hour'`;
    const due = await sql()`update public.job_timers set due_at = now() - interval '1 second' where kind = 'demo_venue_delivery' and fired_at is null returning id`;
    if (!due.length) return;
    const worker = new Worker(env.deps);
    // These jobs go first: the tick takes 50, and other files' jobs may be waiting.
    await worker.sweepTimers();
    await sql()`update public.jobs set priority = 0 where state = 'queued' and kind = 'booking.demo_delivery'`;
    await worker.tick();
  }
  throw new Error("the venues did not finish");
}
/** The venue never got these requests: its side reports that they failed, which no script of a demo venue does. */
async function failsOnTheWay(ids: string[]): Promise<void> {
  await sql()`delete from public.job_timers t where t.target_id = any(${ids}::uuid[]) and t.kind = 'demo_venue_delivery' and t.fired_at is null
               and t.id <> (select min(o.id::text)::uuid from public.job_timers o where o.target_id = t.target_id and o.kind = t.kind and o.fired_at is null and o.payload #>> '{delivery,kind}' = 'status')`;
  await sql()`update public.job_timers set payload = jsonb_set(payload, '{delivery,status}', '"failed"') where target_id = any(${ids}::uuid[]) and kind = 'demo_venue_delivery' and fired_at is null`;
}
/** The desk, by the console's own actions. */
let deskId = "";
async function desk(): Promise<string> {
  const [here] = await sql()`select 1 from public.users where id = ${deskId || null}::uuid`;
  if (!here) {
    deskId = (await signIn(env)).userId;
    await sql()`insert into public.staff_roles (user_id, role) values (${deskId}, 'ops')`;
  }
  return deskId;
}
const versionOf = async (id: string) => (await sql()<{ v: number }[]>`select state_version as v from public.bookings where id = ${id}`)[0]!.v;
const deskTakes = async (id: string) => sql()`select private.admin_booking_take_over(${await desk()}, ${id}, ${await versionOf(id)})`;
const deskSays = async (id: string, outcome: "confirm" | "decline") => sql()`select private.admin_booking_resolve(${await desk()}, ${id}, ${outcome}, ${await versionOf(id)},
  case when ${outcome} = 'confirm' then (select requested_slot from public.bookings where id = ${id}) end, 'Rang the venue (made up)')`;
const leave = (p: Plan, who: Who) => who.client.call("removeMember", { params: { planId: p.id, userId: who.userId } });
const job = (kind: string) => jobHandlers[kind]!(env.deps, { id: 0, kind, payload: {}, attempts: 1, maxAttempts: 3 });
const atOnce = () => job(ORGANISER_GONE_JOB);
const nightly = async () => ((await job("system.retention_sweep")) as { report: Record<string, string> }).report;
const asksDeletion = async (who: Who) => expect((await who.raw("POST", "/me/account-deletion", { confirm: "DELETE", keepTakes: false })).status).toBe(202);
const due = (ids: string[]) => sql()`update public.users set deleted_at = now() - interval '1 minute' where id = any(${ids}::uuid[]) and deleted_at is not null`;
const goes = async (who: Who) => {
  await due([who.userId]);
  expect((await nightly())["users.deleted"]).toBe(1);
};
interface Row { tableName: string | null; notes: string | null; memoryName: string | null; memoryNotes: string | null; by: string | null; state: string }
const row = async (id: string) => (await sql()<Row[]>`
  select table_name, notes, agent_memory #>> '{details,tableName}' as memory_name, agent_memory #>> '{details,notes}' as memory_notes, name_by as "by", state
    from public.bookings where id = ${id}`)[0]!;
const under = (who: Who, notes: string | null = null) => ({ tableName: who.name, memoryName: who.name, notes, memoryNotes: notes, by: who.userId });

const STEP_FILE = resolve(fileURLToPath(import.meta.url), "../../../../../supabase/migrations/20261224091000_pxl2_01_approvals_of_deleted_accounts.sql");
const DB_CONTAINER = process.env.SUPABASE_DB_CONTAINER ?? "supabase_db_tonightly";
/** Puts the step in, as a deployment does: the file itself. */
const putStepIn = (database: string) =>
  execFileSync("docker", ["exec", "-i", DB_CONTAINER, "psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", database], { input: readFileSync(STEP_FILE), stdio: "pipe" });
/** The booking as one from before the step, where nothing says whose name it is; and then the step works that out. */
async function fromBeforeStep(id: string): Promise<void> {
  await sql()`update public.bookings set name_by = null where id = ${id}`;
  await sql()`select private.name_older_bookings()`;
}
/** They change their first name. */
async function renames(who: Who, name = `Zqn${randomBytes(5).toString("hex")}`): Promise<void> {
  await sql()`update public.users set first_name = ${name} where id = ${who.userId}`;
  who.name = name;
}
const nameTold = (p: Plan, who: Who, id: string) => ok(who, "POST", `/plans/${p.id}/bookings/${id}/name-told`);

/** Every made-up word of ours in every table of the database, with the tables that hold it. */
async function wordsHeld(): Promise<Map<string, string[]>> {
  const tables = await sql()<{ t: string }[]>`
    select format('%I.%I', n.nspname, c.relname) as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind in ('r', 'p') and n.nspname in ('public', 'private', 'pseudo', 'auth', 'ranking', 'wh_export')`;
  const found = new Map<string, string[]>();
  const all = tables.map(({ t }) => `select distinct '${t}' as t, lower(m[1]) as w from ${t} x, regexp_matches(x::text, '(zq[nt][0-9a-f]{10})', 'gi') m`).join(" union all ");
  for (const { t, w } of await sql().unsafe<{ t: string; w: string }[]>(all)) found.set(w, [...(found.get(w) ?? []), t]);
  return found;
}
const heldOf = async (who: Who) => {
  const all = await wordsHeld();
  return [...new Set([who.name.toLowerCase(), who.note].flatMap((w) => all.get(w) ?? []))];
};

describe("the organiser deletes their account and somebody else takes the plan over", () => {
  it("a request not sent yet: it is under the new name with no note, and the new organiser is told before they send", async () => {
    const p = await planOf(2, "silent");
    const [a, b] = p.people as [Who, Who];
    const d = await draft(p, a);
    expect(d.handoff).toBeNull();
    await tap(a, "booking_send", d.id, d.approvalDetails.booking_send);
    await asksDeletion(a);
    await atOnce();
    expect(await row(d.id)).toMatchObject(under(b));
    const mine = await get(p, b);
    expect(mine.handoff).toEqual({ withDesk: false, line: NEW_NAME_LINE, nameChange: null, newName: true });
    expect(NEW_NAME_LINE).toBe("Your name is on this now. Add a note if the place should know something.");
    expect(mine.status.actions).toContain("send");
    expect(mine.approvalDetails.booking_send).toMatchObject({ tableName: b.name, notes: null });
    // The page that lists the plan's booking says the same.
    expect((await ok(b, "GET", `/plans/${p.id}/bookings`)).booking.handoff).toMatchObject({ line: NEW_NAME_LINE, newName: true });
    await send(p, b, mine);
    expect((await get(p, b)).handoff?.newName).toBeUndefined();

    // The one who asked had tapped and never sent: that approval is open, and stays as shown until its time is over.
    await goes(a);
    expect(await heldOf(a)).toEqual(["public.user_approvals"]);
    await runOut([a.userId]);
    await nightly();
    expect(await heldOf(a)).toEqual([]);
  });

  it("a request the venue has: the approval of its other time holds the new organiser's name", async () => {
    const p = await planOf(2, "counter");
    const [a, b] = p.people as [Who, Who];
    const d = await draft(p, a);
    await send(p, a, d);
    await venuesAnswer();
    await asksDeletion(a);
    await atOnce();
    expect(await row(d.id)).toMatchObject({ ...under(b), state: "counter_offered" });
    const mine = await get(p, b);
    // The venue still has the old name: that is what they are told here.
    expect(mine.handoff.nameChange.name).toBe(b.name);
    expect(mine.approvalDetails.counter_accept.tableName).toBe(b.name);
    const approvalId = await tap(b, "counter_accept", d.id, mine.approvalDetails.counter_accept);
    await ok(b, "POST", `${base(p.id)}/${d.id}/counter`, { accept: true, approvalId });
    await goes(a);
    expect(await heldOf(a)).toEqual([]);
    expect(await row(d.id)).toMatchObject(under(b));
  });

  it("a request that waits for the morning goes out under the new name; the line shows until then", async () => {
    const p = await planOf(2, "silent");
    const [a, b] = p.people as [Who, Who];
    daytime(true);
    const d = await draft(p, a);
    await send(p, a, d);
    expect((await row(d.id)).state).toBe("approved");
    await asksDeletion(a);
    await atOnce();
    expect(await row(d.id)).toMatchObject(under(b));
    expect((await get(p, b)).handoff).toMatchObject({ line: NEW_NAME_LINE, newName: true });
  });

  it("without a deletion nothing changes: the note stays, a name at the venue stays until it is told, and no line shows", async () => {
    const p = await planOf(2, "silent");
    const [a, b] = p.people as [Who, Who];
    const d = await draft(p, a);
    await leave(p, a);
    expect(await row(d.id)).toMatchObject(under(b, a.note));
    expect((await get(p, b)).handoff).toBeNull();

    const q = await planOf(2, "silent");
    const e = await draft(q, q.people[0]!);
    await send(q, q.people[0]!, e);
    await leave(q, q.people[0]!);
    expect(await row(e.id)).toMatchObject(under(q.people[0]!, q.people[0]!.note));
  });

  it("they left first and delete later: what is still open loses their words, and what the other approves then has none", async () => {
    const p = await planOf(2, "counter");
    const [a, b] = p.people as [Who, Who];
    const d = await draft(p, a);
    await send(p, a, d);
    await leave(p, a);
    await venuesAnswer();
    expect(await row(d.id)).toMatchObject(under(a, a.note));
    await asksDeletion(a);
    await atOnce();
    expect(await row(d.id)).toMatchObject(under(b));
    const mine = await get(p, b);
    await tap(b, "counter_accept", d.id, mine.approvalDetails.counter_accept);
    await goes(a);
    expect(await heldOf(a)).toEqual([]);
    const before = await row(d.id);
    await nightly();
    expect(await row(d.id)).toEqual(before);
  });

  it("the new organiser deletes their account too: their name goes from the booking the first one asked for", async () => {
    const p = await planOf(3, "confirms");
    const [a, b, c] = p.people as [Who, Who, Who];
    const d = await draft(p, a);
    await send(p, a, d);
    await venuesAnswer();
    await leave(p, a);
    await ok(b, "POST", `/plans/${p.id}/bookings/${d.id}/name-told`);
    expect(await row(d.id)).toMatchObject({ ...under(b, a.note), state: "confirmed" });
    await leave(p, b);
    await asksDeletion(b);
    await goes(b);
    expect(await heldOf(b)).toEqual([]);
    expect(await row(d.id)).toMatchObject(under(c, a.note)); // the first one is still there: their note is theirs
  });

  it("nobody is left: the name of the last organiser goes with them", async () => {
    const p = await planOf(2, "confirms");
    const [a, b] = p.people as [Who, Who];
    const d = await draft(p, a);
    await send(p, a, d);
    await venuesAnswer();
    await leave(p, a);
    await ok(b, "POST", `/plans/${p.id}/bookings/${d.id}/name-told`);
    await asksDeletion(b);
    await goes(b);
    expect(await heldOf(b)).toEqual([]);
    expect((await row(d.id)).notes).toBe(a.note);
  });

  it("an account that asked the desk for a table is deleted when its time has come, with its note", async () => {
    const p = await planOf(2, "silent");
    const a = p.people[0]!;
    const { json } = await call(a, "POST", `/plans/${p.id}/desk-requests`, { kind: "hold", placeId: p.placeId, slot: p.slot, partySize: 4, note: a.note });
    await asksDeletion(a);
    await goes(a);
    expect(await heldOf(a)).toEqual([]);
    const [r] = await sql()`select asked_by, note, status, party_size from public.booking_desk_requests where id = ${json.deskRequest.id}`;
    expect(r).toEqual({ askedBy: null, note: null, status: "dropped", partySize: 4 });
  });
});

/** Bookings from before the step do not say whose name they hold. The step works it out from what is on record. */
describe("a booking from before the step", () => {
  it("two people share a first name: the one who did not book deletes, the other keeps their name until they delete too", async () => {
    const p = await planOf(3, "confirms", { 1: 0 });
    const [a, b] = p.people as [Who, Who, Who];
    const d = await draft(p, a);
    await send(p, a, d);
    await venuesAnswer();
    await fromBeforeStep(d.id);
    await asksDeletion(b);
    await atOnce();
    await due([b.userId]);
    expect(await nightly()).toMatchObject({ "users.deleted": 1, "bookings.names_left": 0 });
    expect(await row(d.id)).toMatchObject({ ...under(a, a.note), state: "confirmed" });
    await asksDeletion(a);
    await due([a.userId]);
    expect(await nightly()).toMatchObject({ "users.deleted": 1, "bookings.names_left": 0 });
    expect(await heldOf(a)).toEqual([]);
  });

  it("...also when the one who booked deletes and the organiser has that first name", async () => {
    const p = await planOf(3, "confirms", { 1: 0 });
    const [a, b, c] = p.people as [Who, Who, Who];
    const d = await draft(p, a);
    await send(p, a, d);
    await venuesAnswer();
    await leave(p, a);
    await ok(b, "POST", `/plans/${p.id}/bookings/${d.id}/name-told`);
    await fromBeforeStep(d.id);
    await asksDeletion(a);
    await atOnce();
    await goes(a);
    expect(await row(d.id)).toMatchObject({ ...under(b), state: "confirmed" });
    // Then they hand it on and delete as well: nobody else can have put it there.
    await leave(p, b);
    await asksDeletion(b);
    await atOnce();
    expect(await row(d.id)).toMatchObject(under(c));
    await goes(b);
    expect(await heldOf(b)).toEqual([]);
  });

  it("somebody told the venue, left without approving anything, and deletes: the next approval does not hold their name", async () => {
    const p = await planOf(3, "counter");
    const [a, b, c] = p.people as [Who, Who, Who];
    const d = await draft(p, a);
    await send(p, a, d);
    await leave(p, a);
    await ok(b, "POST", `/plans/${p.id}/bookings/${d.id}/name-told`);
    await leave(p, b);
    await venuesAnswer();
    await fromBeforeStep(d.id);
    expect(await row(d.id)).toMatchObject({ tableName: b.name, by: b.userId, state: "counter_offered" });
    await asksDeletion(b);
    await atOnce();
    const mine = await get(p, c);
    expect(mine.approvalDetails.counter_accept.tableName).toBe(c.name);
    await tap(c, "counter_accept", d.id, mine.approvalDetails.counter_accept);
    await goes(b);
    expect(await heldOf(b)).toEqual([]);
    expect(await row(d.id)).toMatchObject(under(c, a.note));
  });

  it("...and once the table is over, or nobody opened it in between, their name goes with the account", async () => {
    const p = await planOf(3, "confirms");
    const [a, b] = p.people as [Who, Who, Who];
    const d = await draft(p, a);
    await send(p, a, d);
    await venuesAnswer();
    await leave(p, a);
    await ok(b, "POST", `/plans/${p.id}/bookings/${d.id}/name-told`);
    await leave(p, b);
    await sql()`update public.bookings set state = 'completed' where id = ${d.id}`;
    await fromBeforeStep(d.id);
    await asksDeletion(b);
    await goes(b);
    expect(await heldOf(b)).toEqual([]);
    expect((await row(d.id)).notes).toBe(a.note);
  });
});

describe("a booking from before the step, and a first name that is not what it was", () => {
  /** A booked and sent it, and the venue said yes. */
  async function booked(script: Script, same: Record<number, number> = {}, typed?: (p: Plan) => string) {
    const p = await planOf(3, script, same);
    const [a, b, c] = p.people as [Who, Who, Who];
    const d = await draft(p, a, typed?.(p));
    await send(p, a, d);
    await venuesAnswer();
    return { p, a, b, c, id: d.id as string };
  }
  const deleted = async (who: Who) => {
    await asksDeletion(who);
    await atOnce();
    await goes(who);
  };

  it("who booked changed theirs, and a member who has it is deleted: the table keeps its name", async () => {
    const { a, b, c, id } = await booked("confirms", { 1: 0 });
    const was = a.name;
    await renames(a);
    await fromBeforeStep(id);
    await deleted(b);
    expect(await row(id)).toMatchObject({ tableName: was, memoryName: was, by: a.userId, state: "confirmed" });
    await deleted(a);
    expect(await row(id)).toMatchObject(under(c)); // who runs the plan now
    expect(await heldOf(Object.assign({}, a, { name: was }))).toEqual([]);
  });

  it("who booked typed another name, a member's: that member is deleted, and the table keeps its name", async () => {
    const { a, b, id } = await booked("confirms", {}, (p) => p.people[1]!.name);
    await fromBeforeStep(id);
    await deleted(b);
    expect(await row(id)).toMatchObject({ tableName: b.name, by: a.userId });
  });

  it("the new organiser told the venue and changed theirs; who booked is deleted: the table keeps its name", async () => {
    const { p, a, b, id } = await booked("confirms");
    await leave(p, a);
    await nameTold(p, b, id);
    const was = b.name;
    await renames(b);
    await fromBeforeStep(id);
    await deleted(a);
    expect(await row(id)).toMatchObject({ tableName: was, by: b.userId, notes: null });
  });

  it("three have it, one told the venue: it goes with that one, whatever the others are called now", async () => {
    const { p, a, b, c, id } = await booked("confirms", { 1: 0, 2: 0 });
    const was = b.name;
    await leave(p, a);
    await nameTold(p, b, id);
    await fromBeforeStep(id);
    await deleted(a);
    expect(await row(id)).toMatchObject({ tableName: was, by: b.userId });
    await renames(b);
    await renames(c);
    await deleted(b);
    expect(await row(id)).toMatchObject(under(c));
    await deleted(c);
    expect((await row(id)).tableName).toBeNull();
    expect(await heldOf(Object.assign({}, b, { name: was }))).toEqual([]);
  });

  it("a request never sent, everybody left and the plan is off: the name is gone when the step is put in", async () => {
    const p = await planOf(2, "silent");
    const [a, b] = p.people as [Who, Who];
    const d = await draft(p, a);
    await leave(p, a);
    await leave(p, b);
    expect(await row(d.id)).toMatchObject({ tableName: b.name, state: "withdrawn" });
    await fromBeforeStep(d.id);
    expect(await row(d.id)).toMatchObject({ tableName: null, memoryName: "", by: null, notes: a.note });
    await deleted(b);
    expect(await heldOf(b)).toEqual([]);
  });

  it("they told the venue, changed theirs, left and are deleted while its other time is open: nobody approves their old name", async () => {
    const p = await planOf(3, "counter");
    const [a, b, c] = p.people as [Who, Who, Who];
    const d = await draft(p, a);
    await send(p, a, d);
    await leave(p, a);
    await nameTold(p, b, d.id);
    await venuesAnswer();
    const was = b.name;
    await renames(b);
    await leave(p, b);
    await fromBeforeStep(d.id);
    await asksDeletion(b);
    await atOnce();
    const mine = await get(p, c);
    expect(mine.approvalDetails.counter_accept.tableName).toBe(c.name);
    await tap(c, "counter_accept", d.id, mine.approvalDetails.counter_accept);
    await goes(b);
    expect(await heldOf(Object.assign({}, b, { name: was }))).toEqual([]);
  });

  it("nothing on record tells whose it is: an open request keeps it while one of them stays, and then goes under the organiser's", async () => {
    const p = await planOf(3, "silent");
    const [a, b, c] = p.people as [Who, Who, Who];
    const d = await draft(p, a);
    await send(p, a, d);
    await leave(p, a);
    await failsOnTheWay([d.id]);
    await venuesAnswer();
    expect((await row(d.id)).state).toBe("send_failed");
    // So long ago that what people were told of the hand-over is not kept any more: it may have come after the failure.
    await sql()`update public.bookings set created_at = now() - interval '91 days' where id = ${d.id}`;
    await sql()`delete from public.notifications where payload ->> 'planId' = ${p.id}`;
    await fromBeforeStep(d.id);
    const could = async () => ((await sql()<{ c: string[] | null }[]>`select name_could_be as c from public.bookings where id = ${d.id}`)[0]!.c ?? null)?.slice().sort();
    expect(await could()).toEqual([a.userId, b.userId, c.userId].sort());
    await asksDeletion(a);
    await atOnce();
    expect(await row(d.id)).toMatchObject({ tableName: a.name, by: null, notes: null });
    await due([a.userId]);
    expect(await nightly()).toMatchObject({ "users.deleted": 1, "bookings.names_left": 1 });
    expect(await could()).toEqual([b.userId, c.userId].sort());
    await sql()`update public.users set deleted_at = now() + interval '5 days' where id = ${c.userId}`;
    await asksDeletion(b);
    await atOnce();
    await due([b.userId, c.userId]);
    await nightly();
    expect((await row(d.id)).tableName).toBeNull();
    expect(await heldOf(a)).toEqual([]);
  });
});

/** Each of these is made by the real routes and the desk's own actions, and then taken back to before the step. */
describe("a booking from before the step, and whose name it holds goes by when things happened", () => {
  const deleted = async (who: Who) => {
    await asksDeletion(who);
    await atOnce();
    await goes(who);
  };
  /** Tapped at 07:00: it waits for the morning, so the venue has not got it. */
  async function waits(p: Plan, who: Who, id?: string): Promise<string> {
    daytime(true);
    const b = id ? await get(p, who) : await draft(p, who);
    await send(p, who, b);
    expect((await row(b.id)).state).toBe("approved");
    return b.id;
  }
  /** The name is this person's: it stays when the others are deleted, and goes with them. */
  async function isOf(id: string, who: Who, others: Who[]): Promise<void> {
    await fromBeforeStep(id);
    expect(await row(id)).toMatchObject({ tableName: who.name, memoryName: who.name, by: who.userId });
    for (const o of others) await deleted(o);
    expect(await row(id)).toMatchObject({ tableName: who.name, memoryName: who.name, by: who.userId });
    await deleted(who);
    expect(await heldOf(who)).toEqual([]);
  }

  it("the desk settled it and the agent never sent it: who asked keeps their name", async () => {
    const p = await planOf(3, "silent");
    const [a, b, c] = p.people as [Who, Who, Who];
    const id = await waits(p, a);
    await deskTakes(id);
    await deskSays(id, "decline");
    await isOf(id, a, [b, c]);
  });

  it("handed on, then the desk took it, then handed on again: it is of who organised in between", async () => {
    const p = await planOf(3, "silent");
    const [a, b, c] = p.people as [Who, Who, Who];
    const id = await waits(p, a);
    await leave(p, a);
    await deskTakes(id);
    await leave(p, b);
    await deskSays(id, "confirm");
    await isOf(id, b, [a, c]);
  });

  it("handed on as a draft and tapped by the next one, and the desk settled it: it is of who tapped", async () => {
    const p = await planOf(3, "silent");
    const [a, b, c] = p.people as [Who, Who, Who];
    const d = await draft(p, a);
    await leave(p, a);
    const id = await waits(p, b, d.id);
    await deskTakes(id);
    await deskSays(id, "decline");
    await isOf(id, b, [a, c]);
  });

  it("it failed on the way, was handed on, called off and handed on again: it is of who organised when it was called off", async () => {
    const p = await planOf(3, "silent");
    const [a, b, c] = p.people as [Who, Who, Who];
    const d = await draft(p, a);
    await send(p, a, d);
    await failsOnTheWay([d.id]);
    await venuesAnswer();
    await leave(p, a);
    await sql()`update public.bookings set state = 'withdrawn', agent_memory = jsonb_set(agent_memory, '{state}', '"withdrawn"') where id = ${d.id}`;
    await sql()`insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause) values (${d.id}, ${p.id}, 'send_failed', 'withdrawn', 'user')`;
    await leave(p, b);
    await isOf(d.id, b, [a, c]);
  });

  it("handed on while the venue could still have it, and then it failed: it is of who sent it", async () => {
    const p = await planOf(3, "silent");
    const [a, b, c] = p.people as [Who, Who, Who];
    const d = await draft(p, a);
    await send(p, a, d);
    await leave(p, a);
    await failsOnTheWay([d.id]);
    await venuesAnswer();
    await deskTakes(d.id);
    await deskSays(d.id, "decline");
    await isOf(d.id, a, [b, c]);
  });

  it("who asked was deleted before the step, after it was over: the name that took the place is of who organises still", async () => {
    const p = await planOf(3, "silent");
    const [a, b, c] = p.people as [Who, Who, Who];
    const d = await draft(p, a);
    await send(p, a, d);
    await leave(p, a);
    await deskTakes(d.id);
    await deskSays(d.id, "decline");
    await deleted(a);
    // What the deletion of that day did besides: the name of who organises took the place of theirs.
    await sql()`update public.bookings set table_name = ${b.name}, agent_memory = jsonb_set(agent_memory, '{details,tableName}', to_jsonb(${b.name}::text)) where id = ${d.id}`;
    await isOf(d.id, b, [c]);
  });
});

it("the line about the new name does not stand over an earlier first name of the organiser's own", async () => {
  const p = await planOf(2, "silent");
  const [a, b] = p.people as [Who, Who];
  const d = await draft(p, a);
  await asksDeletion(a);
  await atOnce();
  expect((await get(p, b)).handoff).toMatchObject({ line: NEW_NAME_LINE, newName: true });
  const was = b.name;
  await renames(b);
  expect(await row(d.id)).toMatchObject({ tableName: was, by: b.userId });
  expect((await get(p, b)).handoff).toBeNull();

  // Their own request from when they ran the plan before, still under the name they had then.
  const q = await planOf(2, "silent");
  const [x, y] = q.people as [Who, Who];
  const e = await draft(q, y).catch(() => null);
  expect(e).toBeNull(); // only who runs the plan can ask
  const own = await draft(q, x);
  await sql()`update public.bookings set requested_by = ${y.userId}, name_by = ${y.userId} where id = ${own.id}`;
  await renames(y);
  await asksDeletion(x);
  await atOnce();
  expect(await row(own.id)).toMatchObject({ tableName: y.name, by: y.userId });
  expect((await get(q, y)).handoff).toBeNull();
});

it("the line about the new name stands only above a request whose name or note was changed", async () => {
  const p = await planOf(2, "silent");
  const [a, b] = p.people as [Who, Who];
  const d = await draft(p, a);
  await leave(p, a);
  // The venue could not be reached, and the new organiser writes their own request.
  await sql()`update public.bookings set state = 'send_failed', agent_memory = jsonb_set(agent_memory, '{state}', '"send_failed"') where id = ${d.id}`;
  const own = await draft(p, b);
  await asksDeletion(a);
  await atOnce();
  expect(await row(d.id)).toMatchObject(under(b));
  expect(await row(own.id)).toMatchObject(under(b, b.note));
  expect((await get(p, b)).handoff).toBeNull();
});

it("a sheet opened before the words were taken away can not be approved any more, and nothing of it is kept", async () => {
  const p = await planOf(2, "silent");
  const [a, b] = p.people as [Who, Who];
  const d = await draft(p, a);
  await leave(p, a);
  const old = (await get(p, b)).approvalDetails.booking_send;
  expect(old.notes).toBe(a.note);
  await asksDeletion(a);
  await atOnce();
  const r = await call(b, "POST", "/approvals", { action: "booking_send", targetTable: "bookings", targetId: d.id, details: old });
  expect(r.status).toBe(409);
  await goes(a);
  expect(await heldOf(a)).toEqual([]);
  await send(p, b, await get(p, b));
});

/** The time of these people's open approvals is over. */
async function runOut(ids: string[]): Promise<void> {
  await sql().begin(async (tx) => {
    await tx`alter table public.user_approvals disable trigger user_approvals_guard`;
    await tx`update public.user_approvals set created_at = created_at - interval '1 hour', expires_at = now() - interval '1 second'
              where user_id = any(${ids}::uuid[]) and used_at is null and expires_at > now()`;
    await tx`alter table public.user_approvals enable trigger user_approvals_guard`;
  });
}

// ---------- more than 400 accounts, in every order ----------

const PLANS = Number(process.env.PXL2_PLANS ?? 136);
const ROUNDS = 7;
/** The backup is taken after this round, and restored after that one. */
const BACKUP = 2;
const RESTORE = 4;
/** The step is put in after this round, by its own file, and again after the restore: half of the plans have their bookings from before it. */
const STEP = 2;

describe("many accounts, in every order", () => {
  /** The same made-up orders on every run (mulberry32). */
  let seed = Number(process.env.PXL2_SEED ?? 20261230);
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const chance = (x: number) => rnd() < x;

  const dbName = new URL(TEST_DB_URL).pathname.slice(1);
  const copy = `${dbName}_copy`;
  const container = DB_CONTAINER;
  const admin = (statement: string) =>
    execFileSync("docker", ["exec", container, "psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-U", "supabase_admin", "-d", "template1", "-c", statement], { stdio: "pipe" });
  const dir = mkdtempSync(join(tmpdir(), "pxl2-"));
  writeFileSync(join(dir, "key"), `${randomBytes(32).toString("hex")}\n`, { mode: 0o600 });
  const deletionList = (...args: string[]) =>
    execFileSync("bash", [resolve(fileURLToPath(import.meta.url), "../../../../../infra/monitoring/deletion-list.sh"), ...args, "--apply"], {
      encoding: "utf8", stdio: "pipe",
      env: { ...process.env, MONITORING_ENV_FILE: "/nonexistent", STAGING_DB: dbName, STAGING_BACKUPS: join(dir, "backups"), BACKUP_KEY_FILE: join(dir, "key") },
    });
  afterAll(async () => {
    await open(TEST_DB_URL);
    admin(`drop database if exists ${copy} with (force)`);
    rmSync(dir, { recursive: true, force: true });
  });
  /** The same app and people, on another database. */
  async function open(url: string): Promise<void> {
    await env.close();
    const db = connect(url, { max: 5 });
    const deps = makeDeps({ ...env.deps, db });
    Object.assign(env, { deps, app: buildApp(deps), admin: db, worker: new Worker(deps), close: () => db.close() });
  }

  it("after every nightly run: no word of a deleted account but in an approval still open, none gone too early, and everyone who is due is gone", { timeout: 420_000 }, async () => {
    const plans: Plan[] = [];
    for (let i = 0; i < PLANS; i++) {
      await sql()`delete from public.rate_limits`;
      // Three first names, two people with one (each pair), or one for all three.
      const same = ([{}, { 1: 0 }, { 2: 0 }, { 2: 1 }, { 1: 0, 2: 0 }] as Record<number, number>[])[Math.floor(i / 6) % 5]!;
      plans.push(await planOf(3, (["counter", "confirms", "silent"] as const)[i % 3]!, same));
    }
    /** Every second plan of each kind of venue. */
    const fromBefore = plans.filter((_, i) => i % 6 >= 3).map((p) => p.id);
    const people = plans.flatMap((p) => p.people);
    /** Who has this word: one person for a note, everyone with that first name for a name. */
    const byWord = new Map<string, Who[]>();
    for (const w of people) for (const x of [w.name.toLowerCase(), w.note]) byWord.set(x, [...(byWord.get(x) ?? []), w]);
    /** Whose name a booking holds, as it really was: kept here, by what people did. Null once it has no name. */
    let whose = new Map<string, Who | null>();
    /** The bookings somebody took over with nobody told, the night being over: if they left too, nothing has their name. */
    let silent = new Set<string>();
    /** The plans in which people leave often, also the last one, so that the plan is called off. */
    const restless = new Set(plans.filter((_, i) => i % 4 === 1 || i % 9 === 0).map((p) => p.id));
    /** Who told the venue their name: they leave more often than others, having done nothing else on the booking. */
    const told = new Set<Who>();
    expect(people.length).toBeGreaterThanOrEqual(PLANS * 3);
    /** The round in which somebody asked for their account to be deleted. */
    const asked = new Map<Who, number>();
    const did: Record<string, number> = {};
    const count = (what: string, n = 1) => (did[what] = (did[what] ?? 0) + n);
    /** Approvals of others given while a person who had not asked for anything had words in the request: docs/OPEN-ITEMS.md. */
    let older = new Set<string>();
    const kept = { afterUse: 0, stillOpen: 0 };

    const called = (who: Who, name: string) => {
      const all = byWord.get(name.toLowerCase()) ?? [];
      if (!all.includes(who)) byWord.set(name.toLowerCase(), [...all, who]);
    };

    /** What the person who runs this plan now does this round. Whatever the rules refuse is simply not done. */
    async function turn(p: Plan): Promise<void> {
      const [now] = await sql()<{ o: string | null; status: string }[]>`select organiser_id as o, status from public.plans where id = ${p.id} and status not in ('cancelled', 'expired')`;
      const who = p.people.find((w) => w.userId === now?.o);
      if (!who || asked.has(who)) return;
      if (now!.status === "happened") {
        // The night is over: all that is left is to call a failed request off.
        const old = chance(0.6) ? await get(p, who) : null;
        if (old && (await call(who, "POST", `${base(p.id)}/${old.id}/withdraw`)).status === 200) count("called off after the night");
        return;
      }
      let b = await get(p, who);
      if (chance(0.3)) {
        const r = await call(who, "POST", `/plans/${p.id}/desk-requests`, { kind: "hold", placeId: p.placeId, slot: p.slot, partySize: 4, note: who.note });
        if (r.status === 201) count("asked the desk");
      }
      if (b?.handoff?.nameChange && chance(0.5)) {
        await ok(who, "POST", `/plans/${p.id}/bookings/${b.id}/name-told`);
        whose.set(b.id, who);
        told.add(who);
        count("told the venue");
        if (chance(0.4)) return;
        b = await get(p, who);
      }
      if (b && ["waiting", "approved", "send_failed", "read"].includes(b.state) && chance(0.12) && (await call(who, "POST", `${base(p.id)}/${b.id}/withdraw`)).status === 200) {
        count("called a request off");
        b = await get(p, who);
      }
      if ((!b || (b.state === "draft" && chance(0.3)) || ["declined", "withdrawn", "send_failed", "expired"].includes(b.state)) && chance(0.8)) {
        // Now and then they type another name for the table: one of their own, or that of somebody else in the plan.
        const typed = chance(0.25) ? (chance(0.5) ? `Zqn${Array.from({ length: 10 }, () => Math.floor(rnd() * 16).toString(16)).join("")}` : p.people[Math.floor(rnd() * 3)]!.name) : who.name;
        const r = await call(who, "POST", base(p.id), { placeId: p.placeId, slot: p.slot, partySize: 4, tableName: typed, notes: who.note });
        if (r.status === 201) {
          b = r.json.booking;
          whose.set(b.id, who);
          called(who, typed);
          if (typed !== who.name) count("typed another name");
          count(fromBefore.includes(p.id) ? "asked, from before the step" : "asked");
        }
      }
      const d = b?.approvalDetails;
      const open = d?.booking_send ? "booking_send" : d?.counter_accept ? "counter_accept" : null;
      if (!open) return;
      if (chance(0.4)) {
        await tap(who, open, b.id, d[open]);
        count("approved, not used");
      }
      if (chance(0.6)) {
        const approvalId = await tap(who, open, b.id, d[open]);
        // Some tap before the venue may be written to: it waits, and the desk can have it before it goes.
        const waits = open === "booking_send" && chance(0.35);
        if (waits) daytime(true);
        const r = open === "booking_send" ? await call(who, "POST", `${base(p.id)}/${b.id}/send`, { approvalId })
          : await call(who, "POST", `${base(p.id)}/${b.id}/counter`, { accept: true, approvalId });
        daytime();
        if (r.status !== 200) return;
        count(`used: ${open}`);
        if (waits) count("waits for the morning");
        const [by] = await sql()<{ asked: string | null }[]>`select requested_by as asked from public.bookings where id = ${b.id}`;
        if (open === "booking_send" && by!.asked !== who.userId) count("tapped by another than who asked");
      }
    }

    /** What the venues and the desk do this round: some requests fail on the way, and the desk takes and settles some. */
    async function others(): Promise<void> {
      const ids = plans.map((p) => p.id);
      const sent = await sql()<{ id: string }[]>`select id from public.bookings where plan_id = any(${ids}::uuid[]) and state = 'sent' order by created_at`;
      const fails = sent.filter(() => chance(0.18)).map((b) => b.id);
      if (fails.length) await failsOnTheWay(fails);
      count("failed on the way", fails.length);
      const open = await sql()<{ id: string; held: boolean; state: string }[]>`
        select b.id, b.state, coalesce(h.with_desk, false) as held from public.bookings b left join public.booking_handoffs h on h.booking_id = b.id
         where b.plan_id = any(${ids}::uuid[]) and b.agent_memory is not null and b.state = any(array['approved', 'sent', 'read', 'waiting', 'no_reply', 'send_failed']) order by b.created_at`;
      for (const b of open) {
        if (!b.held && chance(b.state === "approved" ? 0.5 : 0.12)) await deskTakes(b.id).then(() => count("the desk took it"), () => undefined);
        else if (b.held && chance(0.6))
          // It can not confirm for a plan that is over, or that has a newer request: then the venue said no.
          await deskSays(b.id, chance(0.5) ? "confirm" : "decline").catch(() => deskSays(b.id, "decline")).then(() => count(b.state === "approved" ? "settled by the desk, never sent" : "settled by the desk"));
      }
    }

    interface HeldBooking { plan: string | null; by: string | null; over: boolean; sent: boolean; name: string | null; note: string | null; mName: string | null; mNote: string | null; organiser: string | null; unsent: boolean; desk: boolean; live: boolean; could: string[] | null; askedBy: string | null; takes: boolean }
    interface Held { there: Set<string>; bookings: Map<string, HeldBooking>; desk: Map<string, { note: string | null; plan: string }>; approvals: Map<string, { user: string; details: string; over: boolean }> }
    /** Every booking, request to the desk and approval in the database but those of other files. */
    async function held(): Promise<Held> {
      const b = await sql()<(HeldBooking & { id: string })[]>`
        select b.id, b.plan_id as plan, name_by as "by", b.state = any(${[...OVER]}::text[]) as over, table_name as name, notes as note,
               exists (select 1 from public.booking_messages m where m.booking_id = b.id and m.direction = 'outbound') as sent, nullif(agent_memory #>> '{details,tableName}', '') as m_name, agent_memory #>> '{details,notes}' as m_note,
               p.organiser_id as organiser, (b.state in ('draft', 'send_failed') or (b.state = 'approved' and b.message_count = 0)) and not coalesce(h.with_desk, false) as unsent,
               exists (select 1 from public.booking_events e where e.booking_id = b.id and e.cause = 'staff') as desk,
               coalesce(p.status not in ('cancelled', 'expired', 'happened'), false) as live, name_could_be as could, b.requested_by as asked_by,
               (h.booking_id is not null and not h.name_change_due) or (h.booking_id is null and b.state in ('draft', 'approved', 'send_failed')) as takes
          from public.bookings b left join public.plans p on p.id = b.plan_id left join public.booking_handoffs h on h.booking_id = b.id`;
      const d = await sql()<{ id: string; note: string | null; plan: string }[]>`select id, note, plan_id as plan from public.booking_desk_requests`;
      const a = await sql()<{ id: string; user: string; details: string; over: boolean }[]>`
        select id, user_id as "user", details::text as details, used_at is not null or expires_at < now() as over from public.user_approvals`;
      const there = await sql()<{ id: string }[]>`select id from public.users where id = any(${people.map((w) => w.userId)}::uuid[])`;
      return {
        there: new Set(there.map((r) => r.id)),
        bookings: new Map(b.filter((x) => !ofAnotherFile([x.id, x.plan, x.by, x.askedBy, x.organiser, ...(x.could ?? [])], [x.name, x.note, x.mName, x.mNote])).map(({ id, ...x }) => [id, x])),
        desk: new Map(d.filter((x) => !ofAnotherFile([x.id, x.plan], [x.note])).map(({ id, ...x }) => [id, x])),
        approvals: new Map(a.filter((x) => !ofAnotherFile([x.id, x.user], [x.details])).map(({ id, ...x }) => [id, x])),
      };
    }
    const owners = (w: string | null) => (w === null ? [] : byWord.get(w.toLowerCase()) ?? []);
    /** A request that has not gone out goes under the name of whoever runs the plan now. */
    const follow = (was: Held, is: Held, wordsLeft = false) => {
      for (const [id, b] of is.bookings) {
        const o = people.find((w) => w.userId === b.organiser);
        const before = was.bookings.get(id);
        if (b.name === null) whose.set(id, null);
        else if (o && before && (b.name !== before.name || (b.unsent && b.organiser !== before.organiser))) {
          whose.set(id, o);
          if (!b.live) silent.add(id);
        }
        // The name of who asked to be deleted has left what is open, also where the organiser's is the same word.
        else if (o && wordsLeft && b.live && !b.over && !b.could && whose.get(id) && asked.has(whose.get(id)!)) whose.set(id, o);
        // Who asked was just deleted: the organiser's name takes the place of theirs, or of that of somebody deleted before them
        // (private.user_leaves_plans), also where it is the same word.
        else if (o && before?.askedBy && !b.askedBy && b.takes && whose.get(id) && !is.there.has(whose.get(id)!.userId)) whose.set(id, o);
      }
    };

    /** One run of the job that hands over, or of the night, and every rule checked after it. */
    async function check(run: () => Promise<unknown>): Promise<void> {
      const present = async () => new Set((await sql()<{ id: string }[]>`select id from public.users where id = any(${people.map((w) => w.userId)}::uuid[])`).map((r) => r.id));
      const [before, thereBefore] = [await held(), await present()];
      const report = (await run()) as Record<string, number> | undefined;
      const [after, there] = [await held(), await present()];
      // Nothing is left for somebody else, but where the record does not tell whose it is: the known limit.
      const limit = [...after.bookings.values()].filter((b) => b.name !== null && b.could);
      const [names, was] = [Number(report?.["bookings.names_left"] ?? 0), [...before.bookings.values()].filter((b) => b.name !== null && b.could).length];
      expect(names === 0 || was > 0, "a name left, and the record told whose it is").toBe(true);
      count("names left, the known limit", names);
      const [stuck] = await sql()<{ n: number }[]>`select count(*)::int as n from public.users where deleted_at <= now()`;
      if (run === nightly) expect(stuck!.n, "accounts whose time has come").toBe(0);

      // None too early.
      const early: unknown[] = [];
      for (const [id, was] of before.bookings) {
        const is = after.bookings.get(id);
        const real = whose.get(id);
        if (was.could && was.name !== null && is?.name === null && real && !was.could.includes(real.userId) && !was.could.some((x) => there.has(x)) && (!there.has(real.userId) || silent.has(id))) {
          // The last one it could be is gone. Whose it was is gone already, or had left the plan with no trace (the known limit).
          count(there.has(real.userId) ? "gone while who it is stays, the known limit" : "gone with the last one it could be");
          if (is.mName !== null) early.push([id, "the two copies differ"]);
          continue;
        }
        for (const k of ["name", "note", "mName", "mNote"] as const)
          if (is?.[k] !== was[k] && was[k] !== null) {
            // Only for somebody who asked for it, and never the name of a person who stays, whoever else has it.
            if (!owners(was[k]).some((w) => asked.has(w) && thereBefore.has(w.userId))) early.push([id, k]);
            const really = k === "name" ? whose.get(id) : null;
            if (really && !asked.has(really) && is?.name !== was.name) early.push([id, "the name of a person who stays"]);
          }
        if (is && (is.name !== is.mName || is.note !== is.mNote)) early.push([id, "the two copies differ"]);
      }
      // A plan with nobody left in it goes whole, with what was asked of the desk for it.
      const standing = new Set((await sql()<{ id: string }[]>`select id from public.plans`).map((r) => r.id));
      for (const [id, was] of before.desk) {
        const is = after.desk.get(id);
        if (!is ? standing.has(was.plan) : is.note !== was.note && there.has(owners(was.note)[0]!.userId)) early.push([id, "desk"]);
      }
      for (const [id, was] of before.approvals) {
        const is = after.approvals.get(id);
        if (is?.details !== was.details && (there.has(was.user) || !is!.over)) early.push([id, "approval"]);
      }
      expect(early).toEqual([]);
      follow(before, after, true);

      // None left, in any table, history or log.
      const left: unknown[] = [];
      for (const [w, tables] of await wordsHeld()) {
        const all = byWord.get(w);
        if (!all || all.some((x) => there.has(x.userId))) continue;
        for (const t of tables)
          if (t === "public.bookings" && limit.some((b) => b.name!.toLowerCase() === w)) count("found by the search, the known limit");
          else if (t !== "public.user_approvals") left.push([w, t]);
      }
      // Every name on a booking is of somebody who is there, whoever else has the same one, and the row says whose.
      for (const [id, b] of after.bookings) {
        const really = whose.get(id);
        // Bookings of the single cases above are of people who are not in this run.
        if (b.name === null || !owners(b.name).length) continue;
        if (b.could) {
          if (!b.could.some((x) => there.has(x)) && run === nightly) left.push([b.name, "it can be nobody's"]);
        } else if (!really || !there.has(really.userId)) left.push([b.name, "a booking of somebody who is gone"]);
        else if (b.by !== really.userId) left.push([b.name, "the booking says it is somebody else's"]);
      }
      for (const [id, a] of after.approvals) {
        for (const [w] of a.details.toLowerCase().matchAll(/zq[nt][0-9a-f]{10}/g)) {
          const all = byWord.get(w);
          if (!all) continue;
          const own = all.some((x) => x.userId === a.user);
          if (own ? there.has(a.user) : all.some((x) => there.has(x.userId))) continue;
          if (own) {
            if (a.over) left.push([w, "their own approval, over"]);
            else kept.stillOpen++;
          } else if (older.has(id)) kept.afterUse++;
          else left.push([w, "somebody else's approval"]);
        }
      }
      expect(left).toEqual([]);
    }

    /** The table time came, and the plan ended with it. */
    async function nightOver(id: string): Promise<void> {
      await sql()`update public.plans set status = 'happened', proposed_window = tstzrange(now(), now() + interval '150 minutes') where id = ${id}`;
      count("nights over with a failed request");
    }

    /** Every booking of these plans is as `main` left it, and then the step is put in, twice. */
    async function step(database: string): Promise<void> {
      const twice = await sql()`select payload ->> 'planId' from public.notifications where type = 'plan_booking_handoff' and payload ->> 'handoff' = 'you_organise'
        and payload ->> 'planId' = any(${fromBefore}::text[]) group by 1 having count(distinct user_id) > 1`;
      count("handed on twice and told, before the step", twice.length);
      await sql()`update public.bookings set name_by = null where plan_id = any(${fromBefore}::uuid[])`;
      const was = await held();
      putStepIn(database);
      const is = await held();
      const rows = () => sql()`select to_jsonb(b) as b from public.bookings b order by id`;
      const once = JSON.stringify(await rows());
      const wrong: unknown[] = [];
      for (const [id, b] of was.bookings) {
        const now = is.bookings.get(id)!;
        const neverSentAndOver = b.by === null && b.name !== null && b.over && !b.sent && !b.desk;
        if (neverSentAndOver) {
          count("never sent and over: the name went with the step");
          whose.set(id, null);
        }
        if (now.name !== (neverSentAndOver ? null : b.name) || (now.name === null ? now.mName !== null : now.mName !== b.mName) || now.note !== b.note) wrong.push([id, "changed"]);
        if (now.could) {
          // Only a failed request of a plan that is over: from then on a hand-over is told to nobody.
          count("not on record whose it is");
          const among = now.could.includes(whose.get(id)!.userId);
          if (b.live || (!among && !silent.has(id))) wrong.push([id, "not on record"]);
          if (!among) count("not on record, and who it is left with no trace");
        } else if (now.name !== null && whose.has(id) && now.by !== whose.get(id)?.userId) wrong.push([id, "whose it is"]);
        if (now.name !== null && b.by === null) count("worked out by the step");
      }
      expect(wrong).toEqual([]);
      putStepIn(database);
      expect(JSON.stringify(await rows()) === once, "a second run changes nothing").toBe(true);
    }

    /** Approvals given with words of somebody else in them, who had asked for nothing yet. */
    const noteOlder = async (from: string[]) => {
      for (const { id, user, details } of await sql()<{ id: string; user: string; details: string }[]>`
        select id, user_id as "user", details::text as details from public.user_approvals where id <> all(${from}::uuid[])`)
        for (const [w] of details.toLowerCase().matchAll(/zq[nt][0-9a-f]{10}/g)) {
          const all = byWord.get(w);
          if (!all || all.some((x) => x.userId === user)) continue;
          // Never of somebody who has asked for their account to be deleted, and never where a deletion handed the plan on.
          expect(all.every((x) => asked.has(x)), "a new approval holds words of a person who is being deleted").toBe(false);
          if (!older.has(id)) count("approved with words of somebody who left without a deletion");
          older.add(id);
        }
    };

    // What chance brings too seldom, a few times for certain. All of these are from before the step.
    const goesOn = async (p: Plan, who: Who) => {
      const was = await held();
      await leave(p, who);
      follow(was, await held());
    };
    for (const [i, p] of plans.entries()) {
      const [a, b] = p.people as [Who, Who];
      if (![3, 9, 15, 21].includes(i % 24)) continue;
      const d = await draft(p, a);
      whose.set(d.id, a);
      if (i % 24 === 9) {
        // Handed on as a draft, tapped by the next one before the venue may be written to, and the desk settled it.
        await goesOn(p, a);
        daytime(true);
        await send(p, b, await get(p, b));
        daytime();
        count("tapped by another than who asked");
        await deskTakes(d.id);
        await deskSays(d.id, "decline");
        count("settled by the desk, never sent");
        expect(await row(d.id)).toMatchObject({ tableName: b.name, state: "declined" });
        continue;
      }
      await send(p, a, d);
      if (i % 24 === 21) {
        // Handed on twice while the venue can have it, and both are told.
        await goesOn(p, a);
        await goesOn(p, b);
        expect(await row(d.id)).toMatchObject({ tableName: a.name });
        continue;
      }
      await failsOnTheWay([d.id]);
      await venuesAnswer();
      // The known limit (3): the night was over when it was handed on, so nobody was told. Else (15) they were, and somebody else came after.
      if (i % 24 === 3) await nightOver(p.id);
      await goesOn(p, a);
      await ok(b, "POST", `${base(p.id)}/${d.id}/withdraw`);
      expect(await row(d.id)).toMatchObject({ tableName: b.name, state: "withdrawn" });
      if (i % 24 === 15) await goesOn(p, b);
    }
    await noteOlder([]);

    let atBackup: { asked: Map<Who, number>; older: Set<string>; whose: typeof whose; silent: Set<string> } | null = null;
    for (let round = 1; round <= ROUNDS; round++) {
      await sql()`delete from public.rate_limits`;
      const ids = (await sql()<{ id: string }[]>`select id from public.user_approvals`).map((r) => r.id);
      for (const p of plans) await turn(p);
      await noteOlder(ids);
      await others();
      if (chance(0.8)) await venuesAnswer();
      // Some nights are over with a request that failed.
      for (const { id } of await sql()<{ id: string }[]>`select p.id from public.plans p
        where exists (select 1 from public.bookings b where b.plan_id = p.id and b.state = 'send_failed') and p.status in ('locked', 'booking') and p.id = any(${plans.map((p) => p.id)}::uuid[]) order by p.created_at`)
        if (chance(0.3)) {
          await nightOver(id);
        }

      // Some change their first name, now and then to the one of somebody else in the plan.
      for (const p of plans)
        for (const who of p.people)
          if (!asked.has(who) && chance(0.12)) {
            await renames(who, chance(0.3) ? p.people[Math.floor(rnd() * 3)]!.name : undefined);
            called(who, who.name);
            count("changed their first name");
          }

      // Some leave, some ask for their account to be deleted, a few of those think again.
      for (const p of plans) {
        for (const who of p.people) {
          if (asked.has(who)) {
            if (asked.get(who) === round - 1 && chance(0.05) && (await call(who, "DELETE", "/me/account-deletion")).status === 200) {
              asked.delete(who);
              count("kept their account");
            }
          } else if (round < ROUNDS && !(round <= STEP && fromBefore.includes(p.id)) && chance(fromBefore.includes(p.id) ? 0.28 : 0.2)) {
            await asksDeletion(who);
            asked.set(who, round);
            count("asked to be deleted");
          } else if (chance(told.has(who) ? 0.5 : restless.has(p.id) ? 0.35 : 0.08)) {
            const was = await held();
            await leave(p, who).then(() => count(told.has(who) ? "left after telling the venue" : "left"), () => undefined);
            follow(was, await held());
          }
        }
      }
      await check(atOnce);
      if (chance(0.7)) await runOut(people.filter(() => chance(0.5)).map((w) => w.userId));
      // Their days are over a round later.
      await due([...asked].filter(([, r]) => r < round || round === ROUNDS - 1).map(([w]) => w.userId));
      await check(nightly);
      await check(nightly);

      if (round === BACKUP) {
        const url = TEST_DB_URL;
        await env.close();
        admin(`drop database if exists ${copy} with (force)`);
        admin(`create database ${copy} owner postgres template ${dbName}`);
        await open(url);
        atBackup = { asked: new Map(asked), older: new Set(older), whose: new Map(whose), silent: new Set(silent) };
      }
      if (round === STEP) await step(dbName);
      if (round === RESTORE) {
        // Everything since the backup is lost but the deletion list, which the repository's own script puts back.
        deletionList("sync");
        const gone = (await sql()<{ n: number }[]>`select count(*)::int as n from private.deletion_list where state = 'deleted'`)[0]!.n;
        await open(TEST_DB_URL.replace(/\/[^/]+$/, `/${copy}`));
        // The backup is from before the step: whose names those are is worked out again, from the older record.
        ({ older, whose, silent } = atBackup!);
        await step(copy);
        const restored = await held();
        const said = deletionList("apply", "--db", copy);
        const again = Number(/applied: (\d+) account/.exec(said)?.[1]);
        expect(again).toBeGreaterThan(0);
        expect(again).toBeLessThanOrEqual(gone);
        count("deleted again after the restore", again);
        // The names of those just deleted again are gone or left.
        follow(restored, await held());
        // Asked and thought again since: the list has that too. `asked` is as it is now.
        await check(nightly);
      }
    }
    // The last ones, and the time of every approval that was still open.
    await due([...asked.keys()].map((w) => w.userId));
    await check(nightly);
    await runOut(people.map((w) => w.userId));
    kept.stillOpen = 0;
    await check(nightly);
    expect(kept.stillOpen).toBe(0);

    const [n] = await sql()<{ gone: number; approvals: number }[]>`
      select ${people.length}::int - count(*)::int as gone, (select count(*)::int from public.user_approvals) as approvals from public.users where id = any(${people.map((w) => w.userId)}::uuid[])`;
    expect(n!.gone).toBe([...asked].length);
    count("plans called off", (await sql()`select 1 from public.plans where id = any(${plans.map((p) => p.id)}::uuid[]) and status = 'cancelled'`).length);
    // Every kind of thing did happen, or the rest says nothing.
    for (const what of ["asked", "asked, from before the step", "approved, not used", "used: booking_send", "used: counter_accept", "told the venue", "asked the desk", "left", "left after telling the venue", "kept their account",
      "typed another name", "changed their first name", "waits for the morning", "tapped by another than who asked", "failed on the way", "the desk took it", "settled by the desk", "settled by the desk, never sent",
      "called a request off", "nights over with a failed request", "handed on twice and told, before the step", "never sent and over: the name went with the step", "worked out by the step", "plans called off", "not on record whose it is", "names left, the known limit"])
      expect(did[what] ?? 0, what).toBeGreaterThan(0);
    process.stdout.write(`pxL2: ${JSON.stringify({ accounts: people.length, deleted: n!.gone, approvals: n!.approvals, olderApprovalsOfOthers: older.size, ...did })}\n`);

    // The copy of their own data that somebody who stays can download.
    const unknown = new Set([...(await held()).bookings.values()].filter((b) => b.name !== null && b.could).map((b) => b.name!.toLowerCase()));
    for (const who of people.filter((w) => !asked.has(w)).slice(0, 10)) {
      const [r] = await sql()<{ doc: string }[]>`select private.export_user_data(${who.userId}) #- '{tables,user_approvals.user_id}' as doc`;
      for (const [w] of JSON.stringify(r!.doc).toLowerCase().matchAll(/zq[nt][0-9a-f]{10}/g)) expect(byWord.get(w)!.every((x) => asked.has(x)) && !unknown.has(w), w).toBe(false);
    }
  });
});
