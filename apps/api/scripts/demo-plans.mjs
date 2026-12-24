#!/usr/bin/env node
// Demo plans for staging reviews (plan/19 item 1.6): one made-up Plan per stage, so a reviewer can
// open each one as the organiser, a friend or a guest on the staging "View as" page (/view-as).
//
// A person runs it on the server after a deploy (docs/ops/DEMO-PLANS.md). An agent never runs it
// against staging.
//
//   node apps/api/scripts/demo-plans.mjs --api <staging API address> --db tonightly_staging
//
// - Everything goes through the real API, signing in made-up demo people on fixed numbers in the
//   reserved fake range (+254 000 15N NNN). Staging's seeded sign-in must be on (any 6 digits).
// - SQL is used only where a stage needs time to pass (happened, expired), and only on the demo
//   plans' own ids. --db must name the API's database; `postgres` and any name without "staging"
//   or "test" in it are refused.
// - It never inserts places: it needs at least three live places already in the database.
// - Running it again reuses each demo plan that is still at its stage: no duplicates. A plan that
//   anyone else has joined, guests with no account included, is left to them and not shown again; a fresh one is made.
// - It marks its people as demo people. It stops, with nothing changed, if one of their numbers
//   belongs to a tester or to staff. To clear it all: apps/api/scripts/demo-reset.mjs.
// - It never prints tokens. No dependencies: Node 20 or later.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/** The nine plan statuses, in the order a plan moves through them. */
export const STAGES = ["draft", "gathering", "voting", "locked", "booking", "booked", "happened", "cancelled", "expired"];

/** Stages the API cannot put a plan in, and why. The script makes no plan for them. */
export const UNREACHABLE = {
  draft: "The API never makes a draft plan: a new plan starts at gathering, so no person can see a draft.",
};

/**
 * Made-up demo people. First names are invented; numbers are in the reserved fake range. The database
 * keeps the "(demo)" on the name of anyone marked as a demo person (pt3), so it shows wherever they do.
 */
export const DEMO_PEOPLE = [
  { key: "organiser", role: "organiser", phone: "+254000150001", firstName: "Plano (demo)" },
  { key: "friend1", role: "friend", phone: "+254000150002", firstName: "Voti (demo)" },
  { key: "friend2", role: "friend", phone: "+254000150003", firstName: "Swipo (demo)" },
];

/** Seeded sign-in on staging takes any 6 digits. */
export const DEMO_CODE = "123456";
export const TITLE_PREFIX = "Demo: ";
export const titleFor = (stage) => `${TITLE_PREFIX}${stage}`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NAME = /^[a-z_][a-z0-9_]{2,62}$/;

export class DemoError extends Error {}

/** Reads `--api`, `--db` and `--container` (default supabase_db_tonightly). */
export function parseArgs(argv) {
  const out = { container: "supabase_db_tonightly" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") return { help: true };
    if (!a.startsWith("--")) throw new DemoError(`Unexpected argument: ${a}`);
    const key = a.slice(2);
    const value = argv[i + 1];
    if (!["api", "db", "container"].includes(key)) throw new DemoError(`Unknown option --${key}.`);
    if (value === undefined || value.startsWith("--")) throw new DemoError(`--${key} needs a value.`);
    out[key] = value;
    i++;
  }
  if (!out.api) throw new DemoError("--api is needed: the API address, for example https://api.staging.example");
  if (!out.db) throw new DemoError("--db is needed: the API's database, for example tonightly_staging");
  if (!/^https?:\/\/[^\s]+$/.test(out.api)) throw new DemoError("--api must start with http:// or https://");
  out.api = out.api.replace(/\/+$/, "");
  return out;
}

/** Refuses `postgres`, odd names, and any name without "staging" or "test" in it. */
export function checkDbName(db) {
  if (typeof db !== "string" || !NAME.test(db)) throw new DemoError("--db must be a plain database name (lower-case letters, digits, _).");
  if (db === "postgres") throw new DemoError("--db postgres is refused: that is the shared main database.");
  if (!db.includes("staging") && !db.includes("test")) throw new DemoError(`--db ${db} is refused: the name must contain "staging" or "test".`);
  return db;
}

