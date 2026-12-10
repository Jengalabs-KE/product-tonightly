/**
 * Tilly's picks and "Let Tilly pick" with places whose opening hours are unknown or closed, and the
 * display facts of picks from the wider search. Every test makes its own areas, so no other test's
 * places are in them. Made-up places only.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nairobi, tomorrowEvening } from "../../../../test/helpers";
import { DbCatalog } from "../catalog";
import { suggestPorts } from "../suggest";
import { askEnv, call, member, type AskEnv } from "./helpers";

const UNCONFIRMED = "opening hours not confirmed";
/** The evening window of `tomorrowEvening()` is 19:30-22:00 in Nairobi. */
const OPEN = "10:00-23:30";
const CLOSED = "06:00-11:00";

let env: AskEnv;

beforeAll(async () => {
  env = await askEnv();
});

afterAll(async () => {
  await env.close();
});

/**
 * Areas are reference data (added by migrations) and the Ask runtime keeps its list of them, so it
 * is rebuilt, as a restart would, or the routes would not know the new area.
 */
async function newArea(): Promise<{ id: string; name: string }> {
  const slug = `made-up-${randomUUID().slice(0, 8)}`;
  const [a] = await env.admin.sql<{ id: string; name: string }[]>`
    insert into public.areas (city_id, slug, name) values (${await nairobi(env)}, ${slug}, ${slug}) returning id, name`;
  await env.rebuild();
  return a!;
}

/** A point about 20 km north of where the other places are, so it ranks below them. */
const FAR_LAT = -1.088;

