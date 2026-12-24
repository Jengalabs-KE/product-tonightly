/**
 * Bars and clubs come from Tilly when the words ask for them, and only then: with a time in the Ask
 * (find_things) and without one (the older path). On her written rules, no model. Made-up places only.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fakeIp } from "../../../../test/helpers";
import type { UserContext } from "../agents";
import { askForPlan } from "../guest";
import { ask, askEnv, member, seedEvent, seedTagged, type AskEnv } from "./helpers";
import { tomorrowEvening } from "../../../../test/helpers";

let env: AskEnv;
let bars: string[];
let clubs: string[];
let food: string[];
let clubNight: string;
let market: string;

beforeAll(async () => {
  env = await askEnv({ liveWeb: false, noModelKey: true });
  // Places that earlier files (one runs at a time) and earlier runs made up in Karen would crowd these out.
  await env.admin.sql`update public.places set listing_status = 'hidden'
    where name like 'Made-up %' and listing_status = 'live' and area_id = (select id from public.areas where name = 'Karen' limit 1)`;
  bars = await seedTagged(env, { area: "Karen", tag: "pxa-any", category: "drinks", n: 3 });
  clubs = await seedTagged(env, { area: "Karen", tag: "pxa-any", category: "nightlife", n: 3 });
  food = await seedTagged(env, { area: "Karen", tag: "pxa-any", category: "food", n: 3 });
  // A wine bar filed under stays is still a bar.
  const [snug] = await seedTagged(env, { area: "Karen", tag: "pxa-any", category: "hospitality", n: 1 });
  await env.admin.sql`update public.places set subcategory = 'wine_bar' where id = ${snug!}`;
  await env.admin.sql`select ranking.refresh_places(${[snug!]}::uuid[])`;
  clubNight = await seedEvent(env, { tag: "pxa-any", placeId: clubs[0]!, daysOut: 1 });
  await env.admin.sql`update public.events set category = 'nightlife' where id = ${clubNight}`;
  market = await seedEvent(env, { tag: "pxa-any", placeId: food[0]!, daysOut: 1 });
});
afterAll(async () => env?.close());

async function shown(text: string): Promise<string[]> {
  const r = await ask(env, { ip: fakeIp(), deviceId: `dev-${randomUUID()}` }, { text });
  expect(r.status).toBe(200);
  const a = r.lines.at(-1).answer;
  expect(a, JSON.stringify(r.lines.at(-1))).toBeDefined();
  return [...(a.options ?? []), ...(a.closest ?? [])].map((o: { refId: string }) => o.refId);
}
/** How many of these are of the kind. Asked of the database, so places another test file left behind count too. */
async function among(ids: string[], what: "bar" | "club" | "food"): Promise<number> {
  if (!ids.length) return 0;
  const [r] = await env.admin.sql<{ n: number }[]>`
    select count(*)::int as n from (
      select id, category, subcategory from public.places union all select id, category, null from public.events) x
    where id = any(${ids}::uuid[]) and case ${what}
      when 'bar' then category = 'drinks' or subcategory = 'wine_bar'
      when 'club' then category = 'nightlife'
      else category = 'food' end`;
  return r!.n;
}
const nightlife = async (ids: string[]) => (await among(ids, "bar")) + (await among(ids, "club"));

describe("asked for in plain words", () => {
  it.each(["bars", "pubs", "beers", "a bar"])("%s: bars, with a time and without", async (w) => {
    for (const text of [`${w} in Karen tomorrow evening`, `${w} in Karen`]) expect(await among(await shown(text), "bar"), text).toBeGreaterThan(0);
  });
  it.each(["clubs", "nightclub", "lounges", "nights out"])("%s: clubs, with a time and without", async (w) => {
    for (const text of [`${w} in Karen tomorrow evening`, `${w} in Karen`]) expect(await among(await shown(text), "club"), text).toBeGreaterThan(0);
  });
});

