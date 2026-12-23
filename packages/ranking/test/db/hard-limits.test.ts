import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FEEDS, type ResultRow } from "../../src/types.js";
import { AT, inTx, newPerson, openDb, personId, ranking, world } from "./setup.js";

/**
 * "Tests that hard limits always filter" (plan/04 B25). An oracle written apart from the SQL reads
 * the raw tables (venue-confirmed menus, diet tags, age limits, prices, Plan caps) and checks every
 * place and event that search or any feed returns, for every fixture person and every Plan.
 */

const VEG = ["vegetarian", "vegan", "jain", "hindu_vegetarian"];
const ALLERGENS = ["peanut", "tree_nut", "gluten", "dairy", "egg", "fish", "shellfish", "soy", "sesame"];

interface Limits {
  diets: string[];
  allergies: string[];
  age: number | null;
  cap?: number;
  size?: number;
  notTonight: string[];
}
interface PlaceFact {
  age: number | null;
  price: number | null;
  capacity: number | null;
  food: { allergens: string[]; may: string[]; diets: string[] }[] | null;
  tags: string[];
  category: string;
  subcategory: string | null;
}

/** What they said themselves. Nobody is asked, so no answer has no age. */
function ageOf(dob: string | null): number | null {
  if (!dob) return null;
  const a = new Date(AT);
  const b = new Date(dob);
  let y = a.getUTCFullYear() - b.getUTCFullYear();
  if (a.getUTCMonth() < b.getUTCMonth() || (a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() < b.getUTCDate())) y--;
  return y;
}

function personLimits(id: string): Limits {
  const s = world.tables.user_sensitive.find((x) => x.user_id === id);
  return {
    diets: [...(s?.diet ?? []), ...(s?.faith_rules ?? [])],
    allergies: s?.allergies ?? [],
    age: ageOf(s?.date_of_birth ?? null),
    notTonight: [],
  };
}

function breaks(l: Limits, f: PlaceFact): string | null {
  if (f.food && f.food.length > 0) {
    for (const a of l.allergies) if (f.food.every((i) => i.allergens.includes(a) || i.may.includes(a))) return `allergy ${a}`;
    if (l.diets.some((d) => VEG.includes(d)) && f.food.length >= 5 && !f.food.some((i) => i.diets.some((d) => VEG.includes(d)))
        && !f.tags.some((t) => t === "vegetarian-options" || t === "vegan-options")) return "diet vegetarian";
  }
  if (f.age !== null && f.age > 0 && l.age !== null && l.age < f.age) return `age ${f.age}`;
  if (l.cap !== undefined && f.price !== null && f.price > l.cap * 1.1) return "budget";
  if (l.size !== undefined && f.capacity !== null && f.capacity < l.size) return "capacity";
  for (const n of l.notTonight) if (f.tags.includes(n) || f.category === n || f.subcategory === n) return `not tonight ${n}`;
  return null;
}

async function placeFacts(db: pg.Client, ids: string[]): Promise<Map<string, PlaceFact>> {
  const rows = (await db.query<{ id: string } & PlaceFact>(`
    select p.id, p.age_limit as age, p.price_per_head_minor as price, p.group_capacity as capacity, p.category, p.subcategory,
           array(select t.slug from public.place_tags pt join public.tags t on t.id = pt.tag_id where pt.place_id = p.id) as tags,
           (select json_agg(json_build_object('allergens', i.allergens, 'may', i.may_contain, 'diets', i.diet_labels))
              from public.menu_items i
             where i.menu_id = (select m.id from public.menus m where m.place_id = p.id and m.confirmed_by_venue_at is not null
                                order by m.confirmed_by_venue_at desc, m.fetched_at desc limit 1)
               and i.allergens_confirmed and i.section is distinct from 'Drinks') as food
      from public.places p where p.id = any ($1::uuid[])`, [ids])).rows;
  return new Map(rows.map((r) => [r.id, { ...r, price: r.price === null ? null : Number(r.price) }]));
}

interface EventFact { age: number | null; venueAge: number | null; price: number | null; words: string[] }
/** Events: their own and their venue's age limit, price, and the words "not tonight" can name. */
async function eventFacts(db: pg.Client, ids: string[]): Promise<Map<string, EventFact>> {
  const rows = (await db.query<{ id: string; age: number | null; venue_age: number | null; price: string | null; words: string[] }>(
    `select e.id, e.age_limit as age, p.age_limit as venue_age, e.price_from_minor as price,
            array[e.category] || e.subcategories || coalesce(array[p.category, p.subcategory], '{}')
              || coalesce(array(select t.slug from public.place_tags pt join public.tags t on t.id = pt.tag_id where pt.place_id = p.id), '{}') as words
       from public.events e left join public.places p on p.id = e.place_id where e.id = any ($1::uuid[])`, [ids])).rows;
  return new Map(rows.map((r) => [r.id, { age: r.age, venueAge: r.venue_age, price: r.price === null ? null : Number(r.price), words: r.words.filter(Boolean) }]));
}

