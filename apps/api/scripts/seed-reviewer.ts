/**
 * Fills the store reviewers' account with a lived-in app: a made-up crew, a few made-up places and
 * three plans (one being voted on, one locked, one that already happened) with takes and visits.
 *
 *   pnpm --filter @tonightly/api exec tsx scripts/seed-reviewer.ts [--confirm]
 *
 * Reads DATABASE_URL (no default), TONIGHTLY_ENV, REVIEWER_LOGIN_PHONE and REVIEWER_LOGIN_CODE (the
 * same values the API runs with; docs/ops/reviewer-login.md).
 *
 * STAGING AND TEST ONLY. It runs when TONIGHTLY_ENV=staging and the connected database is
 * `tonightly_staging` (and --confirm is given), or when TONIGHTLY_ENV=test and the database name ends
 * in `_test`. Anything else is refused, with nothing written: production, unset, local, unknown, a
 * mismatch, the shared `postgres` database. The check lives in `seedReviewer` itself and decides by
 * `select current_database()`. --confirm never overrides a refusal.
 *
 * - Safe to run twice. Every row has a fixed ID made from a fixed name, so a second run finds the
 *   rows and puts them back as they were, with the dates moved to this week. That is also how to
 *   reset the demo after a reviewer has played with it.
 * - Holds no real name and no real number. The crew are made-up first names with a `demo_` handle
 *   and no phone, the places are called "Demo ...", and the reviewer's number comes from the
 *   settings at run time, never from this file.
 * - Gives the reviewer account no staff or venue role, and refuses to run if it already has one.
 * - One transaction: if anything fails, nothing is written.
 */
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { parseReviewerLogin } from "../src/config";
import { connect, type Db, type Tx } from "../src/lib/db";
import { createAccount, holdsPrivilegedRole } from "../src/modules/auth/accounts";

