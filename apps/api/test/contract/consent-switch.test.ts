/**
 * pex31: the consent record is the single switch. The database keeps
 * `taste_profiles.personalisation` equal to the person's latest `personalisation` answer, whoever
 * writes, and a "no" is in force on the very next request. Location off gives no distance from you.
 * Everything here is made up: invented people, fake phones and a test city with test places.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, signIn, testEnv, type Caller, type TestEnv } from "../helpers";

let env: TestEnv;
let city: string;
let citySlug: string;
let food: string[];
let wellness: string[];
const WORD = `Kivuli${randomUUID().slice(0, 6)}`;
const AT = new Date().toISOString();

/** The made-up city's centre, and a spot about 3 km north of it. */
const CENTRE = { lat: 0.5, lng: 35.5 };
const NORTH = { lat: 0.527, lng: 35.5 };

beforeAll(async () => {
  env = await testEnv();
  citySlug = `switch-${randomUUID().slice(0, 8)}`;
  const [c] = await env.admin.sql<{ id: string }[]>`
    insert into public.cities (slug, name, country, time_zone, currency, centre, launched)
    values (${citySlug}, 'Switch Test City', 'KE', 'Africa/Nairobi', 'KES',
            extensions.st_setsrid(extensions.st_makepoint(${CENTRE.lng}, ${CENTRE.lat}), 4326)::extensions.geography, false)
    returning id`;
  city = c!.id;
  // Food at the centre ranks first for anyone; wellness, a little further, only for someone who likes it.
  food = await places("food", CENTRE);
  wellness = await places("wellness", NORTH);
  await env.admin.sql`select ranking.refresh_places(${[...food, ...wellness]}::uuid[])`;
});
afterAll(async () => env.close());

async function places(category: string, spot: { lat: number; lng: number }): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) {
    const [p] = await env.admin.sql<{ id: string }[]>`
      insert into public.places (name, category, location, city_id, listing_status, booking_method)
      values (${`${WORD} ${category} ${i}`}, ${category},
              extensions.st_setsrid(extensions.st_makepoint(${spot.lng}, ${spot.lat}), 4326)::extensions.geography,
              ${city}, 'live', 'walk_in') returning id`;
    ids.push(p!.id);
  }
  return ids;
}

async function person() {
  const p = await signIn(env);
  await p.client.call("updateMe", { body: { declared18Plus: true } });
  return p;
}

type Type = "personalisation" | "location" | "contacts" | "microphone" | "notifications" | "sensitive_profile" | "marketing" | "whatsapp_reminders";

/** An answer through the app's own route. */
async function answer(p: Caller, granted: boolean, type: Type = "personalisation"): Promise<void> {
  await p.client.call("recordConsent", { body: { type, granted, wordingVersion: "v1", surface: "settings" } });
}

