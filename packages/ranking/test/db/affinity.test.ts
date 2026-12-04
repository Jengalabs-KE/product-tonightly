/**
 * Learned affinity (pex32) end to end on the database: a person's own records → the re-learn →
 * the stored rows → the order Explore gives. Everything is made up and rolled back, in a city of its
 * own. The switch is turned on inside each test's transaction only; it ships off.
 */
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AFFINITY_DEFAULTS,
  parseAffinitySettings,
  personaliseCandidates,
  readAffinity,
  relearnAffinity,
  type AffinityCandidate,
  type AffinityScore,
} from "../../src/affinity.js";
import { applyExploreRules, resolveExploreWindow } from "../../src/explore.js";
import { inTx, newPerson, openDb } from "./setup.js";

let db: pg.Client;
beforeAll(async () => {
  db = await openDb();
});
afterAll(async () => {
  await db?.end();
});

const one = async <T>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0] as T;
const idOf = async (sql: string, values: unknown[] = []) => (await one<{ id: string }>(sql, values)).id;

async function switchOn() {
  await db.query("update public.app_config set value = jsonb_set(value, '{enabled}', 'true') where key = 'ranking.affinity'");
}

/** Two answers in one transaction need their own times; in life the database clock sets them. */
async function answer(person: string, yes: boolean, minutesAgo = 0) {
  await db.query("alter table public.consents disable trigger consents_times");
  await db.query(
    `insert into public.consents (user_id, type, granted, wording_version, surface, at, created_at)
     values ($1, 'personalisation', $2, 'v-test', 'test', now() - make_interval(mins => $3), now() - make_interval(mins => $3))`,
    [person, yes, minutesAgo],
  );
}

async function world() {
  const city = await idOf(
    "insert into public.cities (slug, name, country, time_zone, currency) values ('pex32-db', 'Test Taste Town', 'KE', 'Africa/Nairobi', 'KES') returning id",
  );
  const area = await idOf("insert into public.areas (city_id, slug, name) values ($1, 'test-quarter', 'Test Quarter') returning id", [city]);
  const place = async (name: string, opts: { category?: string; subcategory?: string; tags?: string[] } = {}) => {
    const id = await idOf(
      `insert into public.places (name, category, subcategory, location, listing_status, source_ids, city_id, area_id)
       values ($1, $2, $3, extensions.st_setsrid(extensions.st_makepoint(36.8, -1.27), 4326)::extensions.geography, 'live', '{}', $4, $5) returning id`,
      [name, opts.category ?? "nightlife", opts.subcategory ?? "lounge", city, area],
    );
    // The loader may place a new row by its point; the test's area is the one that counts.
    await db.query("update public.places set area_id = $2, city_id = $3 where id = $1", [id, area, city]);
    for (const tag of opts.tags ?? []) {
      await db.query(
        "insert into public.place_tags (place_id, tag_id, origin) select $1, id, 'venue' from public.tags where slug = $2",
        [id, tag],
      );
    }
    return id;
  };
  const event = async (title: string, opts: { subcategories?: string[]; place?: string; organiser?: string; category?: string } = {}) =>
    idOf(
      `insert into public.events (title, category, subcategories, starts_at, city_id, venue_text, place_id, organiser_name, listing_status)
       values ($1, $2, $3, now() + interval '2 days', $4, 'Test Hall', $5, $6, 'live') returning id`,
      [title, opts.category ?? "nightlife", opts.subcategories ?? ["live-music"], city, opts.place ?? null, opts.organiser ?? null],
    );
  const person = async (consent: boolean | null = true) => {
    const id = await newPerson(db);
    if (consent !== null) await answer(id, consent, 30);
    return id;
  };
  return { city, area, place, event, person };
}

const stored = async (person: string) =>
  (await db.query<AffinityScore>(
    'select target_kind as kind, target_key as key, score from ranking.affinity where user_id = $1 order by target_kind, target_key',
    [person],
  )).rows;
const keys = async (person: string) => (await stored(person)).map((r) => `${r.kind}:${r.key}`);