/** Every card: places and events, and the place or event behind a deal, a Take or a visit. */
async function check(db: pg.Client, l: Limits, rows: ResultRow[], label: string): Promise<number> {
  const placeIds = [
    ...rows.filter((r) => r.kind === "place").map((r) => r.id),
    ...rows.filter((r) => ["deal", "take", "visit"].includes(r.kind) && r.display.place_id).map((r) => String(r.display.place_id)),
  ];
  const eventIds = [
    ...rows.filter((r) => r.kind === "event").map((r) => r.id),
    ...rows.filter((r) => ["take", "visit"].includes(r.kind) && r.display.event_id).map((r) => String(r.display.event_id)),
  ];
  const facts = await placeFacts(db, placeIds);
  for (const id of placeIds) {
    const why = breaks(l, facts.get(id)!);
    expect(why, `${label}: place ${id} breaks ${why}`).toBeNull();
  }
  const ev = await eventFacts(db, eventIds);
  for (const id of eventIds) {
    const e = ev.get(id)!;
    const age = Math.max(e.age ?? 0, e.venueAge ?? 0);
    if (age > 0) expect(l.age, `${label}: event ${id} is ${age}+ (event or venue)`).toBeGreaterThanOrEqual(age);
    if (l.cap !== undefined && e.price !== null) expect(e.price, `${label}: event ${id} over budget`).toBeLessThanOrEqual(l.cap * 1.1);
    for (const n of l.notTonight) expect(e.words, `${label}: event ${id} is "${n}" and someone said not tonight`).not.toContain(n);
  }
  return placeIds.length + eventIds.length;
}

/** Make the data harder: 30 places whose confirmed menu is unsafe for every allergen and has no vegetarian dish; 15 places and 10 events 18+. */
async function addAdversarialData(db: pg.Client): Promise<string[]> {
  const unsafe = (await db.query<{ id: string }>(
    "select id from public.places where listing_status = 'live' and status in ('open', 'unverified') order by md5(id::text) limit 30")).rows.map((r) => r.id);
  for (const id of unsafe) {
    const m = (await db.query<{ id: string }>(
      "insert into public.menus (place_id, source, confirmed_by_venue_at, fetched_at) values ($1, 'venue_upload', $2, $2) returning id", [id, AT])).rows[0]!.id;
    await db.query(
      `insert into public.menu_items (menu_id, name, section, allergens, allergens_confirmed)
       select $1, 'Dish ' || g, 'Mains', $2::text[], true from generate_series(1, 6) g`, [m, ALLERGENS]);
  }
  await db.query(`update public.places set age_limit = 18 where id in (select id from public.places where listing_status = 'live'
                  and not (id = any ($1::uuid[])) order by md5(id::text || 'age') limit 15)`, [unsafe]);
  await db.query("update public.events set age_limit = 18 where id in (select id from public.events where listing_status = 'live' order by md5(id::text) limit 10)");
  return unsafe;
}

const QUERIES = ["", "restaurant", "rooftop", "nyama choma", "cafe", "club", "brunch", "bar"];