/** An answer written straight to the database, as a loader or another service would. */
async function row(userId: string, granted: boolean, type: Type = "personalisation"): Promise<void> {
  await env.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface)
                      values (${userId}, ${type}, ${granted}, 'v1', 'test')`;
}

/** A taste profile written straight to the database, asking for personalisation on. */
async function profile(userId: string, asks = true): Promise<void> {
  await env.admin.sql`insert into public.taste_profiles (user_id, category_weights, personalisation)
                      values (${userId}, ${env.admin.sql.json({ wellness: 1 })}, ${asks})`;
}

/** The copy: true, false, or null when the person has no profile. */
async function copy(userId: string): Promise<boolean | null> {
  const [r] = await env.admin.sql<{ personalisation: boolean }[]>`
    select personalisation from public.taste_profiles where user_id = ${userId}`;
  return r ? r.personalisation : null;
}

/** For You in the test city: the order and the scores, as the app receives them. */
async function forYou(p: Caller): Promise<[string, number][]> {
  const r = await p.client.call("getFeed", { params: { feed: "for_you" }, query: { city: citySlug, at: AT, pageSize: 50 } });
  return r.items.map((i) => [i.id, i.score]);
}

const ids = (order: [string, number][]) => order.map(([id]) => id);
const firstOf = (order: [string, number][], group: string[]) => ids(order).findIndex((id) => group.includes(id));

/** Starts a transaction that does `work`, then waits; `commit()` lets it finish. */
async function held(work: (sql: TestEnv["admin"]["sql"]) => Promise<unknown>) {
  let release!: () => void;
  let ready!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const started = new Promise<void>((r) => (ready = r));
  const done = env.admin.sql.begin(async (tx) => {
    await work(tx as unknown as TestEnv["admin"]["sql"]);
    ready();
    await gate;
  });
  await Promise.race([started, done]);
  return {
    commit: async () => {
      release();
      await done;
    },
  };
}

/** Runs `second` while `first` is still open, checks that it waits, then commits both. */
async function overlap(first: (sql: TestEnv["admin"]["sql"]) => Promise<unknown>, second: () => PromiseLike<unknown>): Promise<void> {
  const open = await held(first);
  let finished = false;
  const other = Promise.resolve(second()).then(() => {
    finished = true;
  });
  await new Promise((r) => setTimeout(r, 300));
  const waited = !finished;
  await open.commit();
  await other;
  expect(waited).toBe(true);
}

describe("the copy follows the consent record", () => {
  it("no answer is off, whatever the writer asked for", async () => {
    const a = await person();
    await profile(a.userId, true);
    expect(await copy(a.userId)).toBe(false);
    // The column's own default is true; it does not get through either.
    const b = await person();
    await env.admin.sql`insert into public.taste_profiles (user_id) values (${b.userId})`;
    expect(await copy(b.userId)).toBe(false);
  });

  it("a direct write cannot undo a no, the onboarding save included", async () => {
    const a = await person();
    await answer(a, false);
    await profile(a.userId, true);
    expect(await copy(a.userId)).toBe(false);
    await env.admin.sql`update public.taste_profiles set personalisation = true where user_id = ${a.userId}`;
    expect(await copy(a.userId)).toBe(false);
    await env.deps.db.service(a.userId, (tx) => tx`update public.taste_profiles set personalisation = true where user_id = ${a.userId}`);
    expect(await copy(a.userId)).toBe(false);

    // The onboarding save, first on a profile that is there, then making a new one.
    const save = (userId: string) =>
      env.deps.db.service(userId, (tx) => tx`select ranking.set_onboarding_taste(${userId}, ${tx.json({ food: 1 })}, '{}', true) as saved`);
    expect((await save(a.userId))[0]!.saved).toBe(true);
    expect(await copy(a.userId)).toBe(false);
    const b = await person();
    await answer(b, false);
    expect((await save(b.userId))[0]!.saved).toBe(true);
    expect(await copy(b.userId)).toBe(false);

    // The other way round too: after a yes, the copy is not for a writer to switch off.
    await answer(a, true);
    await env.admin.sql`update public.taste_profiles set personalisation = false where user_id = ${a.userId}`;
    expect(await copy(a.userId)).toBe(true);
  });

  it("a consent row written without the API updates the copy, and the latest answer wins", async () => {
    const a = await person();
    await row(a.userId, true);
    expect(await copy(a.userId)).toBeNull(); // no profile: nothing is made
    await profile(a.userId, false); // rows loaded after the answer
    expect(await copy(a.userId)).toBe(true);
    await row(a.userId, false);
    expect(await copy(a.userId)).toBe(false);
    await row(a.userId, true);
    expect(await copy(a.userId)).toBe(true);
    await env.deps.db.service(a.userId, (tx) => tx`
      insert into public.consents (user_id, type, granted, wording_version, surface)
      values (${a.userId}, 'personalisation', false, 'v1', 'test')`);
    expect(await copy(a.userId)).toBe(false);
  });

  it("another consent type never touches the copy", async () => {
    const a = await person();
    await profile(a.userId);
    const stamp = async () =>
      (await env.admin.sql<{ updatedAt: Date; personalisation: boolean }[]>`
        select updated_at, personalisation from public.taste_profiles where user_id = ${a.userId}`)[0]!;
    const others: Type[] = ["location", "contacts", "microphone", "notifications", "sensitive_profile", "marketing", "whatsapp_reminders"];
    for (const before of [false, true]) {
      if (before) await row(a.userId, true);
      const was = await stamp();
      expect(was.personalisation).toBe(before);
      for (const type of others) {
        await row(a.userId, true, type);
        await row(a.userId, false, type);
      }
      expect(await stamp()).toEqual(was);
    }
  });

  it("an answer and a profile made at the same moment still agree", async () => {
    // A "no" not yet committed while the profile is made.
    const a = await person();
    await row(a.userId, true);
    await overlap(
      (sql) => sql`insert into public.consents (user_id, type, granted, wording_version, surface) values (${a.userId}, 'personalisation', false, 'v1', 'test')`,
      () => env.admin.sql`insert into public.taste_profiles (user_id) values (${a.userId})`,
    );
    expect(await copy(a.userId)).toBe(false);

    // The profile not yet committed while the "no" arrives.
    const b = await person();
    await row(b.userId, true);
    await overlap(
      (sql) => sql`insert into public.taste_profiles (user_id) values (${b.userId})`,
      () => env.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface) values (${b.userId}, 'personalisation', false, 'v1', 'test')`,
    );
    expect(await copy(b.userId)).toBe(false);

    // A write to a profile that is there, while the "no" is not yet committed.
    const c = await person();
    await row(c.userId, true);
    await profile(c.userId);
    await overlap(
      (sql) => sql`insert into public.consents (user_id, type, granted, wording_version, surface) values (${c.userId}, 'personalisation', false, 'v1', 'test')`,
      () => env.admin.sql`update public.taste_profiles set personalisation = true where user_id = ${c.userId}`,
    );
    expect(await copy(c.userId)).toBe(false);
  });

  it("the backfill sets old rows from the latest answers", async () => {
    const [said_yes, said_no, never, back_again] = [await person(), await person(), await person(), await person()];
    await row(said_yes.userId, true);
    await row(said_no.userId, true);
    await row(said_no.userId, false);
    await row(back_again.userId, false);
    await row(back_again.userId, true);
    const sql = readFileSync(new URL("../../../../supabase/migrations/20261207120500_pex_07_consent_switch.sql", import.meta.url), "utf8");
    const backfill = /-- backfill:start\n([\s\S]*?)-- backfill:end/.exec(sql)?.[1];
    expect(backfill).toBeTruthy();
    const stale: [string, boolean][] = [[said_yes.userId, false], [said_no.userId, true], [never.userId, true], [back_again.userId, false]];
    await env.admin.sql.begin(async (tx) => {
      // Rows as they were before the migration: written with no trigger to correct them.
      await tx`alter table public.taste_profiles disable trigger taste_profiles_consent_copy`;
      for (const [userId, value] of stale) await tx`insert into public.taste_profiles (user_id, personalisation) values (${userId}, ${value})`;
      const read = async () => {
        const out: boolean[] = [];
        for (const [userId] of stale) {
          const [r] = await tx<{ personalisation: boolean }[]>`select personalisation from public.taste_profiles where user_id = ${userId}`;
          out.push(r!.personalisation);
        }
        return out;
      };
      expect(await read()).toEqual([false, true, true, false]);
      await tx.unsafe(backfill!);
      expect(await read()).toEqual([true, false, false, true]);
      await tx`alter table public.taste_profiles enable trigger taste_profiles_consent_copy`;
    });
  });

  it("nobody can read another person's answer through the function", async () => {
    const a = await person();
    const b = await person();
    await answer(b, true);
    for (const who of [b.userId, a.userId]) {
      await expect(env.deps.db.asUser(a.userId, (tx) => tx`select private.personalisation_on(${who}) as on`)).rejects.toMatchObject({ code: "42501" });
    }
    await expect(env.deps.db.asAnon((tx) => tx`select private.personalisation_on(${b.userId}) as on`)).rejects.toMatchObject({ code: "42501" });
    const [rights] = await env.admin.sql<{ anon: boolean; authenticated: boolean; service: boolean }[]>`
      select has_function_privilege('anon', 'private.personalisation_on(uuid)', 'execute') as anon,
             has_function_privilege('authenticated', 'private.personalisation_on(uuid)', 'execute') as authenticated,
             has_function_privilege('service_role', 'private.personalisation_on(uuid)', 'execute') as service`;
    expect(rights).toEqual({ anon: false, authenticated: false, service: false });
    // It still answers for its owner (the triggers and any security-definer ranking function).
    const [own] = await env.admin.sql<{ yes: boolean; never: boolean }[]>`
      select private.personalisation_on(${b.userId}) as yes, private.personalisation_on(${a.userId}) as never`;
    expect(own).toEqual({ yes: true, never: false });
  });
});

