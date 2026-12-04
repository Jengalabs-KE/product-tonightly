/**
 * The store reviewers' seed (scripts/seed-reviewer.ts): holds no real name or number, runs twice
 * cleanly, and gives the reviewer account no staff or venue role.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  REVIEWER_HANDLE,
  SEED_CREW,
  SEED_CREW_NAME,
  SEED_PLACES,
  SEED_PLANS,
  SEED_SAVES,
  SEED_TAKES,
  seedId,
  seedReviewer,
} from "../../scripts/seed-reviewer";
import { caller, expectApiError, seedPlaces, testEnv, type TestEnv } from "../helpers";

const SEED_FILE = new URL("../../scripts/seed-reviewer.ts", import.meta.url);
const PHONE = "+254000999001";
const CODE = "482913";

const FRESH_PHONE = "+254000999002";

let env: TestEnv;

/** Removes the demo world, so this file starts and ends clean however many times it is run on one database. */
async function resetDemoWorld(): Promise<void> {
  await env.admin.sql`delete from public.plans where title like '%(demo)'`;
  await env.admin.sql`delete from public.crews where name = ${SEED_CREW_NAME}`;
  await env.admin.sql`delete from public.places where source_ids ? 'seed'`;
  await env.admin.sql`
    delete from auth.users where id in (
      select id from public.users
       where handle like 'demo\\_%' or handle = ${REVIEWER_HANDLE}
          or phone_hash in (private.phone_hash(${PHONE}), private.phone_hash(${FRESH_PHONE})))`;
}

beforeAll(async () => {
  env = await testEnv({ reviewerLogin: { phone: PHONE, code: CODE } });
  await resetDemoWorld();
});
afterAll(async () => {
  await resetDemoWorld();
  await env.close();
});

/** Row counts of everything the seed owns, found by its fixed IDs and markers. */
async function counts(): Promise<Record<string, number>> {
  const [r] = await env.admin.sql<Record<string, number>[]>`
    select (select count(*) from public.users where handle like 'demo\\_%')::int as crew_users,
           (select count(*) from public.crews where name = ${SEED_CREW_NAME})::int as crews,
           (select count(*) from public.crew_members m join public.crews c on c.id = m.crew_id where c.name = ${SEED_CREW_NAME})::int as crew_members,
           (select count(*) from public.places where source_ids ? 'seed')::int as places,
           (select count(*) from public.plans where title like '%(demo)')::int as plans,
           (select count(*) from public.plan_members m join public.plans p on p.id = m.plan_id where p.title like '%(demo)')::int as plan_members,
           (select count(*) from public.pitches x join public.plans p on p.id = x.plan_id where p.title like '%(demo)')::int as pitches,
           (select count(*) from public.votes v join public.plans p on p.id = v.plan_id where p.title like '%(demo)')::int as votes,
           (select count(*) from public.plan_results x join public.plans p on p.id = x.plan_id where p.title like '%(demo)')::int as plan_results,
           (select count(*) from public.takes t join public.places pl on pl.id = t.place_id where pl.source_ids ? 'seed')::int as takes,
           (select count(*) from public.visits v join public.places pl on pl.id = v.place_id where pl.source_ids ? 'seed')::int as visits,
           (select count(*) from public.saves s join public.places pl on pl.id = s.place_id where pl.source_ids ? 'seed')::int as saves,
           (select count(*) from public.follows f join public.users u on u.id = f.followed_id where u.handle like 'demo\\_%')::int as follows`;
  return r!;
}

async function reviewerRoles(userId: string): Promise<{ staff: number; venue: number; claims: number; claimed: number }> {
  const [r] = await env.admin.sql<{ staff: number; venue: number; claims: number; claimed: number }[]>`
    select (select count(*) from public.staff_roles where user_id = ${userId})::int as staff,
           (select count(*) from public.venue_staff where user_id = ${userId})::int as venue,
           (select count(*) from public.venue_claims where user_id = ${userId})::int as claims,
           (select count(*) from public.places where claimed_by = ${userId})::int as claimed`;
  return r!;
}

