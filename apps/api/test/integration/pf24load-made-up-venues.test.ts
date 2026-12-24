/**
 * pf24load: the 12 made-up venues of the friends' test: the command that loads them and takes them
 * away, on the throw-away database, through the real routes and worker. Every name here is made up.
 */
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { isMadeUpVenueName } from "@tonightly/contracts";
import { haversineKm, matchAreaName } from "@tonightly/geo";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
// First: the app loads its modules in the order the servers do.
import { nairobi, signIn, testEnv, TEST_DB_URL, tomorrowEvening, type TestEnv } from "../helpers";
import { call, lockedPlan, ok, planStatus, type Crew } from "../contract/bookings-self-helpers";
import { workerNotifier } from "../../src/modules/system/notify";
import { MockPush } from "../../src/modules/whatsapp/notify-lib";
import { checkTarget, run, type Connection } from "../../src/made-up-venues";
import { venueVerdicts } from "../../src/lib/venue-guard";
import { CLEAR_METRES, loadMadeUpVenues, MADE_UP_VENUES, removeMadeUpVenues, type MadeUpVenue } from "../../src/modules/bookings/agent/made-up-venues";
import { Worker } from "../../src/worker/worker";

const IDS = MADE_UP_VENUES.map((v) => v.id);
const DB_NAME = new URL(TEST_DB_URL).pathname.slice(1);
const TARGET = `local/${DB_NAME}`;

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => {
  await clear();
  await env.close();
});
beforeEach(async () => {
  await env.admin.sql`delete from public.rate_limits`;
});
afterEach(() => {
  vi.useRealTimers();
});

const load = () => env.deps.db.service(null, loadMadeUpVenues);
const remove = () => env.deps.db.service(null, removeMadeUpVenues);

/** Takes the 12 out of this throw-away database whatever points at them, so each test starts with none. */
async function clear() {
  const sql = env.admin.sql;
  await sql`delete from public.bookings where place_id = any(${IDS}::uuid[])`;
  await sql`delete from public.booking_desk_requests where place_id = any(${IDS}::uuid[])`;
  await sql`delete from public.pitches where place_id = any(${IDS}::uuid[])`;
  await sql`delete from public.places where id = any(${IDS}::uuid[])`;
}