describe("the very next request (GET /feeds/for_you)", () => {
  it("no gives the non-personal order at once; yes gives the personal order again", async () => {
    const a = await person();
    await profile(a.userId);
    const signedOut = await forYou(caller(env));
    const plain = await forYou(a);
    expect(plain).toEqual(signedOut);
    expect(ids(plain)).toEqual(expect.arrayContaining([...food, ...wellness]));
    expect(firstOf(plain, food)).toBeLessThan(firstOf(plain, wellness));

    await answer(a, true);
    const personal = await forYou(a);
    expect(firstOf(personal, wellness)).toBeLessThan(firstOf(personal, food));

    await answer(a, false);
    expect(await forYou(a)).toEqual(signedOut);
    expect(await copy(a.userId)).toBeNull(); // a no through the app deletes the profile (C-PER)

    // Neither the onboarding save nor a direct write brings the personal order back.
    await env.deps.db.service(a.userId, (tx) => tx`select ranking.set_onboarding_taste(${a.userId}, ${tx.json({ wellness: 1 })}, '{}', true)`);
    await env.admin.sql`update public.taste_profiles set personalisation = true where user_id = ${a.userId}`;
    expect(await forYou(a)).toEqual(signedOut);

    await answer(a, true);
    expect(await forYou(a)).toEqual(personal);

    // A no written without the API counts on the next request too.
    await row(a.userId, false);
    expect(await forYou(a)).toEqual(signedOut);
  });
});