async function save(person: string, target: { place?: string; event?: string }) {
  await db.query("insert into public.saves (user_id, place_id, event_id) values ($1, $2, $3)", [person, target.place ?? null, target.event ?? null]);
}
async function take(person: string, place: string, overall: number, tags: string[] = []) {
  await db.query("insert into public.takes (place_id, author_id, overall, body, tags) values ($1, $2, $3, 'Test take', $4)", [place, person, overall, tags]);
}
async function plan(person: string, place: string, shape: "pick_place" | "rsvp" = "pick_place", kind: "plan" | "party" = "plan") {
  const organiser = kind === "party" ? await newPerson(db) : person;
  const id = await idOf(
    `insert into public.plans (organiser_id, title, kind, shape, status, plan_date)
     values ($1, 'Test night', $2, $3, 'voting', current_date + 3) returning id`,
    [organiser, kind, shape],
  );
  const pitch = await idOf("insert into public.pitches (plan_id, place_id, pitched_by) values ($1, $2, $3) returning id", [id, place, organiser]);
  await db.query("update public.plans set status = 'locked', decided_pitch_id = $2 where id = $1", [id, pitch]);
  if (kind === "party") {
    await db.query("insert into public.party_details (plan_id, host_id) values ($1, $2)", [id, organiser]);
    await db.query("insert into public.party_rsvps (plan_id, user_id, answer) values ($1, $2, 'going')", [id, person]);
  }
}
async function ask(person: string, parsed: Record<string, unknown>, words?: string) {
  const run = await idOf(
    "insert into public.agent_runs (id, agent, user_id, trigger, parsed_intent) values (gen_random_uuid(), 'finder', $1, 'ask_text', $2) returning id",
    [person, JSON.stringify({ topic: "going_out", categories: [], tags: [], diet: [], allergies: [], noAlcohol: false, ...parsed })],
  );
  if (words) await db.query("insert into public.ask_texts (run_id, body) values ($1, $2)", [run, words]);
}

describe("re-learn: each signal with a table", () => {
  type World = Awaited<ReturnType<typeof world>>;
  const cases: [string, number, (me: string, place: string, w: World) => Promise<void>][] = [
    ["a save", 1, (me, place) => save(me, { place })],
    ["a good Take", 1, (me, place) => take(me, place, 5)],
    ["a middling Take", 1, (me, place) => take(me, place, 3)],
    ["a poor Take", -1, (me, place) => take(me, place, 1)],
    ["a plan win", 1, (me, place) => plan(me, place)],
    ["an RSVP on an RSVP plan", 1, (me, place) => plan(me, place, "rsvp")],
    ["a party answered going", 1, (me, place) => plan(me, place, "pick_place", "party")],
    ["a visit", 1, async (me, place) => {
      await db.query("insert into public.visits (user_id, place_id, visit_date, evidence) values ($1, $2, current_date - 1, 'self')", [me, place]);
    }],
    ["a follow", 1, async (me, place) => {
      await db.query("insert into public.place_follows (user_id, place_id) values ($1, $2)", [me, place]);
    }],
    ["a hide", -1, async (me, place) => {
      await db.query("insert into public.item_hides (user_id, place_id) values ($1, $2)", [me, place]);
    }],
  ];

  it.each(cases)("%s feeds the affinity", async (_name, sign, act) => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person();
      const place = await w.place("Test Sound Room", { tags: ["live-music"] });
      await act(me, place, w);
      const result = await relearnAffinity(db, me, new Date(Date.now() + 60_000));
      const rows = await stored(me);
      expect(result).toEqual({ written: rows.length });
      expect(rows.map((r) => `${r.kind}:${r.key}`)).toEqual([
        `area:${w.area}`, "category:nightlife", `place:${place}`, "tag:live music",
      ]);
      for (const r of rows) expect(Math.sign(r.score)).toBe(sign);
    });
  });

  it("a parsed Ask feeds the affinity, and the typed words are never read", async () => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person();
      await ask(me, { categories: ["nightlife"], tags: ["live_music"], area: "Test Quarter" }, "church choir halal clinic");
      await ask(me, { topic: "off_topic", categories: ["food"] });
      // With the words out of reach the re-learn still works.
      await db.query("alter table public.ask_texts rename to ask_texts_out_of_reach");
      await relearnAffinity(db, me, new Date(Date.now() + 60_000));
      expect(await keys(me)).toEqual([`area:${w.area}`, "category:nightlife", "tag:live music"]);
    });
  });

  it("an event teaches its category, subcategory, venue, organiser and area", async () => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person();
      const venue = await w.place("Test Stage");
      await save(me, { event: await w.event("Test Jazz Night", { place: venue, organiser: "Test Stage Co." }) });
      await relearnAffinity(db, me, new Date(Date.now() + 60_000));
      expect(await keys(me)).toEqual([
        `area:${w.area}`, "category:nightlife", "organiser:test stage co", `place:${venue}`, "tag:live music",
      ]);
    });
  });

  it("friends' saves are not learned, and a list save teaches nothing", async () => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person();
      const friend = await w.person();
      const place = await w.place("Test Friend Spot");
      await db.query("insert into public.follows (follower_id, followed_id) values ($1, $2)", [me, friend]);
      await save(friend, { place });
      const list = await idOf("insert into public.collections (owner_id, title) values ($1, 'Test list') returning id", [friend]);
      await db.query("insert into public.saves (user_id, collection_id) values ($1, $2)", [me, list]);
      expect(await relearnAffinity(db, me, new Date(Date.now() + 60_000))).toEqual({ written: 0 });
      expect(await keys(me)).toEqual([]);
    });
  });
});

