/**
 * pt5a: the made-up weeks in a real database, read through the admin route, against the answers
 * written before the counting code (made-up-week.ts). Every word typed into the rows holds "Zzyzx",
 * so the answer can be searched for anything that should not be in it.
 */
import { randomUUID, createHash } from "node:crypto";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminApp } from "../../src/modules/admin";
import { FEEDBACK_MARK } from "../../src/modules/weekly/file";
import { ANON_KEY, AUTH_URL, authFetch, staffToken } from "../admin/fake-auth";
import { testEnv, type TestEnv } from "../helpers";
import { ANSWERS, PLANS, SMALL_ANSWERS, SMALL_PLANS, SMALL_WEEK, WEEK, type MadePlan } from "./made-up-week";

let env: TestEnv;
const people: string[] = [];
const planIds: string[] = [];
let staffId: string;

async function person(): Promise<string> {
  const id = randomUUID();
  const sql = env.admin.sql;
  await sql`insert into auth.users (id) values (${id})`;
  await sql`insert into public.users (id, handle, first_name)
            values (${id}, ${`zzyzx${id.replaceAll("-", "").slice(0, 16)}`}, 'Zzyzxfirst')
            on conflict (id) do update set first_name = excluded.first_name`;
  return id;
}

async function seed(p: MadePlan, placeId: string): Promise<void> {
  const sql = env.admin.sql;
  const [organiser, ...others] = people as [string, ...string[]];
  const created = new Date(p.created);
  const settings = {
    anonymous_pitches: false, open_voting: false, show_pitched_by: false, tilly_picks: true, anyone_with_link: true, approval_needed: false,
    ...(p.older ? {} : { loop: "v2" }),
    ...(p.way === "idecide" ? { i_decide: { show_name: false, suggestions: [] } } : {}),
  };
  const [plan] = await sql<{ id: string }[]>`
    insert into public.plans (kind, title, organiser_id, occasion, status, plan_date, proposed_window, settings, mode, shape, created_at)
    values (${p.party ? "party" : "plan"}, 'Zzyzx plan', ${organiser}, 'dinner', ${p.status}, '2025-03-20',
            tstzrange('2025-03-20T19:00:00+03:00', '2025-03-20T22:00:00+03:00', '[)'), ${sql.json(settings)},
            ${p.way === "full" && !p.older ? "open" : "simple"}, ${p.way === "rsvp" ? "rsvp" : "pick_place"}, ${created})
    returning id`;
  const planId = plan!.id;
  planIds.push(planId);

  const members = p.members ?? [];
  for (const [i, state] of members.entries()) {
    await sql`insert into public.plan_members (plan_id, user_id, state) values (${planId}, ${others[i]!}, ${state})`;
  }

  const guestIds: string[] = [];
  for (const guest of p.guests ?? []) {
    const token = guest === "named" ? null : createHash("sha256").update(randomUUID()).digest("hex");
    const [g] = await sql<{ id: string }[]>`
      insert into public.plan_guests (plan_id, kind, first_name, they_know, token_hash, state, joined_via, join_approved)
      values (${planId}, ${guest === "named" || guest === "chip" ? "named" : "light"}, 'Zzyzxguest', ${guest === "chip"}, ${token},
              ${guest === "named" ? "invited" : "in"}, ${guest === "named" ? "added_by_organiser" : "link"}, ${guest !== "waiting"})
      returning id`;
    guestIds.push(g!.id);
  }

  let pitchId: string | null = null;
  if (p.place !== false) {
    const [pitch] = await sql<{ id: string }[]>`
      insert into public.pitches (plan_id, place_id, pitched_by) values (${planId}, ${placeId}, ${organiser}) returning id`;
    pitchId = pitch!.id;
  }
  for (const voter of p.votes ?? []) {
    const userId = voter === "organiser" ? organiser : voter === "member" ? others[0]! : null;
    await sql`insert into public.votes (pitch_id, user_id, guest_id, value, kind)
              values (${pitchId}, ${userId}, ${voter === "guest" ? guestIds[0]! : null}, 'in', 'vote')`;
  }

  if (p.onAfter !== undefined) {
    const locks = [p.onAfter, ...(p.relockAfter ? [p.onAfter + p.relockAfter] : [])];
    for (const minutes of locks) {
      await sql`insert into public.plan_results (plan_id, locked_how, engine_version, weights_version, created_at)
                values (${planId}, 'organiser', 'made-up', 'made-up', ${new Date(created.getTime() + minutes * 60_000)})`;
    }
  }

  for (const [i, b] of (p.bookings ?? []).entries()) {
    const state = b.history.at(-1)!;
    const [booking] = await sql<{ id: string }[]>`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, table_name, code, confirmed_by)
      values (${planId}, ${placeId}, ${organiser}, ${i + 1}, ${b.route}, ${state}, '2025-03-20T19:00:00+03:00', 4, 'Zzyzx',
              ${`TNL-${randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase()}`}, ${state === "confirmed" ? "venue" : null})
      returning id`;
    for (const [n, to] of b.history.entries()) {
      await sql`insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause)
                values (${booking!.id}, ${planId}, ${n === 0 ? null : b.history[n - 1]!}, ${to}, 'user')`;
    }
  }
}