describe("For You uses no personal signal unless the answer is yes", () => {
  /** For You straight from the ranking function: kind, id, score and the reason shown on each card. */
  async function raw(viewer: string | null) {
    const req = env.admin.sql.json({ at: AT, city: citySlug, limit: 300 });
    return env.admin.sql<{ kind: string; id: string; score: number; reason: Record<string, unknown> }[]>`
      select kind, id, score, reason from ranking.feed(${viewer}::uuid, 'for_you', ${req}::jsonb)`;
  }
  const order = (rs: Awaited<ReturnType<typeof raw>>) => rs.map((r) => [r.kind, r.id, r.score]);
  const friendsCount = (rs: Awaited<ReturnType<typeof raw>>) => rs.filter((r) => r.reason && "bubble_people" in r.reason).length;

  /** A person with an own save, visit and Take, a friend they follow with a shared visit, a Take and a public list. */
  async function busyPerson() {
    const me = await person();
    const friend = await person();
    const today = new Date().toISOString().slice(0, 10);
    await env.admin.sql`insert into public.follows (follower_id, followed_id) values (${me.userId}, ${friend.userId})`;
    await env.admin.sql`insert into public.saves (user_id, place_id) values (${me.userId}, ${food[0]!})`;
    await env.admin.sql`insert into public.visits (user_id, place_id, visit_date, evidence) values (${me.userId}, ${wellness[1]!}, ${today}::date, 'self')`;
    await env.admin.sql`insert into public.takes (author_id, place_id, overall, body, status) values (${me.userId}, ${wellness[2]!}, 4, 'Own Take', 'live')`;
    await env.admin.sql`insert into public.visits (user_id, place_id, visit_date, evidence, shared) values (${friend.userId}, ${wellness[0]!}, ${today}::date, 'self', true)`;
    await env.admin.sql`insert into public.takes (author_id, place_id, overall, body, status) values (${friend.userId}, ${food[2]!}, 5, 'Friend Take', 'live')`;
    const [list] = await env.admin.sql<{ id: string }[]>`
      insert into public.collections (owner_id, title, is_public) values (${friend.userId}, 'Friend list', true) returning id`;
    for (const [i, pid] of [...food, ...wellness].entries()) {
      await env.admin.sql`insert into public.collection_items (collection_id, place_id, note, position) values (${list!.id}, ${pid}, 'A note', ${i})`;
    }
    return { me, friend };
  }

  it("never answered, and a no: the same ids and scores as signed out, and no friends count on any card", async () => {
    const { me, friend } = await busyPerson();
    const signedOut = await raw(null);
    expect(friendsCount(signedOut)).toBe(0);
    // Never answered: no consent row at all.
    const never = await raw(me.userId);
    expect(order(never)).toEqual(order(signedOut));
    expect(friendsCount(never)).toBe(0);
    // With a profile asking for yes but no answer on file: still no.
    await profile(me.userId, true);
    expect(order(await raw(me.userId))).toEqual(order(signedOut));
    // An explicit no, and the same through the API route.
    await answer(me, false);
    const no = await raw(me.userId);
    expect(order(no)).toEqual(order(signedOut));
    expect(friendsCount(no)).toBe(0);
    expect(await forYou(me)).toEqual(await forYou(caller(env)));
    // A friend who has also said no gets nothing different either.
    await answer(friend, false);
    expect(order(await raw(friend.userId))).toEqual(order(signedOut));
  });

  it("a yes keeps own and friends' signals, an empty taste profile included; a later no takes them away", async () => {
    const { me } = await busyPerson();
    const signedOut = await raw(null);
    await answer(me, true); // no taste profile at all: a yes with an empty profile
    const yes = await raw(me.userId);
    expect(order(yes)).not.toEqual(order(signedOut));
    expect(friendsCount(yes)).toBeGreaterThan(0);
    await answer(me, false);
    const no = await raw(me.userId);
    expect(order(no)).toEqual(order(signedOut));
    expect(friendsCount(no)).toBe(0);
  });
});