async function outsidePlace(name: string, at: { lat: number; lng: number }): Promise<string> {
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, location, city_id, listing_status)
    values (${name}, 'food', extensions.st_setsrid(extensions.st_makepoint(${at.lng}, ${at.lat}), 4326)::extensions.geography,
            ${await nairobi(env)}, 'live') returning id`;
  return p!.id;
}

async function ours() {
  return env.admin.sql<{ id: string; name: string; area: string; status: string; inside: boolean; script: string | null; contacts: number;
    photos: number; lat: number; lng: number; updatedAt: Date; neighbours: number }[]>`
    select p.id, p.name, a.slug as area, p.listing_status as status, extensions.st_covers(a.polygon, p.location) as inside, d.script,
           num_nonnulls(p.phone, p.whatsapp, p.website, p.instagram) as contacts,
           (select count(*)::int from public.place_photos ph where ph.place_id = p.id) as photos,
           extensions.st_y(p.location::extensions.geometry) as lat, extensions.st_x(p.location::extensions.geometry) as lng, p.updated_at,
           (select count(*)::int from public.places o where o.id <> p.id and extensions.st_dwithin(o.location, p.location, ${CLEAR_METRES})) as neighbours
      from public.places p left join public.areas a on a.id = p.area_id left join public.demo_venues d on d.place_id = p.id
     where p.id = any(${IDS}::uuid[]) order by p.id`;
}

/** Everything that is not one of the 12, as one value: it must not change. */
async function others() {
  const [r] = await env.admin.sql<Record<string, unknown>[]>`
    select (select md5(coalesce(string_agg(p::text, '|' order by p.id), '')) from public.places p where not (p.id = any(${IDS}::uuid[]))) as places,
           (select md5(coalesce(string_agg(d::text, '|' order by d.place_id), '')) from public.demo_venues d where not (d.place_id = any(${IDS}::uuid[]))) as demo_venues,
           (select count(*)::int from public.bookings) as bookings, (select count(*)::int from public.plans) as plans,
           (select count(*)::int from public.pitches) as pitches, (select count(*)::int from public.saves) as saves,
           (select count(*)::int from public.booking_messages) as booking_messages`;
  return r!;
}

/** The name is there, and never without its label. */
function labelled(answer: string, name: string) {
  const said = answer.split(name.replace(" (demo)", "")).length - 1;
  expect(said, answer.slice(0, 200)).toBeGreaterThan(0);
  expect(answer.split(name).length - 1).toBe(said);
}

const by = (script: string): MadeUpVenue => MADE_UP_VENUES.find((v) => v.script === script)!;

// --- Bookings -------------------------------------------------------------------------------------

/** The agent sends only from 09:00 to 21:00 Nairobi: outside 10:00 to 19:00, `Date` is moved back to midday. */
function inSendingHours() {
  const real = new Date();
  const hour = (real.getUTCHours() + 3) % 24;
  if (hour >= 10 && hour < 19) return;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(real.getTime() - ((hour - 12 + 24) % 24) * 3600_000) });
}

const base = (planId: string) => `/plans/${planId}/tilly-booking`;

async function askTilly(c: Crew, placeId: string): Promise<string> {
  const { booking } = await ok(c.org, "POST", base(c.planId), { placeId, slot: c.slot, partySize: 4, tableName: "Testname" }, 201);
  const { approval } = await ok(c.org, "POST", "/approvals",
    { action: "booking_send", targetTable: "bookings", targetId: booking.id, details: booking.approvalDetails.booking_send }, 201);
  await ok(c.org, "POST", `${base(c.planId)}/${booking.id}/send`, { approvalId: approval.id });
  return booking.id;
}

/** Fires the booking's timers, in order, through the real worker until it reaches `state`. */
async function runUntil(c: Crew, bookingId: string, state: string) {
  for (let i = 0; i < 30; i++) {
    const g = await ok(c.org, "GET", base(c.planId));
    if (g.booking.state === state) return g.booking;
    const due = await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second'
      where id = (select id from public.job_timers where target_id = ${bookingId} and fired_at is null
        and kind in ('booking_agent', 'demo_venue_delivery') order by due_at, created_at limit 1) returning id`;
    if (!due.length) break;
    await new Worker(env.deps).tick();
  }
  throw new Error(`did not reach ${state}`);
}