describe("nothing sensitive is learned", () => {
  const learnedAfter = async (act: (me: string, w: Awaited<ReturnType<typeof world>>) => Promise<void>) => {
    let rows: string[] = ["not run"];
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person();
      await act(me, w);
      expect(await relearnAffinity(db, me, new Date(Date.now() + 60_000))).toEqual({ written: 0 });
      rows = await keys(me);
    });
    return rows;
  };

  it("a saved halal place and a faith event write no row", async () => {
    expect(await learnedAfter(async (me, w) => {
      await save(me, { place: await w.place("Test Kitchen", { category: "food", subcategory: "restaurant", tags: ["halal"] }) });
      await save(me, { event: await w.event("Test Sunday Gathering", { subcategories: ["gospel"], organiser: "Test Voices" }) });
    })).toEqual([]);
  });

  it.each<[string, Parameters<typeof learnedAfter>[0]]>([
    ["a place of worship", async (me, w) => save(me, { place: await w.place("Test Hill", { category: "other", subcategory: "church_cathedral" }) })],
    ["a clinic", async (me, w) => save(me, { place: await w.place("Test Wellness Clinic", { category: "wellness", subcategory: "spa" }) })],
    ["an event at a mosque", async (me, w) => {
      const venue = await w.place("Test Hall Two", { category: "other", subcategory: "mosque" });
      await save(me, { event: await w.event("Test Evening", { place: venue }) });
    }],
    ["an LGBTQ night by its title", async (me, w) => save(me, { event: await w.event("Test Queer Night") })],
    ["a political event", async (me, w) => save(me, { event: await w.event("Test Election Watch Party") })],
    ["a Take the person tagged halal", async (me, w) => take(me, await w.place("Test Plain Grill"), 5, ["halal"])],
    ["an Ask that names a diet", async (me) => ask(me, { categories: ["food"], diet: ["halal"] })],
    ["an Ask that names an allergy", async (me) => ask(me, { categories: ["food"], allergies: ["peanut"] })],
    ["an Ask for a place of worship", async (me) => ask(me, { categories: ["culture"], tags: ["church"] })],
  ])("%s writes no row", async (_name, act) => {
    expect(await learnedAfter(act)).toEqual([]);
  });

  it("an organiser with a faith event is never learned, even from their other nights", async () => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person();
      await w.event("Test Worship Night", { organiser: "Test Mixed Co" });
      await save(me, { event: await w.event("Test Quiz Night", { organiser: "Test Mixed Co" }) });
      await relearnAffinity(db, me, new Date(Date.now() + 60_000));
      expect(await keys(me)).toEqual(["category:nightlife", "tag:live music"]);
    });
  });

  it("a faith event that is no longer listed still keeps its organiser out", async () => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person();
      const old = await w.event("Test Worship Night", { organiser: "Test Past Co" });
      await db.query("update public.events set listing_status = 'hidden' where id = $1", [old]);
      await save(me, { event: await w.event("Test Quiz Night", { organiser: "Test Past Co" }) });
      await relearnAffinity(db, me, new Date(Date.now() + 60_000));
      expect(await keys(me)).toEqual(["category:nightlife", "tag:live music"]);
    });
  });

  it("the database refuses a sensitive or never-tag target even if it is handed one", async () => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person();
      const halal = await w.place("Test Corner", { category: "food", tags: ["halal"] });
      const targets: AffinityScore[] = [
        { kind: "tag", key: "halal", score: 1 },
        { kind: "tag", key: "vegan", score: 1 },
        { kind: "tag", key: "gay bar", score: 1 },
        { kind: "place", key: halal, score: 1 },
        { kind: "organiser", key: "test church trust", score: 1 },
        { kind: "tag", key: "live music", score: 1 },
      ];
      await db.query("select ranking.replace_affinity($1, $2::jsonb)", [me, JSON.stringify(targets)]);
      expect(await keys(me)).toEqual(["tag:live music"]);
    });
  });

  it("with no sensitive list to read, nothing about an item is learned", async () => {
    await inTx(db, async () => {
      await switchOn();
      await db.query("delete from public.app_config where key = 'ranking.sensitive'");
      const w = await world();
      const me = await w.person();
      await save(me, { place: await w.place("Test Any Bar") });
      expect(await relearnAffinity(db, me, new Date(Date.now() + 60_000))).toEqual({ written: 0 });
    });
  });
});