/** A live place; `hours` null means they are unknown. */
async function place(areaId: string, hours: string | null, lat = -1.268): Promise<string> {
  const week = hours === null ? null : env.admin.sql.json(Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), [hours]])));
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, location, city_id, area_id, listing_status, price_per_head_minor, currency, hours, booking_method, confidence, last_verified)
    values (${`Made-up spot ${randomUUID().slice(0, 6)}`}, 'food',
            extensions.st_setsrid(extensions.st_makepoint(36.81, ${lat}::float8), 4326)::extensions.geography,
            ${await nairobi(env)}, ${areaId}, 'live', 150000, 'KES', ${week}, 'walk_in', 0.9, now())
    returning id`;
  await env.admin.sql`select ranking.refresh_places(${[p!.id]}::uuid[])`;
  return p!.id;
}

/** 31 closed places near the centre, which rank first, and one open place ranked below them all. */
async function openBehindClosed() {
  const area = await newArea();
  for (let i = 0; i < 31; i++) await place(area.id, CLOSED);
  const open = await place(area.id, OPEN, FAR_LAT);
  return { area, open };
}

async function planIn(areaId: string) {
  const m = await member(env);
  const { plan } = await m.client.call("createPlan", { body: { occasion: "dinner", areaId, ...tomorrowEvening() } });
  return { m, planId: plan.id };
}

const pitched = (planId: string) =>
  env.admin.sql<{ placeId: string; flags: { flags: string[] } }[]>`
    select place_id, hard_limit_flags as flags from public.pitches where plan_id = ${planId} and by_tilly and status = 'active'`;

describe("Let Tilly pick and opening hours", () => {
  const propose = async (areaId: string) => {
    const m = await member(env);
    const body = { occasion: "dinner" as const, ...tomorrowEvening(), areaId };
    return { m, r: await m.client.call("tillyPick", { body }) };
  };

  it("offers a place with unknown hours in the chosen area, flagged", async () => {
    const area = await newArea();
    const unknown = await place(area.id, null);
    const { m, r } = await propose(area.id);
    if (r.kind !== "proposal") throw new Error(`expected a proposal, got ${r.kind}`);
    expect(r.place.id).toBe(unknown);
    expect(r.why).toMatch(/^Worth a look/);
    const done = await m.client.call("confirmTillyPick", { body: { token: r.token } });
    if (done.kind !== "created") throw new Error(`expected a plan, got ${done.kind}`);
    const [p] = await pitched(done.plan.id);
    expect(p!.flags.flags).toContain(UNCONFIRMED);
  });

  it("does not offer a place known to be closed at the window", async () => {
    const area = await newArea();
    await place(area.id, CLOSED);
    expect((await propose(area.id)).r.kind).toBe("nothing");
  });

  it("offers an open place ranked below 31 closed ones", async () => {
    const { area, open } = await openBehindClosed();
    const { r } = await propose(area.id);
    if (r.kind !== "proposal") throw new Error(`expected a proposal, got ${r.kind}`);
    expect(r.place.id).toBe(open);
  });
});

describe("Tilly picks for a Plan and opening hours", () => {
  it("offers a place with unknown hours in the Plan's area, flagged, and never a closed one", async () => {
    const area = await newArea();
    const unknown = await place(area.id, null);
    const closed = await place(area.id, CLOSED);
    // Enough places not known to be closed, so the search is not widened and the picks are the area's.
    const others: string[] = [];
    for (let i = 0; i < 4; i++) others.push(await place(area.id, null));
    const { m, planId } = await planIn(area.id);
    const cands = await suggestPorts(env.deps, new DbCatalog(env.deps), m.userId).rankCandidates(planId, "picks");
    expect(cands.find((c) => c.id === unknown)).toMatchObject({ eligible: true, area: area.name, publicFlags: expect.arrayContaining([UNCONFIRMED]) });
    expect(cands.filter((c) => c.id === closed && c.eligible)).toEqual([]);

    const r = await call(env, { token: m.token }, "POST", `/plans/${planId}/tilly-picks`, { trigger: "picks" });
    expect(r.json.kind).toBe("picked");
    const rows = await pitched(planId);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect([unknown, ...others]).toContain(row.placeId);
      expect(row.flags.flags).toContain(UNCONFIRMED);
    }
  });

  it("has an open place ranked below 31 closed ones as an eligible candidate", async () => {
    const { area, open } = await openBehindClosed();
    const { m, planId } = await planIn(area.id);
    const cands = await suggestPorts(env.deps, new DbCatalog(env.deps), m.userId).rankCandidates(planId, "picks");
    expect(cands.find((c) => c.id === open)).toMatchObject({ eligible: true, area: area.name });
    expect(new Set(cands.map((c) => c.id)).size).toBe(cands.length);
  });

  it("still widens the search when the Plan's area holds only closed places", async () => {
    const area = await newArea();
    const other = await newArea();
    const closed: string[] = [];
    for (let i = 0; i < 5; i++) closed.push(await place(area.id, CLOSED));
    await place(other.id, OPEN);
    const { m, planId } = await planIn(area.id);
    const cands = await suggestPorts(env.deps, new DbCatalog(env.deps), m.userId).rankCandidates(planId, "picks");
    expect(cands.some((c) => c.eligible && !closed.includes(c.id))).toBe(true);
  });
});

describe("Tilly picks from the wider search", () => {
  it("carry their area, price and category when the Plan's area has only 2 places", async () => {
    const area = await newArea();
    const other = await newArea();
    const mine = [await place(area.id, OPEN), await place(area.id, OPEN)];
    for (let i = 0; i < 3; i++) await place(other.id, OPEN);
    const { m, planId } = await planIn(area.id);
    const cands = await suggestPorts(env.deps, new DbCatalog(env.deps), m.userId).rankCandidates(planId, "picks");
    expect(cands.map((c) => c.id)).toEqual(expect.arrayContaining(mine));
    const wider = cands.filter((c) => !mine.includes(c.id));
    expect(wider.length).toBeGreaterThan(0);
    expect(new Set(cands.map((c) => c.id)).size).toBe(cands.length);

    // Every candidate says what its own record says.
    const records = await env.admin.sql<{ id: string; area: string | null; price: string | null; category: string }[]>`
      select p.id, a.name as area, p.price_per_head_minor as price, p.category
        from public.places p left join public.areas a on a.id = p.area_id
       where p.id = any(${cands.map((c) => c.id)}::uuid[])`;
    const want = new Map(records.map((r) => [r.id, r]));
    for (const c of cands) {
      const w = want.get(c.id)!;
      expect({ area: c.area, price: c.priceFromKes, category: c.category }).toEqual({
        area: w.area ?? undefined,
        price: w.price === null ? undefined : Math.round(Number(w.price) / 100),
        category: w.category,
      });
    }
  });
});