describe("location off gives no distance from you", () => {
  type Card = { from?: unknown; distance_km?: unknown; travel_min?: unknown };
  const where = (c: Card) => [c.from, c.distance_km, c.travel_min];

  it("search and the feed", async () => {
    const a = await person();
    // Standing where the wellness places are.
    const search = async (position: boolean) => {
      const r = await a.client.call("search", { query: { q: WORD, city: citySlug, at: AT, limit: 20, ...(position ? NORTH : {}) } });
      return Object.fromEntries(r.results.map((x) => [x.id, where(x.display as Card)]));
    };
    const feed = async (position: boolean) => {
      const r = await a.client.call("getFeed", { params: { feed: "for_you" }, query: { city: citySlug, at: AT, pageSize: 50, ...(position ? NORTH : {}) } });
      return Object.fromEntries(r.items.map((x) => [x.id, where(x.display as Card)]));
    };
    const here = wellness[0]!;

    for (const read of [search, feed]) {
      // Never asked: off. The position makes no difference and nothing is measured from the device.
      const without = await read(false);
      expect(without[here]![0]).toBe("city");
      expect(await read(true)).toEqual(without);

      await answer(a, true, "location");
      const on = await read(true);
      expect(on[here]!.slice(0, 2)).toEqual(["device", 0]);
      expect(on[food[0]!]![1]).toBeCloseTo(3, 0);

      await answer(a, false, "location");
      expect(await read(true)).toEqual(without);
      expect(Object.values(await read(true)).every(([from]) => from !== "device")).toBe(true);
    }
  });
});

describe("the match on a feed card carries a taste signal only for personalised answers (T23)", () => {
  /** Apps draw a match percentage only when `signals.taste` is a number. */
  async function tastes(p: Caller): Promise<(number | null)[]> {
    const r = await p.client.call("getFeed", { params: { feed: "for_you" }, query: { city: citySlug, at: AT, pageSize: 50 } });
    expect(r.items.length).toBeGreaterThan(0);
    return r.items.flatMap((i) => (i.match ? [i.match.signals.taste] : []));
  }

  it("none for a guest or a no; a number after a yes", async () => {
    const guest = await tastes(caller(env));
    expect(guest.length).toBeGreaterThan(0);
    expect(guest.every((t) => t === null)).toBe(true);
    const a = await person();
    await profile(a.userId);
    await answer(a, true);
    expect((await tastes(a)).some((t) => typeof t === "number")).toBe(true);
    await answer(a, false);
    expect((await tastes(a)).every((t) => t === null)).toBe(true);
  });
});