describe("sensitive targets from ordinary Nairobi listings", () => {
  type World = Awaited<ReturnType<typeof world>>;
  /** Saves what `list` makes, re-learns, then hands the database the target anyway. */
  async function refused(target: AffinityScore, list: (w: World) => Promise<string>) {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person();
      await save(me, { event: await list(w) });
      await relearnAffinity(db, me, new Date(Date.now() + 60_000));
      expect(await keys(me)).not.toContain(`${target.kind}:${target.key}`);
      const r = await one<{ written: number }>("select ranking.replace_affinity($1, $2::jsonb) as written", [me, JSON.stringify([target])]);
      expect(r.written).toBe(0);
    });
  }
  const organiser = (key: string): AffinityScore => ({ kind: "organiser", key, score: 1 });
  const tag = (key: string): AffinityScore => ({ kind: "tag", key, score: 1 });

  it("a community organiser", () =>
    refused(organiser("test luo union"), (w) => w.event("Test Evening", { organiser: "Test Luo Union" })));
  it("a party organiser", () =>
    refused(organiser("test odm youth league"), (w) => w.event("Test Evening", { organiser: "Test ODM Youth League" })));
  it("a church-run crew, known only by another listing of theirs", () =>
    refused(organiser("test mavuno crew"), async (w) => {
      await w.event("Test Jesus Fest", { organiser: "Test Mavuno Crew" });
      return w.event("Test Games Evening", { organiser: "Test Mavuno Crew" });
    }));
  it.each(["praise", "maandamano"])('the subcategory "%s"', (word) =>
    refused(tag(word), (w) => w.event("Test Evening", { subcategories: [word] })));

  it.each([
    ["faith", "Test Kingdom Hall Friends"],
    ["health", "Test Westlands Chemist"],
    ["sex or sexual orientation", "Test Nairobi Nonbinary Collective"],
    ["ethnic or community", "Test Kalenjin Cultural Night Co"],
    ["politics", "Test Azimio Volunteers"],
  ])("%s: %s is refused", (_group, name) =>
    refused(organiser(name.toLowerCase()), (w) => w.event("Test Evening", { organiser: name })));

  it.each([
    ["faith", "Test Grace Ministry"],
    ["faith", "Test Idd Dinner"],
    ["faith", "Test Ramadhan Nights Co"],
    ["faith", "Test Maulidi Crew"],
    ["faith", "Test Qaswida Band"],
    ["faith", "Test Worshippers Collective"],
    ["faith", "Test Holi Colour Day"],
    ["faith", "Test Prophetic Night"],
    ["ethnic or community", "Test Wakamba Night Co"],
    ["ethnic or community", "Test Dholuo Night"],
    ["ethnic or community", "Test Bukusu Cultural Night"],
    ["ethnic or community", "Test Luyia Night"],
    ["ethnic or community", "Test GEMA Youth"],
    ["politics", "Test Bunge Forum"],
    ["politics", "Test RejectFinanceBill Crew"],
    ["politics", "Test Gen Z March"],
    ["health", "Test ADHD Meetup"],
    ["health", "Test Sickle Cell Walk Co"],
    ["sex or sexual orientation", "Test Kuchu Collective"],
    ["sex or sexual orientation", "Test Sapphic Social"],
    ["sex or sexual orientation", "Test MSM Wellness Circle"],
  ])("%s, an everyday form: organiser %s is refused", (_group, name) =>
    refused(organiser(name.toLowerCase()), (w) => w.event("Test Evening", { organiser: name })));

  it("an event titled with an everyday form keeps its organiser out", () =>
    refused(organiser("test plain co"), (w) => w.event("Test Idd Dinner", { organiser: "Test Plain Co" })));

  it("a place named with an everyday form teaches nothing", async () => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person();
      const place = await w.place("Test Grace Ministry Centre", { category: "culture", subcategory: "cultural-centre" });
      await save(me, { place });
      expect(await relearnAffinity(db, me, new Date(Date.now() + 60_000))).toEqual({ written: 0 });
      const r = await one<{ written: number }>("select ranking.replace_affinity($1, $2::jsonb) as written", [
        me, JSON.stringify([{ kind: "place", key: place, score: 1 }]),
      ]);
      expect(r.written).toBe(0);
    });
  });

  it("a shared tag with an everyday form is not learned", async () => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person();
      await db.query("insert into public.tags (slug, label, tag_group, status) values ('kuchu-friendly', 'Test shared tag', 'other', 'shared')");
      await save(me, { event: await w.event("Test Evening", { subcategories: ["kuchu-friendly"] }) });
      await relearnAffinity(db, me, new Date(Date.now() + 60_000));
      expect(await keys(me)).not.toContain("tag:kuchu friendly");
      const r = await one<{ written: number }>("select ranking.replace_affinity($1, $2::jsonb) as written", [me, JSON.stringify([tag("kuchu friendly")])]);
      expect(r.written).toBe(0);
    });
  });

  it("an unknown free-text subcategory is not a tag, whoever writes it", () =>
    refused(tag("test secret word"), (w) => w.event("Test Evening", { subcategories: ["test-secret-word"] })));

  it("a pending tag is not learned", async () => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person();
      await db.query("insert into public.tags (slug, label, tag_group, status) values ('test-pending', 'Test pending', 'other', 'pending')");
      await save(me, { place: await w.place("Test Pending Room", { tags: ["test-pending"] }) });
      await relearnAffinity(db, me, new Date(Date.now() + 60_000));
      expect(await keys(me)).not.toContain("tag:test pending");
      const r = await one<{ written: number }>("select ranking.replace_affinity($1, $2::jsonb) as written", [me, JSON.stringify([tag("test pending")])]);
      expect(r.written).toBe(0);
    });
  });

  it("an ordinary live-music listing and organiser are still learned, and fragments of listed words do not block", async () => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person();
      const name = "Test Transport Massive Christopher Co";
      await save(me, { event: await w.event("Test Live Set", { organiser: name }) });
      await relearnAffinity(db, me, new Date(Date.now() + 60_000));
      expect(await keys(me)).toEqual(["category:nightlife", `organiser:${name.toLowerCase()}`, "tag:live music"]);
      const r = await one<{ written: number }>("select ranking.replace_affinity($1, $2::jsonb) as written", [
        me, JSON.stringify([organiser(name.toLowerCase()), tag("live music"), tag("nightlife")]),
      ]);
      expect(r.written).toBe(3);
    });
  });
});