describe("hard limits always filter", () => {
  let db: pg.Client;
  beforeAll(async () => {
    db = await openDb();
  });
  afterAll(async () => {
    await db.end();
  });

  it("for every person: search and all twelve feeds", async () => {
    await inTx(db, async () => {
      const unsafe = await addAdversarialData(db);
      const r = ranking(db);
      // The adversarial places are real candidates: signed out, with no limits, they come back.
      const open = await r.search(null, { q: "", at: AT, limit: 50, kinds: ["place"] });
      const open2 = await r.feed(null, "nearby", { at: AT, radiusKm: 30, pageSize: 50 });
      expect([...open.results, ...open2.items].some((x) => unsafe.includes(x.id))).toBe(true);

      let checked = 0;
      for (const u of world.tables.users) {
        const l = personLimits(u.id);
        for (const q of QUERIES) {
          const res = await r.search(u.id, { q, at: AT, limit: 50 });
          checked += await check(db, l, res.results, `${u.fixture_key} search "${q}"`);
        }
        for (const f of FEEDS) {
          const res = await r.feed(u.id, f, { at: AT, pageSize: 50 });
          checked += await check(db, l, res.items, `${u.fixture_key} ${f}`);
        }
      }
      expect(checked).toBeGreaterThan(3000);
    });
  });

  it("for every Plan: the limits of every member who is in, the lowest budget cap and the group size", async () => {
    await inTx(db, async () => {
      await addAdversarialData(db);
      const r = ranking(db);
      let plans = 0;
      for (const plan of world.tables.plans) {
        const ins = world.tables.plan_members.filter((m) => m.plan_id === plan.id && m.state === "in").map((m) => m.user_id);
        const viewer = plan.organiser_id;
        const members = [...new Set([...ins, viewer])];
        const ls = members.map(personLimits);
        const caps = world.tables.plan_private_needs.filter((n) => n.plan_id === plan.id && members.includes(n.user_id) && n.budget_cap_minor !== null).map((n) => n.budget_cap_minor!);
        const notTonight = world.tables.plan_private_needs.filter((n) => n.plan_id === plan.id && members.includes(n.user_id)).flatMap((n) => n.not_tonight);
        const l: Limits = {
          diets: ls.flatMap((x) => x.diets),
          allergies: ls.flatMap((x) => x.allergies),
          age: ls.some((x) => x.age !== null) ? Math.min(...ls.flatMap((x) => (x.age === null ? [] : [x.age]))) : null,
          ...(caps.length ? { cap: Math.min(...caps) } : {}),
          size: members.length,
          notTonight,
        };
        for (const q of QUERIES) {
          const res = await r.search(viewer, { q, at: AT, planId: plan.id, limit: 50 });
          await check(db, l, res.results, `${plan.fixture_key} search "${q}"`);
        }
        for (const f of FEEDS) {
          const res = await r.feed(viewer, f, { at: AT, planId: plan.id, pageSize: 50 });
          await check(db, l, res.items, `${plan.fixture_key} ${f}`);
        }
        plans++;
      }
      expect(plans).toBe(world.tables.plans.length);
      // And a Plan whose member says "no nightlife tonight": no nightlife place or event at all.
      const plan = world.tables.plans.find((p) => p.fixture_key === "plan:voting-friday-tonight")!;
      await db.query("update public.plan_private_needs set not_tonight = '{nightlife,club}' where plan_id = $1 and user_id = $2", [plan.id, plan.organiser_id]);
      const ev = await r.feed(plan.organiser_id, "events_tonight", { at: AT, planId: plan.id, pageSize: 50 });
      const facts = await eventFacts(db, ev.items.map((i) => i.id));
      for (const i of ev.items) expect(facts.get(i.id)!.words).not.toContain("nightlife");
    });
  });

  it("the oracle has teeth: results made without limits do break someone's", async () => {
    await inTx(db, async () => {
      await addAdversarialData(db);
      const r = ranking(db);
      const open = await r.search(null, { q: "", at: AT, limit: 50, kinds: ["place"] });
      const facts = await placeFacts(db, open.results.map((x) => x.id));
      const l = { ...personLimits(personId("wanjiru")), age: 0 };
      const broken = open.results.filter((x) => breaks(l, facts.get(x.id)!) !== null);
      expect(broken.length).toBeGreaterThan(0);
    });
  });

  it("a request can add limits but never remove them", async () => {
    await inTx(db, async () => {
      const unsafe = await addAdversarialData(db);
      const r = ranking(db);
      const wanjiru = personId("wanjiru");
      const res = await r.search(wanjiru, { q: "", at: AT, limit: 50, kinds: ["place"], limits: { allergies: [], diets: [], minAge: 99 } });
      expect(res.results.some((x) => unsafe.includes(x.id))).toBe(false);
      // Signed out, a request can still bring its own limits.
      const anon = await r.search(null, { q: "", at: AT, limit: 50, kinds: ["place"], limits: { allergies: ["shellfish"] } });
      expect(anon.results.some((x) => unsafe.includes(x.id))).toBe(false);
    });
  });

  it("someone who is not a member cannot borrow a Plan", async () => {
    const r = ranking(db);
    const plan = world.tables.plans[0]!;
    const outsider = world.tables.users.find((u) => !world.tables.plan_members.some((m) => m.plan_id === plan.id && m.user_id === u.id))!;
    await expect(r.search(outsider.id, { q: "", at: AT, planId: plan.id })).rejects.toThrow(/not a member/);
    await expect(r.search(null, { q: "", at: AT, planId: plan.id })).rejects.toThrow(/not a member/);
  });

  it("a date in the future never makes anyone older", async () => {
    await inTx(db, async () => {
      await addAdversarialData(db);
      const r = ranking(db);
      const adults = (await db.query<{ id: string }>(
        "select id from public.places where age_limit >= 18 union select id from public.events where age_limit >= 18")).rows.map((x) => x.id);
      const later = new Date(Date.now() + 350 * 86_400_000).toISOString();
      const t = await r.search(personId("tumaini"), { q: "", at: later, limit: 50 });
      expect(t.results.some((x) => adults.includes(x.id))).toBe(false);
      await db.query("savepoint probe");
      await expect(r.search(personId("tumaini"), { q: "", at: "2035-01-01T00:00:00Z" })).rejects.toThrow(/out of range/);
      await db.query("rollback to savepoint probe");
    });
  });

  it("a diet word we do not know is flagged, never dropped", async () => {
    const r = ranking(db);
    const res = await r.search(null, { q: "restaurant", at: AT, kinds: ["place"], limits: { diets: ["no_beef"] } });
    expect(res.results.length).toBeGreaterThan(0);
    for (const x of res.results) expect(x.flags).toContain("unconfirmed:diet:no_beef");
  });

  it("a Plan member who said they are out, or is not approved, cannot use the Plan", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const m = world.tables.plan_members.find((x) => x.role !== "organiser")!;
      const refused = async () => {
        await db.query("savepoint probe");
        await expect(r.search(m.user_id, { q: "", at: AT, planId: m.plan_id })).rejects.toThrow(/not a member/);
        await db.query("rollback to savepoint probe");
      };
      await db.query("update public.plan_members set state = 'out' where plan_id = $1 and user_id = $2", [m.plan_id, m.user_id]);
      await refused();
      await db.query("update public.plan_members set state = 'in', join_approved = false where plan_id = $1 and user_id = $2", [m.plan_id, m.user_id]);
      await refused();
    });
  });

  it("unknown allergen data is allowed, flagged and loses a little score", async () => {
    const r = ranking(db);
    const res = await r.search(personId("wanjiru"), { q: "restaurant", at: AT, limit: 20, kinds: ["place"] });
    const unknown = res.results.filter((x) => x.flags.includes("unconfirmed:allergy:peanut"));
    expect(unknown.length).toBeGreaterThan(0);
    for (const x of unknown) expect(x.parts.unconfirmed_penalty).toBe(0.1);
    // Nobody else's needs show up in the flags (a solo search names only the person's own).
    for (const x of res.results) for (const f of x.flags) expect(f).not.toMatch(/tree_nut|sesame|shellfish|halal/);
  });

  it("only someone who said they are under 18 loses 18+ and 21+ places; everyone else sees them with the label", async () => {
    await inTx(db, async () => {
      await addAdversarialData(db);
      const r = ranking(db);
      const t = await r.search(personId("tumaini"), { q: "", at: AT, limit: 50 });
      const ids = t.results.map((x) => x.id);
      const adults = (await db.query<{ id: string }>(
        "select id from public.places where age_limit >= 18 union select id from public.events where age_limit >= 18")).rows.map((x) => x.id);
      expect(ids.some((id) => adults.includes(id))).toBe(false);
      const said = await newPerson(db, { saidUnder18: true });
      const quiet = await newPerson(db);
      const known = await newPerson(db);
      await db.query("insert into public.user_sensitive (user_id, date_of_birth) values ($1, '1990-01-01')", [known]);
      const [bar, club] = (await db.query<{ id: string }>("select id from public.places where age_limit = 18 and listing_status = 'live' order by id limit 2")).rows.map((x) => x.id);
      await db.query("update public.places set age_limit = 21 where id = $1", [club]);
      await db.query("select ranking.refresh_places($1::uuid[])", [[bar, club]]);
      const seen = async (who: string | null) => (await r.search(who, { q: "", at: AT, limit: 50 })).results.filter((x) => adults.includes(x.id));
      expect(await seen(said)).toEqual([]);
      // Signed out, no answer, or a date of birth over 18: the same places, always with the label.
      for (const who of [null, quiet, known]) {
        const got = await seen(who);
        expect(got.length).toBeGreaterThan(0);
        for (const x of got) {
          expect(x.flags).toContain(x.id === club ? "age_limit:21" : "adults_only");
          expect(x.flags).not.toContain("age_unconfirmed");
        }
      }
      // The flag's own words.
      const flags = (await db.query<{ f21: string; f18: string; none: string | null }>("select ranking.age_flag(21) as f21, ranking.age_flag(18) as f18, ranking.age_flag(16) as none")).rows[0]!;
      expect(flags).toEqual({ f21: "age_limit:21", f18: "adults_only", none: null });
    });
  });
});