/** A fixed UUID for a fixed name, so a second run finds the same row (RFC 4122 style, from SHA-1). */
export function seedId(key: string): string {
  const h = createHash("sha1").update(`plansy-reviewer-seed:${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export const REVIEWER_HANDLE = "reviewer_demo";
export const REVIEWER_NAME = "Reviewer";

type VoteValue = "love" | "in" | "maybe" | "pass";

export interface SeedPerson {
  key: string;
  firstName: string;
  handle: string;
  bio: string;
  persona: "student" | "young_professional" | "founder_exec" | "family" | "visitor";
}

export interface SeedPlace {
  key: string;
  name: string;
  category: "food" | "drinks" | "nightlife" | "culture" | "wellness";
  subcategory: string;
  lng: number;
  lat: number;
  address: string;
  locality: string;
  pricePerHeadMinor: number;
  groupCapacity: number;
  description: string;
}

export interface SeedPlan {
  key: string;
  title: string;
  occasion: string;
  organiser: string; // a person key, or "reviewer"
  status: "voting" | "locked" | "happened";
  /** Days from today for the plan's date (negative = past). */
  dayOffset: number;
  /** Pitched places, in order. */
  pitches: { place: string; by: string; note: string }[];
  /** Who answered what: person key (or "reviewer") -> state. */
  members: Record<string, "in" | "maybe" | "out" | "invited">;
  /** Votes: person key (or "reviewer") -> value per pitched place key. */
  votes: Record<string, Record<string, VoteValue>>;
  /** The winning place, for a locked or finished plan. */
  winner?: string;
}

export const SEED_CREW: SeedPerson[] = [
  { key: "zuri", firstName: "Zuri", handle: "demo_zuri", bio: "Made-up demo person. Always first to suggest the rooftop.", persona: "young_professional" },
  { key: "baraka", firstName: "Baraka", handle: "demo_baraka", bio: "Made-up demo person. Votes for whatever has nyama choma.", persona: "founder_exec" },
  { key: "imani", firstName: "Imani", handle: "demo_imani", bio: "Made-up demo person. Reads every review before booking.", persona: "student" },
  { key: "kito", firstName: "Kito", handle: "demo_kito", bio: "Made-up demo person. Here for the live music.", persona: "young_professional" },
  { key: "amara", firstName: "Amara", handle: "demo_amara", bio: "Made-up demo person. Brunch is a personality.", persona: "family" },
];

export const SEED_CREW_NAME = "Friday Crew (demo)";

export const SEED_PLACES: SeedPlace[] = [
  { key: "garden", name: "Demo Garden Kitchen", category: "food", subcategory: "restaurant", lng: 36.8031, lat: -1.2641, address: "Demo Lane 1", locality: "Westlands", pricePerHeadMinor: 250000, groupCapacity: 12, description: "A made-up garden restaurant for the app store review. Not a real place." },
  { key: "rooftop", name: "Demo Rooftop Bar", category: "drinks", subcategory: "bar", lng: 36.8118, lat: -1.2683, address: "Demo Lane 2", locality: "Westlands", pricePerHeadMinor: 180000, groupCapacity: 20, description: "A made-up rooftop bar for the app store review. Not a real place." },
  { key: "nyama", name: "Demo Nyama Corner", category: "food", subcategory: "grill", lng: 36.8267, lat: -1.2921, address: "Demo Lane 3", locality: "CBD", pricePerHeadMinor: 120000, groupCapacity: 16, description: "A made-up grill for the app store review. Not a real place." },
  { key: "jazz", name: "Demo Jazz Cellar", category: "nightlife", subcategory: "live music", lng: 36.7872, lat: -1.3009, address: "Demo Lane 4", locality: "Kilimani", pricePerHeadMinor: 200000, groupCapacity: 30, description: "A made-up live music venue for the app store review. Not a real place." },
  { key: "coffee", name: "Demo Coffee Lab", category: "food", subcategory: "cafe", lng: 36.7745, lat: -1.2847, address: "Demo Lane 5", locality: "Lavington", pricePerHeadMinor: 60000, groupCapacity: 8, description: "A made-up cafe for the app store review. Not a real place." },
  { key: "brunch", name: "Demo Seaview Brunch", category: "food", subcategory: "brunch", lng: 36.8352, lat: -1.3187, address: "Demo Lane 6", locality: "Karen", pricePerHeadMinor: 160000, groupCapacity: 14, description: "A made-up brunch spot for the app store review. Not a real place." },
  { key: "arcade", name: "Demo Arcade Lounge", category: "nightlife", subcategory: "games bar", lng: 36.8204, lat: -1.2578, address: "Demo Lane 7", locality: "Parklands", pricePerHeadMinor: 90000, groupCapacity: 24, description: "A made-up games bar for the app store review. Not a real place." },
  { key: "spa", name: "Demo Calm Spa", category: "wellness", subcategory: "spa", lng: 36.7991, lat: -1.2755, address: "Demo Lane 8", locality: "Riverside", pricePerHeadMinor: 300000, groupCapacity: 6, description: "A made-up spa for the app store review. Not a real place." },
];

export const SEED_PLANS: SeedPlan[] = [
  {
    key: "friday-dinner",
    title: "Friday dinner (demo)",
    occasion: "dinner",
    organiser: "reviewer",
    status: "voting",
    dayOffset: 3,
    pitches: [
      { place: "garden", by: "zuri", note: "Quiet enough to talk, good for a group." },
      { place: "nyama", by: "baraka", note: "Big tables and a short wait." },
      { place: "rooftop", by: "reviewer", note: "Drinks first, then food downstairs." },
    ],
    members: { zuri: "in", baraka: "in", imani: "maybe", kito: "invited", amara: "in" },
    votes: {
      zuri: { garden: "love", nyama: "maybe", rooftop: "in" },
      baraka: { nyama: "love", garden: "in", rooftop: "pass" },
      imani: { garden: "in", rooftop: "maybe" },
      amara: { garden: "love", rooftop: "in" },
    },
  },
  {
    key: "saturday-live",
    title: "Saturday live music (demo)",
    occasion: "night_out",
    organiser: "zuri",
    status: "locked",
    dayOffset: 1,
    pitches: [
      { place: "jazz", by: "kito", note: "Live band from 9." },
      { place: "arcade", by: "zuri", note: "Games after the show." },
    ],
    members: { zuri: "in", baraka: "in", imani: "in", kito: "in", amara: "maybe", reviewer: "in" },
    votes: {
      zuri: { jazz: "love", arcade: "in" },
      baraka: { jazz: "in", arcade: "maybe" },
      imani: { jazz: "in" },
      kito: { jazz: "love", arcade: "pass" },
      reviewer: { jazz: "in", arcade: "maybe" },
    },
    winner: "jazz",
  },
  {
    key: "last-sunday-brunch",
    title: "Sunday brunch (demo)",
    occasion: "brunch",
    organiser: "reviewer",
    status: "happened",
    dayOffset: -6,
    pitches: [
      { place: "brunch", by: "amara", note: "Pancakes and a view." },
      { place: "coffee", by: "imani", note: "Quick coffee first." },
    ],
    members: { amara: "in", imani: "in", baraka: "out", zuri: "in" },
    votes: {
      amara: { brunch: "love", coffee: "in" },
      imani: { brunch: "in", coffee: "love" },
      zuri: { brunch: "in", coffee: "maybe" },
      reviewer: { brunch: "love", coffee: "in" },
    },
    winner: "brunch",
  },
];

export const SEED_TAKES: { key: string; place: string; by: string; overall: number; body: string; daysAgo: number; tags: string[] }[] = [
  { key: "brunch-reviewer", place: "brunch", by: "reviewer", overall: 4.5, body: "Pancakes were great and the table for six was ready when we got there. Service slowed down once it filled up.", daysAgo: 5, tags: ["brunch", "good-for-groups"] },
  { key: "brunch-amara", place: "brunch", by: "amara", overall: 5, body: "Best view of the week. Book ahead for a Sunday.", daysAgo: 5, tags: ["brunch", "view"] },
  { key: "brunch-imani", place: "brunch", by: "imani", overall: 4, body: "Good value for brunch. Coffee was only fine.", daysAgo: 4, tags: ["brunch", "value"] },
  { key: "garden-zuri", place: "garden", by: "zuri", overall: 4.5, body: "Calm garden, easy to talk. The grilled fish is the one to order.", daysAgo: 12, tags: ["dinner", "quiet"] },
  { key: "garden-baraka", place: "garden", by: "baraka", overall: 4, body: "Nice setting. Portions are small if you came hungry.", daysAgo: 9, tags: ["dinner"] },
  { key: "nyama-baraka", place: "nyama", by: "baraka", overall: 5, body: "Proper nyama choma, big tables, no fuss.", daysAgo: 14, tags: ["grill", "good-for-groups"] },
  { key: "rooftop-zuri", place: "rooftop", by: "zuri", overall: 4, body: "Views are the point. Go before sunset.", daysAgo: 20, tags: ["drinks", "view"] },
  { key: "jazz-kito", place: "jazz", by: "kito", overall: 5, body: "Tight band, small room, loud in a good way.", daysAgo: 16, tags: ["live-music"] },
  { key: "coffee-imani", place: "coffee", by: "imani", overall: 4.5, body: "Quiet corners and strong coffee. Good for a catch-up.", daysAgo: 8, tags: ["cafe", "quiet"] },
  { key: "arcade-kito", place: "arcade", by: "kito", overall: 3.5, body: "Fun games, but it gets crowded after nine.", daysAgo: 11, tags: ["games"] },
];

/** Places the reviewer has saved, so Saved is not empty. */
export const SEED_SAVES = ["rooftop", "jazz", "spa"];

export interface SeedReport {
  reviewerId: string;
  crew: number;
  places: number;
  plans: number;
  takes: number;
  createdReviewerAccount: boolean;
}

export const STAGING_DATABASE = "tonightly_staging";

export class SeedRefusedError extends Error {
  constructor(reason: string) {
    super(`seed-reviewer: refused. ${reason}`);
    this.name = "SeedRefusedError";
  }
}

export type SeedTargetVerdict = { ok: true } | { ok: false; reason: string };

/**
 * Decides whether the demo seed may run. Two cases only:
 *  - TONIGHTLY_ENV=staging and the database is `tonightly_staging` (and --confirm was given);
 *  - TONIGHTLY_ENV=test and the database name ends in `_test`.
 * Everything else is refused: production, unset, local, unknown values, a mismatch, the shared
 * `postgres` database. `confirm` never turns a refusal into a yes.
 */
export function checkSeedTarget(a: { env: string | undefined; database: string | undefined; confirm: boolean }): SeedTargetVerdict {
  const env = a.env?.trim();
  const db = a.database;
  if (!env) return { ok: false, reason: "TONIGHTLY_ENV is not set. The demo seed runs only on staging or test." };
  if (!db) return { ok: false, reason: "The database name could not be read." };
  if (env === "staging") {
    if (db !== STAGING_DATABASE) {
      return { ok: false, reason: `TONIGHTLY_ENV is staging but the database is "${db}", not "${STAGING_DATABASE}".` };
    }
    if (!a.confirm) {
      return { ok: false, reason: "This writes demo people, places and plans to staging. Run it again with --confirm if that is what you want." };
    }
    return { ok: true };
  }
  if (env === "test") {
    if (!db.endsWith("_test")) {
      return { ok: false, reason: `TONIGHTLY_ENV is test but the database "${db}" does not end in _test.` };
    }
    return { ok: true };
  }
  return { ok: false, reason: `TONIGHTLY_ENV is "${env}". The demo seed runs only on staging or test, never on production.` };
}

const dayIso = (now: Date, offset: number): string => new Date(now.getTime() + offset * 86_400_000).toISOString().slice(0, 10);

/** Tonight-ish window (Nairobi evening, UTC+3) on the plan's day. */
function windowFor(now: Date, offset: number): { start: string; end: string } {
  const day = dayIso(now, offset);
  return { start: `${day}T16:30:00.000Z`, end: `${day}T19:00:00.000Z` };
}

/**
 * Seeds the reviewer's world. `phone` is the reviewer's number (E.164, in the fixture range). The
 * account is found by that number, or made if it does not exist yet. Throws, writing nothing, if the
 * account holds a staff or venue role or is being deleted.
 */
export async function seedReviewer(
  db: Db,
  a: { phone: string; now?: Date; env: string | undefined; confirm?: boolean },
): Promise<SeedReport> {
  const now = a.now ?? new Date();
  return db.service(null, async (tx): Promise<SeedReport> => {
    // The guard comes first, inside the transaction, before any write. It goes by the database the
    // connection is really on, not by the URL.
    const [cur] = await tx<{ name: string }[]>`select current_database() as name`;
    const verdict = checkSeedTarget({ env: a.env, database: cur?.name, confirm: a.confirm ?? false });
    if (!verdict.ok) throw new SeedRefusedError(verdict.reason);

    const [city] = await tx<{ id: string }[]>`select id from public.cities where slug = 'nairobi'`;
    if (!city) throw new Error("seed-reviewer: the Nairobi city row is missing. Run the database migrations first.");

    const { id: reviewerId, created } = await ensureReviewer(tx, a.phone, city.id);
    const ids: Record<string, string> = { reviewer: reviewerId };

    // The crew: made-up people with no phone and no email.
    for (const p of SEED_CREW) {
      const id = seedId(`user:${p.key}`);
      ids[p.key] = id;
      const [exists] = await tx<{ id: string }[]>`select id from public.users where id = ${id}`;
      if (!exists) {
        await tx`select private.create_auth_anchor(${id})`;
        await tx`insert into public.users (id, kind, first_name, handle, city_id, declared_18_plus, language)
                 values (${id}, 'member', ${p.firstName}, ${p.handle}, ${city.id}, true, 'en')`;
      } else {
        await tx`update public.users set first_name = ${p.firstName}, handle = ${p.handle}, city_id = ${city.id},
                        declared_18_plus = true, status = 'active', deleted_at = null, updated_at = now()
                  where id = ${id}`;
      }
      await tx`insert into public.user_profiles (user_id, bio, persona)
               values (${id}, ${p.bio}, ${p.persona})
               on conflict (user_id) do update set bio = excluded.bio, persona = excluded.persona, updated_at = now()`;
      // Friends are people who follow each other.
      await tx`insert into public.follows (follower_id, followed_id) values (${reviewerId}, ${id}), (${id}, ${reviewerId})
               on conflict do nothing`;
    }

    // The crew itself. The reviewer owns it.
    const crewId = seedId("crew:friday");
    await tx`insert into public.crews (id, name, created_by, city_id) values (${crewId}, ${SEED_CREW_NAME}, ${reviewerId}, ${city.id})
             on conflict (id) do update set name = excluded.name, created_by = excluded.created_by, city_id = excluded.city_id,
                                             deleted_at = null, updated_at = now()`;
    await tx`insert into public.crew_members (crew_id, user_id, role) values (${crewId}, ${reviewerId}, 'owner')
             on conflict (crew_id, user_id) do update set role = 'owner', updated_at = now()`;
    for (const p of SEED_CREW) {
      await tx`insert into public.crew_members (crew_id, user_id, role) values (${crewId}, ${ids[p.key]!}, 'member')
               on conflict (crew_id, user_id) do update set role = 'member', updated_at = now()`;
    }
    // Only the current reviewer account owns the crew (an earlier reviewer account may still be in it).
    await tx`update public.crew_members set role = 'member', updated_at = now()
              where crew_id = ${crewId} and user_id <> ${reviewerId} and role = 'owner'`;

    // Made-up places, all in Nairobi.
    const open = tx.json(Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), ["10:00-23:00"]])));
    for (const pl of SEED_PLACES) {
      const id = seedId(`place:${pl.key}`);
      ids[`place:${pl.key}`] = id;
      await tx`
        insert into public.places (id, name, category, subcategory, location, address, locality, country, hours, source_ids,
                                   status, city_id, price_per_head_minor, currency, booking_method, group_capacity, description,
                                   listing_status, last_verified)
        values (${id}, ${pl.name}, ${pl.category}, ${pl.subcategory},
                extensions.st_setsrid(extensions.st_makepoint(${pl.lng}, ${pl.lat}), 4326)::extensions.geography,
                ${pl.address}, ${pl.locality}, 'KE', ${open}, ${tx.json({ seed: `reviewer-demo-${pl.key}` })},
                'open', ${city.id}, ${pl.pricePerHeadMinor}, 'KES', 'walk_in', ${pl.groupCapacity}, ${pl.description}, 'live', now())
        on conflict (id) do update set name = excluded.name, category = excluded.category, subcategory = excluded.subcategory,
                location = excluded.location, address = excluded.address, locality = excluded.locality, hours = excluded.hours,
                status = 'open', city_id = excluded.city_id, price_per_head_minor = excluded.price_per_head_minor,
                group_capacity = excluded.group_capacity, description = excluded.description, listing_status = 'live',
                last_verified = now()`;
    }

    // Plans, their members, pitches and votes.
    for (const plan of SEED_PLANS) {
      const planId = seedId(`plan:${plan.key}`);
      const w = windowFor(now, plan.dayOffset);
      const deadline = new Date(now.getTime() + (plan.status === "voting" ? 2 : plan.dayOffset - 1) * 86_400_000).toISOString();
      await tx`
        insert into public.plans (id, organiser_id, crew_id, title, status, kind, occasion, city_id, plan_date, proposed_window, agreed_window, deadline)
        values (${planId}, ${ids[plan.organiser]!}, ${crewId}, ${plan.title}, ${plan.status}, 'plan', ${plan.occasion}, ${city.id},
                ${dayIso(now, plan.dayOffset)}, tstzrange(${w.start}::timestamptz, ${w.end}::timestamptz),
                ${plan.status === "voting" ? null : tx`tstzrange(${w.start}::timestamptz, ${w.end}::timestamptz)`}, ${deadline}::timestamptz)
        on conflict (id) do update set organiser_id = excluded.organiser_id, crew_id = excluded.crew_id, title = excluded.title,
                status = excluded.status, occasion = excluded.occasion, city_id = excluded.city_id, plan_date = excluded.plan_date,
                proposed_window = excluded.proposed_window, agreed_window = excluded.agreed_window, deadline = excluded.deadline,
                updated_at = now()`;
      // The database adds the organiser as a member only when the plan is first made. If the plan was
      // already there (a second run, or a new reviewer account after the old one was deleted), put
      // the organiser back as a member, and make sure nobody else keeps the organiser role.
      await tx`insert into public.plan_members (plan_id, user_id, role, state, answered_at)
               values (${planId}, ${ids[plan.organiser]!}, 'organiser', 'in', now())
               on conflict (plan_id, user_id) do update set role = 'organiser', state = 'in', join_approved = true, updated_at = now()`;
      await tx`update public.plan_members set role = 'member', updated_at = now()
                where plan_id = ${planId} and user_id <> ${ids[plan.organiser]!} and role = 'organiser'`;
      // Everyone else is added here.
      for (const [who, state] of Object.entries(plan.members)) {
        if (who === plan.organiser) continue;
        await tx`insert into public.plan_members (plan_id, user_id, role, state, answered_at)
                 values (${planId}, ${ids[who]!}, 'member', ${state}, ${state === "invited" ? null : tx`now()`})
                 on conflict (plan_id, user_id) do update set state = excluded.state, answered_at = excluded.answered_at, updated_at = now()`;
      }
      // Anyone who votes is a member (the database insists), so add voters that are not listed.
      for (const who of Object.keys(plan.votes)) {
        if (who === plan.organiser || who in plan.members) continue;
        await tx`insert into public.plan_members (plan_id, user_id, role, state, answered_at)
                 values (${planId}, ${ids[who]!}, 'member', 'in', now())
                 on conflict (plan_id, user_id) do nothing`;
      }
      const pitchIds: Record<string, string> = {};
      for (const pi of plan.pitches) {
        const pitchId = seedId(`pitch:${plan.key}:${pi.place}`);
        pitchIds[pi.place] = pitchId;
        await tx`insert into public.pitches (id, plan_id, place_id, pitched_by, note, source, status)
                 values (${pitchId}, ${planId}, ${ids[`place:${pi.place}`]!}, ${ids[pi.by]!}, ${pi.note}, 'search', 'active')
                 on conflict (id) do update set note = excluded.note, pitched_by = excluded.pitched_by, status = 'active', updated_at = now()`;
      }
      for (const [who, byPlace] of Object.entries(plan.votes)) {
        for (const [place, value] of Object.entries(byPlace)) {
          await tx`insert into public.votes (pitch_id, user_id, value, via)
                   values (${pitchIds[place]!}, ${ids[who]!}, ${value}, 'list')
                   on conflict (pitch_id, user_id) do update set value = excluded.value, updated_at = now()`;
        }
      }
      if (plan.winner) {
        const winning = pitchIds[plan.winner]!;
        await tx`insert into public.plan_results (id, plan_id, winning_pitch_id, runner_up_ids, locked_how, engine_version, weights_version)
                 values (${seedId(`result:${plan.key}`)}, ${planId}, ${winning},
                         ${plan.pitches.filter((p) => p.place !== plan.winner).map((p) => pitchIds[p.place]!)}::uuid[],
                         'all_voted', 'seed', 'seed')
                 on conflict (id) do update set winning_pitch_id = excluded.winning_pitch_id, runner_up_ids = excluded.runner_up_ids,
                                                updated_at = now()`;
        await tx`update public.plans set decided_pitch_id = ${winning} where id = ${planId}`;
      }
    }

    // A visit for each person who went to the brunch, and Takes (reviews) from across the crew.
    const brunchPlan = seedId("plan:last-sunday-brunch");
    for (const who of ["reviewer", "amara", "imani", "zuri"]) {
      await tx`insert into public.visits (id, user_id, place_id, plan_id, visit_date, evidence, shared)
               values (${seedId(`visit:brunch:${who}`)}, ${ids[who]!}, ${ids["place:brunch"]!}, ${brunchPlan}, ${dayIso(now, -6)}::date, 'self', true)
               on conflict (id) do update set user_id = excluded.user_id, visit_date = excluded.visit_date, shared = true, updated_at = now()`;
    }
    for (const t of SEED_TAKES) {
      await tx`insert into public.takes (id, place_id, author_id, overall, body, visited_on, language, tags, created_at)
               values (${seedId(`take:${t.key}`)}, ${ids[`place:${t.place}`]!}, ${ids[t.by]!}, ${t.overall}, ${t.body},
                       ${dayIso(now, -t.daysAgo)}::date, 'en', ${t.tags}::text[], ${new Date(now.getTime() - t.daysAgo * 86_400_000).toISOString()}::timestamptz)
               on conflict (id) do update set author_id = excluded.author_id, overall = excluded.overall, body = excluded.body, visited_on = excluded.visited_on,
                       tags = excluded.tags, status = 'live', deleted_at = null, created_at = excluded.created_at, updated_at = now()`;
    }
    for (const place of SEED_SAVES) {
      await tx`insert into public.saves (user_id, place_id) values (${reviewerId}, ${ids[`place:${place}`]!}) on conflict do nothing`;
    }

    return { reviewerId, crew: SEED_CREW.length, places: SEED_PLACES.length, plans: SEED_PLANS.length, takes: SEED_TAKES.length, createdReviewerAccount: created };
  });
}

/** Finds the reviewer account by number, or makes it. Refuses a privileged or half-deleted account. */
async function ensureReviewer(tx: Tx, phone: string, cityId: string): Promise<{ id: string; created: boolean }> {
  const [found] = await tx<{ id: string | null }[]>`select private.user_by_phone(${phone}) as id`;
  let id = found?.id ?? null;
  let created = false;
  if (id) {
    const [u] = await tx<{ status: string; deletedAt: Date | null }[]>`select status, deleted_at from public.users where id = ${id} for update`;
    if (u!.status !== "active" || u!.deletedAt) {
      throw new Error(`seed-reviewer: the reviewer account is ${u!.status === "active" ? "deleted" : u!.status}. Wait for the deletion to finish, then run this again.`);
    }
  } else {
    id = await createAccount(tx, { kind: "member", firstName: REVIEWER_NAME });
    await tx`select private.set_user_phone(${id}, ${phone})`;
    created = true;
  }
  if (await holdsPrivilegedRole(tx, id)) {
    throw new Error("seed-reviewer: the reviewer account holds a staff or venue role. It must not. Remove the role, then run this again.");
  }
  // The handle is unique. If another account already has it (an earlier reviewer number), leave that
  // account alone and keep this one without a handle.
  await tx`update public.users set kind = 'member', first_name = ${REVIEWER_NAME}, city_id = ${cityId},
                  handle = case when exists (select 1 from public.users o where o.handle = ${REVIEWER_HANDLE} and o.id <> ${id})
                                then handle else ${REVIEWER_HANDLE} end,
                  declared_18_plus = true, language = 'en', updated_at = now()
            where id = ${id}`;
  await tx`insert into public.user_profiles (user_id, bio, persona)
           values (${id}, 'Made-up demo account for the app store review.', 'young_professional')
           on conflict (user_id) do nothing`;
  return { id, created };
}

async function main(): Promise<void> {
  const confirm = process.argv.includes("--confirm");
  const env = process.env.TONIGHTLY_ENV;
  const reviewer = parseReviewerLogin(process.env);
  if (!reviewer) {
    console.error("seed-reviewer: set REVIEWER_LOGIN_PHONE and REVIEWER_LOGIN_CODE (the same values the API runs with).");
    process.exit(1);
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("seed-reviewer: set DATABASE_URL to the staging or test database. There is no default.");
    process.exit(1);
  }
  const db = connect(url, { max: 2 });
  try {
    const r = await seedReviewer(db, { phone: reviewer.phone, env, confirm });
    console.log(
      `seed-reviewer: done on ${env}. ${r.createdReviewerAccount ? "Made the reviewer account." : "Reviewer account already there."} ` +
        `Crew ${r.crew}, places ${r.places}, plans ${r.plans}, takes ${r.takes}.`,
    );
  } finally {
    await db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e: unknown) => {
    console.error(e instanceof SeedRefusedError ? e.message : `seed-reviewer failed: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  });
}