describe("the seed holds no real name or number", () => {
  it("names the crew, the places and the plans as made up", () => {
    for (const p of SEED_CREW) {
      expect(p.handle, p.key).toMatch(/^demo_[a-z]+$/);
      expect(p.bio, p.key).toMatch(/^Made-up demo person\./);
    }
    for (const pl of SEED_PLACES) {
      expect(pl.name, pl.key).toMatch(/^Demo /);
      expect(pl.address, pl.key).toMatch(/^Demo Lane \d+$/);
      expect(pl.description, pl.key).toContain("Not a real place.");
    }
    for (const plan of SEED_PLANS) expect(plan.title, plan.key).toMatch(/\(demo\)$/);
    expect(SEED_CREW_NAME).toMatch(/\(demo\)$/);
    expect(REVIEWER_HANDLE).toBe("reviewer_demo");
  });

  it("refers only to people and places that the seed itself makes", () => {
    const people = new Set([...SEED_CREW.map((p) => p.key), "reviewer"]);
    const places = new Set(SEED_PLACES.map((p) => p.key));
    for (const plan of SEED_PLANS) {
      expect(people.has(plan.organiser), plan.key).toBe(true);
      for (const pi of plan.pitches) {
        expect(places.has(pi.place), `${plan.key}/${pi.place}`).toBe(true);
        expect(people.has(pi.by), `${plan.key}/${pi.by}`).toBe(true);
      }
      for (const who of [...Object.keys(plan.members), ...Object.keys(plan.votes)]) expect(people.has(who), `${plan.key}/${who}`).toBe(true);
      for (const byPlace of Object.values(plan.votes)) for (const place of Object.keys(byPlace)) expect(plan.pitches.some((p) => p.place === place), `${plan.key}/${place}`).toBe(true);
    }
    for (const t of SEED_TAKES) {
      expect(places.has(t.place), t.key).toBe(true);
      expect(people.has(t.by), t.key).toBe(true);
    }
    for (const s of SEED_SAVES) expect(places.has(s), s).toBe(true);
  });

  it("has no phone number, email address or web address anywhere in the file", () => {
    const text = readFileSync(SEED_FILE, "utf8");
    expect(text).not.toMatch(/\+\d{6,}/); // an international number
    expect(text).not.toMatch(/\b0[17]\d{8}\b/); // a Kenyan local number
    expect(text).not.toMatch(/\b\d{9,}\b/); // any long run of digits
    expect(text).not.toMatch(/[\w.-]+@[\w-]+\.[a-z]{2,}/i); // an email address
    expect(text).not.toMatch(/https?:\/\//i); // a web address
    // The reviewer's number is read from the settings at run time, not written here.
    expect(text).toContain("REVIEWER_LOGIN_PHONE");
  });

  it("gives every seeded ID from a fixed name, so a second run finds the same row", () => {
    expect(seedId("user:zuri")).toBe(seedId("user:zuri"));
    expect(seedId("user:zuri")).not.toBe(seedId("user:baraka"));
    expect(seedId("plan:friday-dinner")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("stores no phone and no email for any made-up person, and a number only for the reviewer", async () => {
    await seedReviewer(env.admin, { phone: PHONE, env: "test" });
    const crew = await env.admin.sql<{ handle: string; phoneHash: string | null; phoneEnc: Buffer | null; email: string | null }[]>`
      select handle, phone_hash, phone_enc, email from public.users where handle like 'demo\\_%'`;
    expect(crew).toHaveLength(SEED_CREW.length);
    for (const u of crew) expect(u, u.handle).toMatchObject({ phoneHash: null, phoneEnc: null, email: null });
    const [rev] = await env.admin.sql<{ id: string; handle: string | null; phoneHash: string | null }[]>`
      select id, handle, phone_hash from public.users where phone_hash = private.phone_hash(${PHONE})`;
    expect(rev!.handle).toBe(REVIEWER_HANDLE);
    expect(rev!.phoneHash).toMatch(/^[0-9a-f]{64}$/);
    // And nobody else in the seeded world has a number.
    const [others] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.users u
       where u.phone_hash is not null and (u.handle like 'demo\\_%')`;
    expect(others!.n).toBe(0);
  });
});

describe("the seed runs twice cleanly", () => {
  it("makes the world once, and the second run changes no count", async () => {
    const first = await seedReviewer(env.admin, { phone: PHONE, env: "test" });
    const afterFirst = await counts();
    // (The connection turns column names into camelCase.)
    expect(afterFirst).toEqual({
      crewUsers: SEED_CREW.length,
      crews: 1,
      crewMembers: SEED_CREW.length + 1,
      places: SEED_PLACES.length,
      plans: SEED_PLANS.length,
      planMembers: expect.any(Number),
      pitches: SEED_PLANS.reduce((n, p) => n + p.pitches.length, 0),
      votes: SEED_PLANS.reduce((n, p) => n + Object.values(p.votes).reduce((m, v) => m + Object.keys(v).length, 0), 0),
      planResults: SEED_PLANS.filter((p) => p.winner).length,
      takes: SEED_TAKES.length,
      visits: 4,
      saves: SEED_SAVES.length,
      follows: SEED_CREW.length,
    });

    const [authBefore] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from auth.users`;
    const second = await seedReviewer(env.admin, { phone: PHONE, env: "test" });
    expect(second.createdReviewerAccount).toBe(false);
    expect(second.reviewerId).toBe(first.reviewerId);
    expect(await counts()).toEqual(afterFirst);
    const [authAfter] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from auth.users`;
    expect(authAfter!.n).toBe(authBefore!.n); // no account is made twice

    // A third run, a week later, still finds the same rows and moves the dates on.
    const week = new Date(Date.now() + 7 * 86_400_000);
    const third = await seedReviewer(env.admin, { phone: PHONE, env: "test", now: week });
    expect(third.reviewerId).toBe(first.reviewerId);
    expect(await counts()).toEqual(afterFirst);
    const [plan] = await env.admin.sql<{ planDate: string }[]>`
      select plan_date::text as plan_date from public.plans where id = ${seedId("plan:friday-dinner")}`;
    expect(plan!.planDate).toBe(new Date(week.getTime() + 3 * 86_400_000).toISOString().slice(0, 10));
  });

  it("puts the demo back as it was after a reviewer has played with it", async () => {
    const { reviewerId } = await seedReviewer(env.admin, { phone: PHONE, env: "test" });
    const planId = seedId("plan:friday-dinner");
    const reviewerVote = await env.admin.sql<{ value: string }[]>`
      select v.value from public.votes v join public.pitches p on p.id = v.pitch_id
       where v.plan_id = ${planId} and v.user_id = ${reviewerId}`;
    // The reviewer's own seeded plan has no vote from them. A reviewer renames and cancels it, drops a
    // friend's Take and changes a friend's vote; the next run puts all of that back.
    expect(reviewerVote).toHaveLength(0);
    await env.admin.sql`update public.plans set title = 'Renamed by a reviewer', status = 'cancelled' where id = ${planId}`;
    await env.admin.sql`delete from public.takes where id = ${seedId("take:brunch-amara")}`;
    await env.admin.sql`update public.votes set value = 'pass' where plan_id = ${planId} and user_id = ${seedId("user:zuri")}`;
    await seedReviewer(env.admin, { phone: PHONE, env: "test" });
    const [p] = await env.admin.sql<{ title: string; status: string }[]>`select title, status from public.plans where id = ${planId}`;
    expect(p).toEqual({ title: "Friday dinner (demo)", status: "voting" });
    const [t] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.takes where id = ${seedId("take:brunch-amara")}`;
    expect(t!.n).toBe(1);
    const [v] = await env.admin.sql<{ value: string }[]>`
      select v.value from public.votes v join public.pitches p on p.id = v.pitch_id
       where v.plan_id = ${planId} and v.user_id = ${seedId("user:zuri")} and p.place_id = ${seedId("place:garden")}`;
    expect(v!.value).toBe("love");
  });

  it("leaves other people's rows alone", async () => {
    const [stranger] = await seedPlaces(env, 1);
    const [u] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.users where handle is null`;
    await seedReviewer(env.admin, { phone: PHONE, env: "test" });
    const [s] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.places where id = ${stranger!}`;
    expect(s!.n).toBe(1);
    const [u2] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.users where handle is null`;
    expect(u2!.n).toBe(u!.n);
  });

  it("makes the reviewer account when it does not exist yet, and finds it by number when it does", async () => {
    await seedReviewer(env.admin, { phone: PHONE, env: "test" }); // the first number takes the reviewer handle
    const fresh = FRESH_PHONE;
    const before = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.users where phone_hash = private.phone_hash(${fresh})`;
    expect(before[0]!.n).toBe(0);
    const r = await seedReviewer(env.admin, { phone: fresh, env: "test" });
    expect(r.createdReviewerAccount).toBe(true);
    // The first number keeps the reviewer handle; the new one is made without it rather than failing.
    const [u] = await env.admin.sql<{ handle: string | null; firstName: string }[]>`select handle, first_name from public.users where id = ${r.reviewerId}`;
    expect(u!.firstName).toBe("Reviewer");
    expect(u!.handle).toBeNull();
    expect((await seedReviewer(env.admin, { phone: fresh, env: "test" })).createdReviewerAccount).toBe(false);
  });
});

describe("the reviewer account holds no staff or venue role", () => {
  it("has none after the seed, and none after signing in with the fixed code", async () => {
    const { reviewerId } = await seedReviewer(env.admin, { phone: PHONE, env: "test" });
    expect(await reviewerRoles(reviewerId)).toEqual({ staff: 0, venue: 0, claims: 0, claimed: 0 });
    await env.admin.sql`delete from public.rate_limits`;
    const c = caller(env);
    await c.client.call("otpStart", { body: { phone: PHONE } });
    const s = await c.client.call("otpVerify", { body: { phone: PHONE, code: CODE } });
    expect(s.user.id).toBe(reviewerId);
    expect(s.user.staffRoles).toEqual([]);
    expect(await reviewerRoles(reviewerId)).toEqual({ staff: 0, venue: 0, claims: 0, claimed: 0 });
    c.token = s.accessToken;
    await expectApiError(c.client.call("staffListRoles"), 403);
  });

  it("shows a lived-in app to the reviewer: the crew, the plans and the friends' Takes", async () => {
    await seedReviewer(env.admin, { phone: PHONE, env: "test" });
    await env.admin.sql`delete from public.rate_limits`;
    const c = caller(env);
    await c.client.call("otpStart", { body: { phone: PHONE } });
    const s = await c.client.call("otpVerify", { body: { phone: PHONE, code: CODE } });
    c.token = s.accessToken;
    const crews = await c.client.call("listCrews");
    expect(crews.crews.map((x) => x.name)).toContain(SEED_CREW_NAME);
    const plans = await c.client.call("listPlans", { query: {} });
    expect(plans.plans.map((x) => x.title)).toEqual(expect.arrayContaining(SEED_PLANS.map((p) => p.title)));
    // Each plan opens, through the same contract check the app's own calls go through.
    for (const p of SEED_PLANS) await c.client.call("getPlan", { params: { planId: seedId(`plan:${p.key}`) } });
    // The friends' Takes show on a place, and the reviewer's own show on their profile.
    const onPlace = await c.raw("GET", `/places/${seedId("place:brunch")}/takes`);
    expect(onPlace.status).toBe(200);
    expect(JSON.stringify(await onPlace.json())).toContain("Best view of the week");
    const mine = await c.raw("GET", "/me/takes");
    expect(mine.status).toBe(200);
    expect(JSON.stringify(await mine.json())).toContain("Pancakes were great");
    // Saved is not empty.
    const saved = await c.raw("GET", "/me/saves");
    expect(saved.status).toBe(200);
    const savedPlaces = ((await saved.json()) as { saves: { placeId: string }[] }).saves.map((s) => s.placeId).sort();
    expect(savedPlaces).toEqual(SEED_SAVES.map((k) => seedId(`place:${k}`)).sort());
  });

  it("refuses to seed an account that holds a staff role, and writes nothing", async () => {
    const { reviewerId } = await seedReviewer(env.admin, { phone: PHONE, env: "test" });
    const [before] = await env.admin.sql<{ t: string }[]>`select updated_at::text as t from public.crews where name = ${SEED_CREW_NAME}`;
    const counted = await counts();
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${reviewerId}, 'curator')`;
    try {
      await expect(seedReviewer(env.admin, { phone: PHONE, env: "test" })).rejects.toThrow(/holds a staff or venue role/);
    } finally {
      await env.admin.sql`delete from public.staff_roles where user_id = ${reviewerId}`;
    }
    const [after] = await env.admin.sql<{ t: string }[]>`select updated_at::text as t from public.crews where name = ${SEED_CREW_NAME}`;
    expect(after!.t).toBe(before!.t);
    expect(await counts()).toEqual(counted);
  });

  it("refuses to seed an account that holds a venue role, claim or claimed place", async () => {
    const { reviewerId } = await seedReviewer(env.admin, { phone: PHONE, env: "test" });
    const [placeId, otherId] = await seedPlaces(env, 2);
    const grants: [string, () => Promise<unknown>, () => Promise<unknown>][] = [
      [
        "venue staff",
        () => env.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${placeId!}, ${reviewerId}, 'owner')`,
        () => env.admin.sql`delete from public.venue_staff where user_id = ${reviewerId}`,
      ],
      [
        "venue claim",
        () => env.admin.sql`insert into public.venue_claims (place_id, user_id, method, status, terms_version) values (${placeId!}, ${reviewerId}, 'code', 'pending', 'v1')`,
        () => env.admin.sql`delete from public.venue_claims where user_id = ${reviewerId}`,
      ],
      [
        "claimed place",
        () => env.admin.sql`update public.places set claimed_by = ${reviewerId} where id = ${otherId!}`,
        () => env.admin.sql`update public.places set claimed_by = null where id = ${otherId!}`,
      ],
    ];
    for (const [name, add, remove] of grants) {
      await add();
      try {
        await expect(seedReviewer(env.admin, { phone: PHONE, env: "test" }), name).rejects.toThrow(/holds a staff or venue role/);
      } finally {
        await remove();
      }
    }
    expect(await reviewerRoles(reviewerId)).toEqual({ staff: 0, venue: 0, claims: 0, claimed: 0 });
  });

  it("refuses an account that is being deleted", async () => {
    const { reviewerId } = await seedReviewer(env.admin, { phone: PHONE, env: "test" });
    await env.admin.sql`update public.users set status = 'deletion_pending' where id = ${reviewerId}`;
    try {
      await expect(seedReviewer(env.admin, { phone: PHONE, env: "test" })).rejects.toThrow(/deletion_pending/);
    } finally {
      await env.admin.sql`update public.users set status = 'active' where id = ${reviewerId}`;
    }
    await expect(seedReviewer(env.admin, { phone: PHONE, env: "test" })).resolves.toMatchObject({ reviewerId });
  });
});

describe("the guard sits on the write path", () => {
  it("writes nothing when called directly in a refused case, with or without confirm", async () => {
    await resetDemoWorld();
    const before = await counts();
    const usersBefore = (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.users`)[0]!.n;
    // The connected database is the test one, so these are env and database mismatches or unsafe envs.
    const refused: Array<string | undefined> = ["production", undefined, "local", "dev", "staging"];
    for (const e of refused) {
      for (const confirm of [false, true]) {
        await expect(seedReviewer(env.admin, { phone: PHONE, env: e, confirm }), `${e} ${confirm}`).rejects.toThrow(/refused/);
      }
    }
    expect(await counts()).toEqual(before);
    const usersAfter = (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.users`)[0]!.n;
    expect(usersAfter).toBe(usersBefore);
    const reviewerRows = (await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.users where phone_hash = private.phone_hash(${PHONE})`)[0]!.n;
    expect(reviewerRows).toBe(0);
  });

  it("allows the test env on this _test database, with or without confirm", async () => {
    await resetDemoWorld();
    await expect(seedReviewer(env.admin, { phone: PHONE, env: "test", confirm: true })).resolves.toMatchObject({ places: SEED_PLACES.length });
    await expect(seedReviewer(env.admin, { phone: PHONE, env: "test" })).resolves.toMatchObject({ places: SEED_PLACES.length });
  });
});