beforeAll(async () => {
  env = await testEnv();
  const sql = env.admin.sql;
  for (let i = 0; i < 22; i++) people.push(await person());
  staffId = await person();
  await sql`insert into public.staff_roles (user_id, role) values (${staffId}, 'ops')`;
  const [place] = await sql<{ id: string }[]>`
    insert into public.places (name, category, location, listing_status)
    values ('Zzyzx Place', 'food', extensions.st_setsrid(extensions.st_makepoint(36.8, -1.29), 4326)::extensions.geography, 'live')
    returning id`;
  for (const p of [...PLANS, ...SMALL_PLANS]) await seed(p, place!.id);
}, 120_000);

afterAll(async () => {
  await env.admin.sql`delete from public.bookings where plan_id = any(${planIds}::uuid[])`;
  await env.admin.sql`delete from public.plans where id = any(${planIds}::uuid[])`;
  await env.close();
});

async function read(week: string) {
  const app = adminApp(env.deps, { auth: { url: AUTH_URL, anonKey: ANON_KEY }, fetch: authFetch });
  const res = await app.request(`http://api.test/admin/weekly-summary?week=${week}`, {
    headers: { authorization: `Bearer ${await staffToken(staffId)}` },
  });
  const body = (await res.json()) as { ok: boolean; result: Record<string, unknown> & { summary: Record<string, unknown>; file: { name: string; text: string } } };
  expect(body, JSON.stringify(body).slice(0, 500)).toMatchObject({ ok: true });
  return body.result;
}

/** The counts alone: the week, the time and the fixed list are checked apart. */
const counts = ({ week: _w, madeAt: _m, notRecorded: _n, ...rest }: Record<string, unknown>) => rest;

describe("the made-up week", () => {
  it("every number matches the answers written first", async () => {
    expect(counts((await read(WEEK)).summary)).toEqual(ANSWERS);
  });

  it("is the same week whichever of its days is asked for", async () => {
    expect(counts((await read("2025-03-09")).summary)).toEqual(ANSWERS);
  });

  it("says fewer than 5 for the small totals of a week the size of the first test, and holds back all under them", async () => {
    expect(counts((await read(SMALL_WEEK)).summary)).toEqual(SMALL_ANSWERS);
  });

  it("says 0 started for a week with no plans, and shows no split of it", async () => {
    const { summary } = await read("2025-05-05");
    expect(summary).toMatchObject({ started: 0, reached: "held back", stopped: "held back", guests: { people: 0, plans: 0 }, bookings: { asked: 0, confirmed: 0 } });
  });

  it("makes a file with the same numbers, a place for feedback and what is not recorded", async () => {
    const { file, summary } = await read(WEEK);
    expect(file.name).toBe("plansy-week-2025-03-03.md");
    for (const line of [
      "| Started a plan | 26 |", '| Reached "It\'s on" | 16 |', '| Stopped before "It\'s on" | 10 |',
      "| Simply decide | 6 | 1 h 22 min |", "| Full vote | 5 | 10 h |", "| I decide | fewer than 5 | not shown (fewer than 5 plans) |",
      "| All | 16 | 2 h 30 min |", "| Under 1 hour | held back |", "| Plans with a guest | 8 |", "| No friend answered | 5 |", "| Fewer than 5 people | 13 |", "| People who joined as guests | 11 |",
      "| Asked for | 12 |", "| Confirmed | 7 |", "| Invite links opened, by people who did not join too | not recorded |",
      "## Feedback by screen", FEEDBACK_MARK,
    ]) expect(file.text, line).toContain(line);
    expect((summary.notRecorded as unknown[]).length).toBeGreaterThan(0);
    const small = (await read(SMALL_WEEK)).file.text;
    for (const line of ["| Started a plan | fewer than 5 |", '| Reached "It\'s on" | held back |', "| All | held back | held back |", "| Confirmed | held back |"]) {
      expect(small, line).toContain(line);
    }
  });

  it("holds no name, place, message or id", async () => {
    for (const week of [WEEK, SMALL_WEEK]) {
      const text = JSON.stringify(await read(week));
      expect(text).not.toMatch(/zzyzx/i);
      expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/i);
    }
  });

  it("is what the console reads", async () => {
    // Loaded by path: the console's files are compiled with the console's own TypeScript settings.
    const file = resolve(__dirname, "../../../admin/src/contract/weekly.ts");
    const theirs = (await import(/* @vite-ignore */ file)) as { weeklyReport: { safeParse(v: unknown): { success: boolean } } };
    expect(theirs.weeklyReport.safeParse(await read(WEEK)).success).toBe(true);
  });
});