/** A JSON API caller over fetch. Errors carry the status and the API's error code, never a token. */
export function httpApi(base, fetchImpl = fetch, headers = {}) {
  return async function api(method, path, body, token) {
    const res = await fetchImpl(base + path, {
      method,
      headers: { "content-type": "application/json", ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    if (!res.ok) {
      const err = new DemoError(`${method} ${path} answered ${res.status}${json?.error?.message ? `: ${json.error.message}` : ""}`);
      err.status = res.status;
      err.code = json?.error?.code;
      err.apiMessage = json?.error?.message;
      throw err;
    }
    return json;
  };
}

/** Runs one SQL statement in the named database through the local Supabase container; returns stdout. */
export function psqlRunner(container, db) {
  checkDbName(db);
  return async (sql) =>
    execFileSync("docker", ["exec", "-i", container, "psql", "-X", "-q", "-tA", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", db], {
      input: sql,
      stdio: ["pipe", "pipe", "pipe"],
    })
      .toString()
      .trim();
}

async function queryJson(sql, q) {
  const out = await sql(`select coalesce(json_agg(t), '[]'::json) from (${q}) t;`);
  return JSON.parse(out || "[]");
}

const ids = (list) => {
  for (const id of list) if (!UUID.test(id)) throw new DemoError(`Not an id: ${id}`);
  return list.map((id) => `'${id}'`).join(", ");
};

/** Step 1: at least three live places, read only. Stops before anything changes. */
export async function findPlaces(sql) {
  const rows = await queryJson(sql, `select id from public.places where listing_status = 'live' order by created_at, id limit 3`);
  if (rows.length < 3) {
    throw new DemoError(
      `The database has ${rows.length} live place${rows.length === 1 ? "" : "s"}; the demo plans need at least 3. ` +
        "Load places first (docs/ops/STAGING.md); this script never adds places. Nothing was changed.",
    );
  }
  return rows.map((r) => r.id);
}

/** Before anyone signs in: none of the demo numbers may belong to a tester or to staff. */
export async function checkNumbersAreFree(sql) {
  const taken = await queryJson(sql, `select 1 as x from unnest(array[${DEMO_PEOPLE.map((p) => `'${p.phone}'`).join(", ")}]) n(phone)
      join public.users u on u.id = private.user_by_phone(n.phone)
     where exists (select 1 from public.account_marks m where m.user_id = u.id and m.mark = 'tester')
        or exists (select 1 from public.tester_codes t where t.user_id = u.id)
        or exists (select 1 from public.staff_roles s where s.user_id = u.id)`);
  if (taken.length) throw new DemoError("A demo number belongs to a tester or to staff. The demo plans never use their accounts. Nothing was changed.");
}

/** Marks the accounts as demo people in --db. The database refuses a tester or staff, and labels the names. */
async function markAsDemo(sql, db, userIds) {
  await sql(`insert into public.account_marks (user_id, mark) select id, 'demo' from public.users where id in (${ids(userIds)})
             on conflict (user_id) do nothing;`);
  const rows = await queryJson(sql, `select user_id from public.account_marks where mark = 'demo' and user_id in (${ids(userIds)})`);
  if (rows.length !== userIds.length) throw new DemoError(`--db ${db} is not the API's database: the demo people are not in it. Stopped.`);
}

/** Step 2: signs the demo people in through the seeded sign-in, marks them and sets their first names. */
export async function signInPeople(api, sql, db) {
  const people = {};
  for (const p of DEMO_PEOPLE) {
    const deviceId = `demo-${p.key}`;
    await api("POST", "/auth/otp/start", { phone: p.phone, deviceId });
    const s = await api("POST", "/auth/otp/verify", { phone: p.phone, code: DEMO_CODE, deviceId, platform: "web" });
    await markAsDemo(sql, db, [s.user.id]);
    if (s.user?.firstName !== p.firstName) await api("PATCH", "/me", { firstName: p.firstName }, s.accessToken);
    people[p.key] = { ...p, userId: s.user.id, token: s.accessToken };
  }
  return people;
}

/** Tomorrow evening in Nairobi (19:30 to 22:00), as the API expects it. */
export function tomorrowEvening(now = Date.now()) {
  const day = new Date(now + 86_400_000).toISOString().slice(0, 10);
  return { planDate: day, proposedWindow: { start: `${day}T16:30:00.000Z`, end: `${day}T19:00:00.000Z` } };
}

/** Step 3: the organiser's demo plans that are still at the stage their title names, with only demo people in them. Any guest row counts as someone else. */
export async function existingDemoPlans(api, sql, org) {
  const { plans } = await api("GET", "/plans", undefined, org.token);
  const shared = new Set((await queryJson(sql, `select distinct m.plan_id from public.plan_members m join public.plans p on p.id = m.plan_id
     where p.organiser_id in (${ids([org.userId])})
       and not exists (select 1 from public.account_marks a where a.user_id = m.user_id and a.mark = 'demo')
    union
    select g.plan_id from public.plan_guests g join public.plans p on p.id = g.plan_id where p.organiser_id in (${ids([org.userId])})`)).map((r) => r.plan_id));
  const found = {};
  for (const p of plans) {
    if (p.myRole !== "organiser" || shared.has(p.id) || !p.title?.startsWith(TITLE_PREFIX)) continue;
    const stage = p.title.slice(TITLE_PREFIX.length);
    if (stage === p.status && !found[stage]) found[stage] = p.id;
  }
  return found;
}

async function routeMissing(api, token, path) {
  try {
    await api("GET", path, undefined, token);
    return false;
  } catch (e) {
    // The API's own answer for a path it does not serve at all.
    return e.status === 404 && e.apiMessage === "No such endpoint.";
  }
}

/** A new demo plan with both friends in it. Simple mode with all three places, unless `options` is false. */
async function newPlan(ctx, stage, { options = true } = {}) {
  const { api, people, places } = ctx;
  const body = {
    title: titleFor(stage),
    occasion: "dinner",
    ...tomorrowEvening(),
    settings: { anyoneWithLink: true, approvalNeeded: false },
    ...(options ? { mode: "simple", options: places } : {}),
  };
  const { plan } = await api("POST", "/plans", body, people.organiser.token);
  for (const f of [people.friend1, people.friend2]) await api("POST", "/plans/join", { linkCode: plan.linkCode }, f.token);
  return plan;
}

/** Everyone picks the first place, then the organiser locks on it. */
async function lockIt(ctx, plan) {
  const { api, people } = ctx;
  const { pitches } = await api("GET", `/plans/${plan.id}/pitches`, undefined, people.organiser.token);
  const first = pitches.find((p) => p.placeId === ctx.places[0]) ?? pitches[0];
  for (const who of [people.organiser, people.friend1, people.friend2]) {
    // Simple mode: each person picks the place that works for them ("in").
    await api("PUT", `/plans/${plan.id}/pitches/${first.id}/vote`, { value: "in", via: "list" }, who.token);
  }
  const now = await api("GET", `/plans/${plan.id}`, undefined, people.organiser.token);
  if (now.plan.status !== "locked") await api("POST", `/plans/${plan.id}/lock`, undefined, people.organiser.token);
  return first;
}

async function selfBooking(ctx, plan, place, saidYes) {
  const { api, people } = ctx;
  const { booking } = await api(
    "POST",
    `/plans/${plan.id}/bookings/self`,
    { route: "call", placeId: place.placeId, slot: tomorrowEvening().proposedWindow.start, partySize: 3, tableName: people.organiser.firstName, saidYes },
    people.organiser.token,
  );
  // No standing approval on a demo plan: the organiser gives the one-off OK.
  if (booking.awaitingApproval) await api("POST", `/plans/${plan.id}/bookings/${booking.id}/approve`, undefined, people.organiser.token);
}

/** Moves a demo plan's night into the past (time passing). Only this plan's own row. */
async function nightInPast(ctx, planId, hoursAgo) {
  await ctx.sql(`update public.plans
     set plan_date = ((now() - interval '${hoursAgo} hours') at time zone 'Africa/Nairobi')::date,
         proposed_window = tstzrange(now() - interval '${hoursAgo} hours', now() - interval '${hoursAgo - 2} hours', '[)'),
         agreed_window = case when agreed_window is null then null
                              else tstzrange(now() - interval '${hoursAgo} hours', now() - interval '${hoursAgo - 2} hours', '[)') end
   where id in (${ids([planId])}) and organiser_id in (${ids([ctx.people.organiser.userId])}) and title like 'Demo: %';`);
}

/** How each reachable stage is made. Each returns the plan id, or a reason it was skipped. */
export const MAKERS = {
  gathering: async (ctx) => (await newPlan(ctx, "gathering", { options: false })).id,
  voting: async (ctx) => (await newPlan(ctx, "voting")).id,
  locked: async (ctx) => {
    const plan = await newPlan(ctx, "locked");
    await lockIt(ctx, plan);
    return plan.id;
  },
  booking: async (ctx) => {
    if (await ctx.bookingsMissing()) return { skipped: "This API does not serve self bookings yet (bookings/self is not mounted in buildApp)." };
    const plan = await newPlan(ctx, "booking");
    await selfBooking(ctx, plan, await lockIt(ctx, plan), false);
    return plan.id;
  },
  booked: async (ctx) => {
    if (await ctx.bookingsMissing()) return { skipped: "This API does not serve self bookings yet (bookings/self is not mounted in buildApp)." };
    const plan = await newPlan(ctx, "booked");
    await selfBooking(ctx, plan, await lockIt(ctx, plan), true);
    return plan.id;
  },
  happened: async (ctx) => {
    const plan = await newPlan(ctx, "happened");
    await lockIt(ctx, plan);
    await ctx.checkInDb(plan.id);
    await nightInPast(ctx, plan.id, 3); // the night started 3 hours ago
    await ctx.api("POST", `/plans/${plan.id}/night/here`, undefined, ctx.people.organiser.token);
    return plan.id;
  },
  cancelled: async (ctx) => {
    const plan = await newPlan(ctx, "cancelled", { options: false });
    await ctx.api("POST", `/plans/${plan.id}/cancel`, undefined, ctx.people.organiser.token);
    return plan.id;
  },
  expired: async (ctx) => {
    const plan = await newPlan(ctx, "expired");
    await lockIt(ctx, plan);
    await ctx.checkInDb(plan.id);
    await nightInPast(ctx, plan.id, 72); // three days ago: past the 48 hours after the table
    // What the K22 expiry timer does once 48 hours have passed (plans/timers.ts expirePlan).
    await ctx.sql(`with p as (
        update public.plans set status = 'expired', state_version = state_version + 1, updated_at = now()
         where id in (${ids([plan.id])}) and organiser_id in (${ids([ctx.people.organiser.userId])})
           and title like 'Demo: %' and status in ('locked', 'booking', 'booked') returning id)
      update public.job_timers set fired_at = now(), result = 'expired', updated_at = now()
       where target_id in (select id from p) and fired_at is null;`);
    return plan.id;
  },
};

/**
 * Runs every step. `api` is an httpApi caller, `sql` runs one statement in the API's database.
 * Returns one row per stage: { stage, title, planId, linkCode, status, reused } or { stage, skipped }.
 */
export async function makeDemoPlans({ api, sql, db, log = () => {} }) {
  checkDbName(db);
  const places = await findPlaces(sql);
  log(`Found ${places.length} live places to offer.`);
  await checkNumbersAreFree(sql);
  const people = await signInPeople(api, sql, db);
  log(`Signed in ${DEMO_PEOPLE.length} demo people (${DEMO_PEOPLE.map((p) => p.firstName).join(", ")}).`);
  let missing;
  const ctx = {
    api,
    sql,
    people,
    places,
    bookingsMissing: async () => (missing ??= await routeMissing(api, people.organiser.token, "/plans/00000000-0000-4000-8000-000000000000/bookings")),
    // The plan the API just made must be in --db, or the SQL steps would touch the wrong database.
    checkInDb: async (planId) => {
      const rows = await queryJson(sql, `select id from public.plans where id in (${ids([planId])})`);
      if (rows.length !== 1) throw new DemoError(`--db ${db} is not the API's database: plan ${planId} is not in it. Stopped.`);
    },
  };
  const have = await existingDemoPlans(api, sql, people.organiser);
  const out = [];
  for (const stage of STAGES) {
    if (UNREACHABLE[stage]) {
      out.push({ stage, skipped: UNREACHABLE[stage] });
      continue;
    }
    let planId = have[stage];
    const reused = Boolean(planId);
    if (!planId) {
      const made = await MAKERS[stage](ctx);
      if (typeof made === "object") {
        out.push({ stage, skipped: made.skipped });
        continue;
      }
      planId = made;
    }
    const { plan } = await api("GET", `/plans/${planId}`, undefined, people.organiser.token);
    out.push({ stage, title: plan.title, planId, linkCode: plan.linkCode, status: plan.status, reused });
    log(`${reused ? "Kept" : "Made"} ${plan.title}: status ${plan.status}${plan.status === stage ? "" : " (not the stage it names)"}.`);
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write("node apps/api/scripts/demo-plans.mjs --api <API address> --db <database> [--container supabase_db_tonightly]\n");
    return;
  }
  checkDbName(args.db);
  const rows = await makeDemoPlans({
    api: httpApi(args.api),
    sql: psqlRunner(args.container, args.db),
    db: args.db,
    log: (line) => process.stdout.write(`${line}\n`),
  });
  for (const r of rows) {
    process.stdout.write(r.skipped ? `- ${r.stage}: skipped. ${r.skipped}\n` : `- ${r.title}: ${r.status}, guest link /p/${r.linkCode}\n`);
  }
  process.stdout.write("Done. Open /view-as on the staging site.\n");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((e) => {
    process.stderr.write(`${e instanceof DemoError ? e.message : `Stopped: ${e?.message ?? e}`}\n`);
    process.exit(1);
  });
}