describe("the switch and the consent", () => {
  it("with the switch at its default, personalisation is OFF: nothing is learned and no personal order is served", async () => {
    await inTx(db, async () => {
      const w = await world();
      const me = await w.person(true);
      await save(me, { place: await w.place("Test Default Bar") });
      const config = await one<{ value: unknown }>("select value from public.app_config where scope = 'global' and key = 'ranking.affinity'");
      const settings = parseAffinitySettings(config.value);
      expect(settings).toEqual(AFFINITY_DEFAULTS);
      expect(await relearnAffinity(db, me)).toEqual({ written: 0, skipped: "switch_off" });
      expect(await keys(me)).toEqual([]);
      const rows: AffinityCandidate[] = [{ kind: "place", id: "test-a", score: 0.5, tags: ["lounge"] }];
      const served = personaliseCandidates(rows, { settings, consent: true, affinity: [{ kind: "tag", key: "lounge", score: 1 }] });
      expect(served.personalised).toBe(false);
      expect(served.candidates[0]).toBe(rows[0]);
    });
  });

  it.each([
    ["has never answered", null],
    ["said no", false],
  ])("skips a person who %s", async (_name, consent) => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person(consent);
      await save(me, { place: await w.place("Test Quiet Room") });
      expect(await relearnAffinity(db, me)).toEqual({ written: 0, skipped: "consent_off" });
      expect(await keys(me)).toEqual([]);
    });
  });

  it("a withdrawal deletes affinity and seen rows at once, and re-learn then writes nothing", async () => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person(true);
      const place = await w.place("Test Loud Room");
      await save(me, { place });
      await db.query("insert into ranking.item_seen (user_id, place_id) values ($1, $2)", [me, place]);
      expect((await relearnAffinity(db, me, new Date(Date.now() + 60_000))).written).toBeGreaterThan(0);

      await answer(me, false, 0);
      const counts = () =>
        one<{ a: number; s: number; saves: number }>(
          `select (select count(*)::int from ranking.affinity where user_id = $1) as a,
                  (select count(*)::int from ranking.item_seen where user_id = $1) as s,
                  (select count(*)::int from public.saves where user_id = $1) as saves`,
          [me],
        );
      expect(await counts()).toEqual({ a: 0, s: 0, saves: 1 });
      expect(await readAffinity(db, me)).toMatchObject({ consent: false, affinity: [] });
      expect(await relearnAffinity(db, me)).toEqual({ written: 0, skipped: "consent_off" });
      expect(await counts()).toEqual({ a: 0, s: 0, saves: 1 });
    });
  });

  it("learns afresh from their records after a new yes, replacing what was stored", async () => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person(false);
      const place = await w.place("Test Return Room");
      await save(me, { place });
      await answer(me, true, 0);
      const later = new Date(Date.now() + 60_000);
      const first = await relearnAffinity(db, me, later);
      expect(first.written).toBe(3);
      await db.query("delete from public.saves where user_id = $1", [me]);
      expect(await relearnAffinity(db, me, later)).toEqual({ written: 0 });
      expect(await keys(me)).toEqual([]);
    });
  });

  it("skips an account that is going", async () => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person(true);
      await db.query("update public.users set deleted_at = now() where id = $1", [me]);
      expect(await relearnAffinity(db, me)).toEqual({ written: 0, skipped: "no_person" });
    });
  });
});