const bookingState = async (id: string) => (await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${id}`)[0]!.state;

// --- The target -----------------------------------------------------------------------------------

describe("the target must be named", () => {
  const local: Connection = { hosts: ["127.0.0.1"], socket: false, user: "postgres", database: "made_up_db" };
  const refuses = (c: Connection, named: string | undefined, e?: string) => expect(() => checkTarget(c, named, e)).toThrow(/^refusing/);

  it("takes a database on this computer by its name", () => {
    expect(() => checkTarget(local, "local/made_up_db", undefined)).not.toThrow();
    expect(() => checkTarget({ ...local, hosts: ["localhost"] }, "local/made_up_db", "test")).not.toThrow();
    expect(() => checkTarget({ ...local, hosts: ["/var/run/postgresql"], socket: true }, "local/made_up_db", "local")).not.toThrow();
  });

  it("refuses no name, a wrong name, production, and a live database by its own name", () => {
    refuses(local, undefined);
    refuses(local, "  ");
    refuses(local, "local");
    refuses(local, "made_up_db");
    refuses(local, "local/other_db");
    refuses(local, "local/made_up_db", "production");
    // A value nobody knows may be a misspelt "production".
    for (const e of ["Production", "PRODUCTION", "prod"]) refuses(local, "local/made_up_db", e);
    refuses({ ...local, database: "app_production" }, "local/app_production");
    refuses({ ...local, hosts: ["127.0.0.1", "db-b.test"] }, "local/made_up_db", "staging");
  });

  it("takes a database elsewhere only as the test site's own, by host or project reference", () => {
    const host = { ...local, hosts: ["db-host.test"] };
    const direct = { ...local, hosts: ["db.abcdefgh.supabase.co"], database: "postgres" };
    const pooler = { ...local, hosts: ["aws-0-region.pooler.supabase.com"], user: "postgres.abcdefgh", database: "postgres" };
    expect(() => checkTarget(host, "db-host.test/made_up_db", "staging")).not.toThrow();
    expect(() => checkTarget(direct, "abcdefgh/postgres", "staging")).not.toThrow();
    expect(() => checkTarget(pooler, "abcdefgh/postgres", "staging")).not.toThrow();
    for (const [c, named] of [[host, "db-host.test/made_up_db"], [direct, "abcdefgh/postgres"]] as const)
      for (const e of [undefined, "", "local", "test", "production"]) refuses(c, named, e);
    // Another project, and a tunnel-style "local" for a database that is elsewhere.
    refuses(direct, "zzzzzzzz/postgres", "staging");
    refuses(pooler, "zzzzzzzz/postgres", "staging");
    refuses(host, "local/made_up_db", "staging");
    refuses({ ...pooler, user: "postgres" }, "abcdefgh/postgres", "staging");
  });

  it("refuses before anything is added: no database, no name, a wrong name", async () => {
    await clear();
    const out: string[] = [];
    const print = (l: string) => out.push(l);
    await expect(run(["load"], { MADE_UP_VENUES_TARGET: TARGET }, print)).rejects.toThrow(/DATABASE_URL is not set/);
    await expect(run(["load"], { DATABASE_URL: TEST_DB_URL }, print)).rejects.toThrow(/MADE_UP_VENUES_TARGET is not set/);
    await expect(run(["load"], { DATABASE_URL: TEST_DB_URL, MADE_UP_VENUES_TARGET: "local/postgres" }, print)).rejects.toThrow(/does not name the database/);
    await expect(run(["load", "--force"], { DATABASE_URL: TEST_DB_URL, MADE_UP_VENUES_TARGET: TARGET }, print)).rejects.toThrow(/^Use:/);
    expect(await ours()).toHaveLength(0);
    expect(out).toEqual([]);
  });

  it("the command itself loads and takes away, and says so without the database's address", async () => {
    await clear();
    const command = (args: string[], named: string) =>
      spawnSync(process.execPath, ["--import", "tsx", "src/made-up-venues.ts", ...args], {
        cwd: fileURLToPath(new URL("../..", import.meta.url)), encoding: "utf8",
        env: { PATH: process.env.PATH, DATABASE_URL: TEST_DB_URL, MADE_UP_VENUES_TARGET: named },
      });
    const wrong = command(["load"], "local/postgres");
    expect(wrong.status).toBe(1);
    expect(wrong.stderr).toMatch(/refusing/);
    expect(await ours()).toHaveLength(0);
    const first = command(["load"], TARGET);
    expect(first.stderr).toBe("");
    expect(first.stdout).toContain("Added 12 of 12.");
    expect(command(["load"], TARGET).stdout).toContain("Added 0 of 12.");
    expect(await ours()).toHaveLength(12);
    const gone = command(["remove"], TARGET);
    expect(gone.stdout).toContain("Deleted 12. Hidden and kept 0");
    expect(await ours()).toHaveLength(0);
    expect(wrong.stderr + first.stdout + gone.stdout).not.toMatch(/postgresql:|127\.0\.0\.1|54422/);
  });
});

// --- Load -----------------------------------------------------------------------------------------

describe("loading the 12", () => {
  it("puts 3 in each of the four areas: 7 say yes, and the other five answers once each", async () => {
    await clear();
    const out = await load();
    expect(out.map((r) => r.outcome)).toEqual(Array(12).fill("added"));
    const rows = await ours();
    expect(rows).toHaveLength(12);
    for (const area of ["westlands", "kilimani", "karen", "cbd"]) expect(rows.filter((r) => r.area === area), area).toHaveLength(3);
    expect(rows.every((r) => r.inside && r.status === "live")).toBe(true);
    const scripts = rows.map((r) => r.script!);
    expect(scripts.filter((s) => s === "confirms")).toHaveLength(7);
    expect(scripts.filter((s) => s !== "confirms").sort()).toEqual(["asks_name", "counter", "full", "silent", "unsure"]);
  });

  it("labels every one, and gives none a number, site, page or picture", async () => {
    const rows = await ours();
    expect(new Set(rows.map((r) => r.name)).size).toBe(12);
    for (const r of rows) {
      expect(isMadeUpVenueName(r.name), r.name).toBe(true);
      expect(r.name.length, r.name).toBeLessThanOrEqual(40); // A one-line card can still cut the end off, so cards also say "Made-up venue" on its own line.
      expect([r.contacts, r.photos], r.name).toEqual([0, 0]);
    }
    const verdicts = await env.deps.db.service(null, (tx) => venueVerdicts(tx, IDS));
    expect(IDS.every((id) => verdicts.get(id) === true)).toBe(true);
  });

  it("stands each one within the 3 km the web's area filter reaches", async () => {
    for (const r of await ours()) expect(haversineKm(r, matchAreaName(r.area)!.centre), r.name).toBeLessThanOrEqual(3);
  });

  it("carries the label wherever the API gives the name: place page, search, booking list, plan link and booking", async () => {
    inSendingHours();
    const v = by("confirms");
    const c = await lockedPlan(env);
    const { place } = await c.org.client.call("getPlace", { params: { placeId: v.id } });
    expect(place).toMatchObject({ name: v.name, phone: null, whatsapp: null, website: null, instagram: null, photos: [] });
    expect(place.location).toBeTruthy(); // the map still has it
    const found = await (await c.org.raw("GET", `/places?q=${encodeURIComponent(v.name.split(" ")[0]!)}`)).text();
    expect(found).toContain(v.name);
    const list = await ok(c.org, "GET", "/tilly/booking/places");
    const listed = (list.places as { placeId: string; name: string }[]).filter((p) => IDS.includes(p.placeId));
    expect(listed).toHaveLength(12);
    expect(listed.every((p) => isMadeUpVenueName(p.name))).toBe(true);
    const id = await askTilly(c, v.id);
    await runUntil(c, id, "confirmed");
    const booking = await (await c.org.raw("GET", base(c.planId))).text();
    labelled(booking, v.name);

    // A friend who joins by the link, with a first name and no account.
    const { plan } = await c.org.client.call("createPlan", { body: { occasion: "dinner", preset: "simple", options: [v.id], ...tomorrowEvening() } });
    const guest = await signIn(env, { guest: "Test Guest" });
    await guest.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    labelled(await (await guest.raw("GET", `/plans/${plan.id}/pitches`)).text(), v.name);
  });

  it("carries the label in the message people get when the plan is on", async () => {
    const v = by("confirms");
    const org = await signIn(env);
    const friend = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", preset: "simple", options: [v.id], ...tomorrowEvening() } });
    await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    const push = new MockPush();
    await workerNotifier(env.deps, push).drain(100, { userId: friend.userId });
    labelled(await (await friend.raw("GET", "/me/activity")).text(), v.name);
  });

  it("running it again adds nothing and changes nothing", async () => {
    const before = [await ours(), await others()];
    expect((await load()).map((r) => r.outcome)).toEqual(Array(12).fill("already there"));
    expect([await ours(), await others()]).toEqual(before);
  });

  it("stands on no other place's spot, whether that place was there first or came later", async () => {
    await clear();
    const first = MADE_UP_VENUES[0]!;
    const before = await outsidePlace(`Standing First ${randomUUID().slice(0, 6)}`, first.near);
    await load();
    let rows = await ours();
    expect(rows.every((r) => r.neighbours === 0 && r.inside)).toBe(true);
    const moved = rows.find((r) => r.id === first.id)!;
    expect(Math.abs(moved.lat - first.near.lat) + Math.abs(moved.lng - first.near.lng)).toBeGreaterThan(0.0002);

    const second = rows.find((r) => r.id === MADE_UP_VENUES[9]!.id)!;
    const after = await outsidePlace(`Came Later ${randomUUID().slice(0, 6)}`, second);
    const out = await load();
    expect(out.filter((r) => r.outcome !== "already there").map((r) => [r.venue.id, r.outcome])).toEqual([[second.id, "moved off a real spot"]]);
    rows = await ours();
    expect(rows).toHaveLength(12);
    expect(rows.every((r) => r.neighbours === 0 && r.inside)).toBe(true);
    await env.admin.sql`delete from public.places where id = any(${[before, after]}::uuid[])`;
  });

  it("refuses, adding none, when a place already carries one of the names", async () => {
    await clear();
    const clash = await outsidePlace(MADE_UP_VENUES[11]!.name.replace(" (demo)", "").toUpperCase(), { lat: -1.3, lng: 36.79 });
    await expect(load()).rejects.toThrow(/already carry one of the made-up names/);
    expect(await ours()).toHaveLength(0);
    await env.admin.sql`delete from public.places where id = ${clash}`;
  });
});

// --- The answers ----------------------------------------------------------------------------------

describe("the venues answer from the program", () => {
  it("each kind of answer arrives through the worker, and nothing is sent to anyone outside", async () => {
    inSendingHours();
    await clear();
    await load();
    const ends = { confirms: "confirmed", counter: "counter_offered", full: "declined", asks_name: "confirmed", unsure: "confirmed", silent: "no_reply" };
    for (const [script, state] of Object.entries(ends)) {
      const c = await lockedPlan(env);
      const texts = env.sms.sent.length;
      const id = await askTilly(c, by(script).id);
      expect((await runUntil(c, id, state)).state, script).toBe(state);
      expect(env.sms.sent.length, script).toBe(texts);
      // The only trace of a message is its row: there is no number it could have gone to.
      const [n] = await env.admin.sql<{ withText: number }[]>`select count(*)::int as with_text from public.booking_messages
        where booking_id = ${id} and direction = 'outbound' and body is not null`;
      expect(n!.withText, script).toBe(0);
    }
  });
});

it("leaves a venue staff took down as it is", async () => {
  await clear();
  await load();
  const v = MADE_UP_VENUES[4]!;
  await env.admin.sql`update public.places set listing_status = 'removed' where id = ${v.id}`;
  await env.admin.sql`delete from public.demo_venues where place_id = ${v.id}`;
  const out = await load();
  expect(out.find((r) => r.venue.id === v.id)!.outcome).toBe("left removed (staff took it down)");
  expect((await ours()).find((r) => r.id === v.id)).toMatchObject({ status: "removed", script: null });
});

// --- Take away ------------------------------------------------------------------------------------

describe("taking them away", () => {
  it("deletes exactly the 12 when nothing points at them, and leaves every other place and demo venue", async () => {
    await clear();
    const stranger = await outsidePlace(`Another Demo ${randomUUID().slice(0, 6)} (demo)`, { lat: -1.3, lng: 36.79 });
    await env.admin.sql`insert into public.demo_venues (place_id, script, added_by) values (${stranger}, 'confirms', 'script')`;
    await load();
    const before = await others();
    expect(await remove()).toEqual({ deleted: 12, hidden: 0, requestsClosed: 0 });
    expect(await ours()).toHaveLength(0);
    expect(await others()).toEqual(before);
    expect(await remove()).toEqual({ deleted: 0, hidden: 0, requestsClosed: 0 });
    await env.admin.sql`delete from public.places where id = ${stranger}`;
  });

  it("keeps, hidden, a venue somebody reported, so the report still points at something", async () => {
    await clear();
    await load();
    const v = MADE_UP_VENUES[2]!;
    await env.admin.sql`insert into public.reports (target_table, target_id, reason) values ('places', ${v.id}, 'made-up test report')`;
    expect(await remove()).toEqual({ deleted: 11, hidden: 1, requestsClosed: 0 });
    expect((await ours()).map((x) => [x.id, x.status])).toEqual([[v.id, "hidden"]]);
    await env.admin.sql`delete from public.reports where target_id = ${v.id}`;
  });

  it("after bookings: keeps them as records, closes the open ones, and hides only the venues they point at", async () => {
    inSendingHours();
    await clear();
    await load();
    const booked = by("confirms");
    const waiting = by("silent");
    const own = MADE_UP_VENUES[1]!;
    const saved = MADE_UP_VENUES[3]!;

    const c1 = await lockedPlan(env);
    const confirmed = await askTilly(c1, booked.id);
    await runUntil(c1, confirmed, "confirmed");
    const c2 = await lockedPlan(env);
    const open = await askTilly(c2, waiting.id);
    const c3 = await lockedPlan(env);
    const mine = (await ok(c3.org, "POST", `/plans/${c3.planId}/bookings/self`, { route: "message", placeId: own.id, slot: c3.slot, partySize: 4 }, 201)).booking;
    // The venue never answered. The request can still be withdrawn, and a late yes could still have booked it.
    await runUntil(c2, open, "no_reply");
    const c4 = await signIn(env);
    await c4.client.call("createSave", { body: { placeId: saved.id } });

    const before = await others();
    const r = await remove();
    expect(r).toEqual({ deleted: 8, hidden: 4, requestsClosed: 2 });
    // Nothing of anyone's is gone: the same plans, pitches, saves and bookings.
    const after = await others();
    for (const k of ["places", "demoVenues", "bookings", "plans", "pitches", "saves"]) expect(after[k], k).toEqual(before[k]);
    expect(await bookingState(confirmed)).toBe("confirmed");
    expect(await bookingState(open)).toBe("withdrawn");
    expect(await bookingState(mine.id)).toBe("withdrawn");
    expect(await planStatus(env, c1.planId)).toBe("booked");
    expect(await planStatus(env, c2.planId)).toBe("locked");
    expect((await ours()).map((x) => [x.id, x.status, x.script])).toEqual([booked, own, saved, waiting].map((v) => [v.id, "hidden", null]).sort());
    // No scripted answer is still on its way, and none can be asked for.
    const [due] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.job_timers
      where fired_at is null and kind = 'demo_venue_delivery' and target_id = any(${[confirmed, open]}::uuid[])`;
    expect(due!.n).toBe(0);
    const list = await ok(c2.org, "GET", "/tilly/booking/places");
    expect((list.places as { placeId: string }[]).some((p) => IDS.includes(p.placeId))).toBe(false);
    expect((await call(c2.org, "POST", base(c2.planId), { placeId: waiting.id, slot: c2.slot, partySize: 4, tableName: "Testname" })).status).toBe(404);
    expect((await c2.org.raw("GET", `/places/${waiting.id}`)).status).toBe(404);

    // Loading again brings the same 12 back, without a second copy of any.
    const back = await load();
    expect(back.filter((x) => x.outcome === "added")).toHaveLength(8);
    expect(back.filter((x) => x.outcome === "put back")).toHaveLength(4);
    expect((await ours()).filter((x) => x.status === "live" && x.script)).toHaveLength(12);
    expect(await bookingState(confirmed)).toBe("confirmed");
  });
});