describe("not asked for", () => {
  it.each(["somewhere in Karen", "date idea in Karen", "somewhere in Karen tomorrow evening", "date idea in Karen tomorrow evening"])("%s: food, no bar and no club", async (text) => {
    const ids = await shown(text);
    expect(await among(ids, "food")).toBeGreaterThan(0);
    expect(await nightlife(ids)).toBe(0);
  });

  it("events with no time: no club night", async () => {
    const ids = await shown("events in Karen");
    expect(ids).toContain(market);
    expect(ids).not.toContain(clubNight);
  });

  it("a plan for a night out asks for them; a dinner does not", async () => {
    const m = await member(env);
    const user: UserContext = { userId: m.userId, city: "Nairobi", channel: "app", limits: { diet: [], allergies: [], noAlcohol: false }, signedIn: true, phoneVerified: true };
    const picks = async (occasion: "night_out" | "dinner") => {
      const { plan } = await m.client.call("createPlan", { body: { occasion, ...tomorrowEvening() } });
      const a = await env.rt.tilly.finder.ask(user, "somewhere in Karen", { rulesOnly: true, planId: plan.id });
      return a.kind === "options" ? a.options.map((o) => o.refId) : [];
    };
    // The dinner is asked second: an answer kept for the night out must not be given to it.
    expect(await nightlife(await picks("night_out"))).toBeGreaterThan(0);
    const dinner = await picks("dinner");
    expect(await among(dinner, "food")).toBeGreaterThan(0);
    expect(await nightlife(dinner)).toBe(0);
  });

  it("a bar named by its name is still found", async () => {
    const found = await env.rt.catalog.search({ city: "Nairobi", nameContains: (await env.rt.catalog.get(bars[0]!))!.name });
    expect(found.data.map((p) => p.id)).toContain(bars[0]);
  });
});

describe("refused", () => {
  const REFUSALS = ["dinner, no bars", "restaurants not bars", "no bars please", "anything but clubs", "dinner without a bar", "not a club", "no bars or clubs", "live music, no bars"];

  it.each(REFUSALS)("%s: no bar and no club, with a time and without", async (w) => {
    for (const text of [`${w} in Karen tomorrow evening`, `${w} in Karen`]) {
      const ids = await shown(text);
      expect(await nightlife(ids), text).toBe(0);
      // The made-up food places play no live music.
      if (!w.startsWith("live")) expect(await among(ids, "food"), text).toBeGreaterThan(0);
    }
  });

  it.each([["bars, no clubs", "bar", "club"], ["clubs, no bars", "club", "bar"]] as const)("%s: only the one asked for", async (w, yes, no) => {
    for (const text of [`${w} in Karen tomorrow evening`, `${w} in Karen`]) {
      const ids = await shown(text);
      expect(await among(ids, yes), text).toBeGreaterThan(0);
      expect(await among(ids, no), text).toBe(0);
    }
  });

  it.each(REFUSALS.filter((w) => !w.startsWith("live")))("%s, from a guest on a plan link: food only", async (question) => {
    const m = await member(env);
    const { plan } = await m.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const start = new Date(Date.now() + 86_400_000);
    start.setUTCHours(17, 0, 0, 0);
    const r = await askForPlan(env.deps, { planId: plan.id, area: "Karen", start, end: new Date(start.getTime() + 3 * 3600_000), date: null }, question);
    expect(r.kind).toBe("picks");
    const ids = r.picks.map((x) => x.refId);
    expect(await nightlife(ids)).toBe(0);
    expect(await among(ids, "food")).toBeGreaterThan(0);
  });

  it("a night-out plan that refuses clubs: no club", async () => {
    const m = await member(env);
    const user: UserContext = { userId: m.userId, city: "Nairobi", channel: "app", limits: { diet: [], allergies: [], noAlcohol: false }, signedIn: true, phoneVerified: true };
    const { plan } = await m.client.call("createPlan", { body: { occasion: "night_out", ...tomorrowEvening() } });
    const a = await env.rt.tilly.finder.ask(user, "no clubs in Karen tomorrow evening", { rulesOnly: true, planId: plan.id });
    const ids = a.kind === "options" ? a.options.map((o) => o.refId) : [];
    expect(ids.length).toBeGreaterThan(0);
    expect(await among(ids, "club")).toBe(0);
  });
});