describe("3 saved live-music events, from the records to tonight's order", () => {
  it("puts live music higher tonight", async () => {
    await inTx(db, async () => {
      await switchOn();
      const w = await world();
      const me = await w.person(true);
      for (const n of [1, 2, 3]) await save(me, { event: await w.event(`Test Live Set ${n}`) });
      await relearnAffinity(db, me, new Date(Date.now() + 60_000));
      const read = await readAffinity(db, me);
      expect(read).toEqual({ settings: { ...AFFINITY_DEFAULTS, enabled: true }, consent: true, affinity: await stored(me) });
      const at = new Date("2026-12-04T10:00:00+03:00");
      const startsAt = new Date("2026-12-04T20:00:00+03:00");
      const rows: AffinityCandidate[] = [
        { kind: "event", id: "test-gallery", score: 0.6, category: "culture", startsAt },
        { kind: "event", id: "test-live", score: 0.5, category: "nightlife", tags: ["live music"], startsAt },
      ];
      const window = resolveExploreWindow({ window: "tonight" }, at, { timeZone: "Africa/Nairobi", holidays: [] });
      const mine = personaliseCandidates(rows, read);
      expect(applyExploreRules(rows, { window: "tonight" }, window).cards.map((c) => c.id)).toEqual(["test-gallery", "test-live"]);
      expect(applyExploreRules(mine.candidates, { window: "tonight" }, window).cards.map((c) => c.id)).toEqual(["test-live", "test-gallery"]);
    });
  });
});
