/**
 * Bars and clubs come from Tilly when the words ask for them, and only then: with a time in the Ask
 * (find_things) and without one (the older path). On her written rules, no model. Made-up places only.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fakeIp } from "../../../../test/helpers";
import type { UserContext } from "../agents";
import { ask, askEnv, member, seedEvent, seedTagged, type AskEnv } from "./helpers";
import { tomorrowEvening } from "../../../../test/helpers";

let env: AskEnv;
let bars: string[];
let clubs: string[];
let food: string[];
let clubNight: string;
let market: string;
/** Bars filed as something else: never shown unasked. */
let hidden: string[];

beforeAll(async () => {
  env = await askEnv({ liveWeb: false, noModelKey: true });
  bars = await seedTagged(env, { area: "Karen", tag: "pxa-any", category: "drinks", n: 3 });
  clubs = await seedTagged(env, { area: "Karen", tag: "pxa-any", category: "nightlife", n: 3 });
  food = await seedTagged(env, { area: "Karen", tag: "pxa-any", category: "food", n: 3 });
  // A wine bar filed under stays is still a bar.
  const [snug] = await seedTagged(env, { area: "Karen", tag: "pxa-any", category: "hospitality", n: 1 });
  await env.admin.sql`update public.places set subcategory = 'wine_bar' where id = ${snug!}`;
  await env.admin.sql`select ranking.refresh_places(${[snug!]}::uuid[])`;
  hidden = [snug!];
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
const among = (ids: string[], set: string[]) => ids.filter((id) => set.includes(id)).length;

describe("asked for in plain words", () => {
  it.each(["bars", "pubs", "beers", "a bar"])("%s: bars, with a time and without", async (w) => {
    for (const text of [`${w} in Karen tomorrow evening`, `${w} in Karen`]) expect(among(await shown(text), bars), text).toBeGreaterThan(0);
  });
  it.each(["clubs", "nightclub", "lounges", "nights out"])("%s: clubs, with a time and without", async (w) => {
    for (const text of [`${w} in Karen tomorrow evening`, `${w} in Karen`]) expect(among(await shown(text), clubs), text).toBeGreaterThan(0);
  });
});

describe("not asked for", () => {
  it.each(["somewhere in Karen", "date idea in Karen", "somewhere in Karen tomorrow evening", "date idea in Karen tomorrow evening"])("%s: food, no bar and no club", async (text) => {
    const ids = await shown(text);
    expect(among(ids, food)).toBeGreaterThan(0);
    expect(among(ids, [...bars, ...clubs, ...hidden, clubNight])).toBe(0);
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
    expect(among(await picks("night_out"), [...bars, ...clubs])).toBeGreaterThan(0);
    const dinner = await picks("dinner");
    expect(among(dinner, food)).toBeGreaterThan(0);
    expect(among(dinner, [...bars, ...clubs])).toBe(0);
  });

  it("a bar named by its name is still found", async () => {
    const found = await env.rt.catalog.search({ city: "Nairobi", nameContains: (await env.rt.catalog.get(bars[0]!))!.name });
    expect(found.data.map((p) => p.id)).toContain(bars[0]);
  });
});
