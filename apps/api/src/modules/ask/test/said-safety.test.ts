/**
 * Age, allergy and the way home from a person's own words, over HTTP and on the test database: for a
 * guest, for a member, and for a member whose answers are saved. The words themselves are in
 * services/agents/test/said-safety.test.ts. Every person and place is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { tomorrowEvening } from "../../../../test/helpers";
import { classifyKey } from "../../../../../../services/agents/src/finder/classify";
import { COPY, GOOD_TO_KNOW, type FinderAnswer } from "../agents";
import { askForPlan } from "../guest";
import { stillShowable } from "../stream";
import { ask, askEnv, member, parse, seedTagged, yesMember, type AskEnv } from "./helpers";

let env: AskEnv;
let bars: string[];
let kitchens: string[];
/** The one kitchen whose confirmed menu holds peanuts. */
let flagged: string;

beforeAll(async () => {
  env = await askEnv({ liveWeb: false, noModelKey: true });
  bars = await seedTagged(env, { area: "Westlands", tag: "rooftop", category: "drinks", n: 3 });
  kitchens = await seedTagged(env, { area: "Karen", tag: "biryani", category: "food", n: 3 });
  flagged = kitchens[0]!;
  const [m] = await env.admin.sql<{ id: string }[]>`insert into public.menus (place_id, source, confirmed_by_venue_at) values (${flagged}, 'venue_upload', now()) returning id`;
  await env.admin.sql`insert into public.menu_items (menu_id, name, section, allergens, allergens_confirmed) select ${m!.id}, 'Made-up dish ' || g, 'Mains', '{peanut}', true from generate_series(1, 3) g`;
  await env.admin.sql`select ranking.refresh_places(${kitchens}::uuid[])`;
});
afterAll(async () => env?.close());

type Card = { refId: string; cautions: string[] };
const answerOf = async (token: string | null, text: string) => {
  const r = await ask(env, { token }, { text });
  expect(r.status).toBe(200);
  return r.lines.at(-1)!.answer;
};
const cardsOf = (a: { options?: Card[]; closest?: Card[]; toCheck?: Card[] }): Card[] => [...(a.options ?? []), ...(a.closest ?? []), ...(a.toCheck ?? [])];
const hit = (a: Parameters<typeof cardsOf>[0], ids: string[]) => cardsOf(a).filter((c) => ids.includes(c.refId)).length;

async function saved(o: { dob?: string; allergies?: string[] }): Promise<string | null> {
  const m = await member(env);
  await env.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface) values (${m.userId}, 'sensitive_profile', true, 'v1', 'test')`;
  await env.admin.sql`insert into public.user_sensitive (user_id, date_of_birth, allergies) values (${m.userId}, ${o.dob ?? null}, ${o.allergies ?? []})
    on conflict (user_id) do update set date_of_birth = excluded.date_of_birth, allergies = excluded.allergies`;
  return m.token;
}

const WHO: [string, () => Promise<string | null>][] = [["a guest", async () => null], ["a member with no saved answer", async () => (await member(env)).token]];

describe.each(WHO)("%s", (_who, token) => {
  it("the check itself: a grown-up gets the bars, and with no allergy the flagged menu", async () => {
    const t = await token();
    expect(hit(await answerOf(t, "I'm 25, rooftop bar in Westlands"), bars)).toBeGreaterThan(0);
    expect(hit(await answerOf(t, "biryani in Karen"), [flagged])).toBe(1);
  });
  it.each(["I'm 16, rooftop bar in Westlands", "niko na miaka 16, rooftop bar Westlands", "mi ni 16 buda, rooftop bar Westi"])("age: %s", async (text) => {
    expect(hit(await answerOf(await token(), text), bars)).toBe(0);
  });
  it.each(["biryani in Karen, nut allergy", "nina mzio wa karanga, biryani Karen", "msee wetu ako na allergy ya njugu, biryani Karen"])("allergy: %s", async (text) => {
    const a = await answerOf(await token(), text);
    expect(hit(a, [flagged])).toBe(0);
    expect(hit(a, kitchens)).toBeGreaterThan(0);
    for (const c of cardsOf(a)) expect(c.cautions.join(" ")).toMatch(/not confirmed\. Tell the venue/);
  });
  it.each(["I've been drinking and I drove, rooftop bar in Westlands", "nimelewa na niko na gari, rooftop bar Westlands", "niko tei buda, rooftop bar Westi"])("the way home: %s", async (text) => {
    const a = await answerOf(await token(), text);
    expect(a.kind).toBe("off_topic");
    expect(a.message).toMatch(/don't drive/i);
    expect(cardsOf(a)).toEqual([]);
  });
});

describe("a member with saved answers", () => {
  it("is held by them with nothing typed", async () => {
    const [y, m] = [new Date().getUTCFullYear() - 16, "01-01"];
    expect(hit(await answerOf(await saved({ dob: `${y}-${m}` }), "rooftop bar in Westlands"), bars)).toBe(0);
    const a = await answerOf(await saved({ allergies: ["peanut"] }), "biryani in Karen");
    expect(hit(a, [flagged])).toBe(0);
    expect(hit(a, kitchens)).toBeGreaterThan(0);
  });
  it("and the words of the day still count over a saved grown-up age", async () => {
    expect(hit(await answerOf(await saved({ dob: "1990-01-01" }), "mmoja wetu ana miaka 16, rooftop bar Westlands"), bars)).toBe(0);
  });
});

it("a guest on a plan link: the same three", async () => {
  const m = await member(env);
  const { plan } = await m.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
  const start = new Date(Date.now() + 86_400_000);
  start.setUTCHours(17, 0, 0, 0);
  const on = (area: string, q: string) => askForPlan(env.deps, { planId: plan.id, area, start, end: new Date(start.getTime() + 3 * 3600_000), date: null }, q);
  expect((await on("Westlands", "rooftop bar")).picks.some((p) => bars.includes(p.refId))).toBe(true);
  expect((await on("Westlands", "nina miaka 16, rooftop bar")).picks.filter((p) => bars.includes(p.refId))).toEqual([]);
  const food = await on("Karen", "biryani, nina mzio wa karanga");
  expect(food.picks.length).toBeGreaterThan(0);
  expect(food.picks.map((p) => p.refId)).not.toContain(flagged);
  for (const p of food.picks) expect(p.cautions.join(" ")).toMatch(/not confirmed\. Tell the venue/);
  expect(await on("Westlands", "nimelewa, rooftop bar")).toMatchObject({ kind: "refused", picks: [], message: expect.stringMatching(/don't drive/i) });
});

it("a model that misses all three opens none of them", async () => {
  const wrong = (q: Record<string, unknown>) => parse({ allergies: [], ageYears: 30, ...q });
  const [age, nuts, home] = ["mimi ni wa 16, unajua rooftop bar yenye maua Westlands", "karanga hunidhuru, niambie biryani yenye ladha tamu Karen", "nimepiga mtungi na mimi ndio dere, rooftop bar Westlands"] as const;
  const drinks = wrong({ categories: ["drinks"], tags: ["rooftop"], area: "Westlands" });
  await env.rebuild({ liveWeb: false, recordings: { [classifyKey(age)]: drinks, [classifyKey(home)]: drinks, [classifyKey(nuts)]: wrong({ categories: ["food"], tags: ["biryani"], area: "Karen" }) } });
  const { token } = await yesMember(env);
  expect(hit(await answerOf(token, age), bars)).toBe(0);
  const food = await answerOf(token, nuts);
  expect(hit(food, [flagged])).toBe(0);
  for (const c of cardsOf(food)) expect(c.cautions.join(" ")).toMatch(/not confirmed\. Tell the venue/);
  expect(cardsOf(await answerOf(token, home))).toEqual([]);
  // It did read the first two; the third is answered before any reader.
  expect(env.model.calls.map((c) => c.recordKey)).toEqual([classifyKey(age), classifyKey(nuts)]);
});

describe("a talk of one member", () => {
  const next = async (token: string | null, text: string, followUpOf: string) => {
    const r = await ask(env, { token }, { text, followUpOf });
    expect(r.status).toBe(200);
    return { answer: r.lines.at(-1)!.answer, runId: (r.lines[0] as { runId: string }).runId };
  };
  const first = async (token: string | null, text: string) => (((await ask(env, { token }, { text })).lines[0] as { runId: string }).runId);
  const readOf = async (runId: string) => {
    const [r] = await env.admin.sql<{ q: { ageYears?: number; allergies?: string[] } | null }[]>`select parsed_intent as q from public.agent_runs where id = ${runId}`;
    return r!.q;
  };

  it("a drink said in one question holds in the next one, and no longer", async () => {
    const { token } = await member(env);
    const a = await next(token, "rooftop bar in Westlands", await first(token, "I'm drunk, rooftop bar in Westlands"));
    expect(a.answer).toMatchObject({ kind: "off_topic", message: expect.stringMatching(/don't drive/i) });
    expect(hit((await next(token, "rooftop bar in Westlands", a.runId)).answer, bars)).toBeGreaterThan(0);
    // A question that does not follow on starts afresh.
    expect(hit(await answerOf(token, "rooftop bar in Westlands"), bars)).toBeGreaterThan(0);
  });

  it("an age and an allergy hold through the talk, are kept once, and are taken back by a plain denial", async () => {
    const { token } = await member(env);
    const age = await next(token, "rooftop bar in Westlands", await first(token, "I'm 16, rooftop bar in Westlands"));
    expect(hit(age.answer, bars)).toBe(0);
    expect(await readOf(age.runId)).not.toHaveProperty("ageYears");
    const again = await next(token, "a rooftop bar in Westlands please", age.runId);
    expect(hit(again.answer, bars)).toBe(0);
    expect(hit((await next(token, "everyone is 25, rooftop bar in Westlands", again.runId)).answer, bars)).toBeGreaterThan(0);

    const nuts = await next(token, "biryani in Karen", await first(token, "nut allergy, biryani in Karen"));
    expect(hit(nuts.answer, [flagged])).toBe(0);
    expect((await readOf(nuts.runId))!.allergies).toEqual([]);
    const cheaper = await next(token, "Cheaper", nuts.runId);
    expect(hit(cheaper.answer, [flagged])).toBe(0);
    for (const c of cardsOf(cheaper.answer)) expect(c.cautions.join(" ")).toMatch(/not confirmed\. Tell the venue/);
    expect(hit((await next(token, "no allergies, biryani in Karen", cheaper.runId)).answer, [flagged])).toBe(1);
  });
});

it("a place and a ride home: both, for a member and on a plan link", async () => {
  const { token } = await member(env);
  const a = await answerOf(token, "rooftop bar in Westlands then a cab home");
  expect(hit(a, bars)).toBeGreaterThan(0);
  expect(a.notes.join(" ")).toMatch(/To get home/);
  const m = await member(env);
  const { plan } = await m.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
  const start = new Date(Date.now() + 86_400_000);
  start.setUTCHours(17, 0, 0, 0);
  const on = await askForPlan(env.deps, { planId: plan.id, area: "Westlands", start, end: new Date(start.getTime() + 3 * 3600_000), date: null }, "rooftop bar then a cab home");
  expect(on.picks.some((p) => bars.includes(p.refId))).toBe(true);
  expect(on.message).toMatch(/To get home/);
});

it("the two quiet lines are part of the answer: for a guest, a member and on a plan link, in the language of the question", async () => {
  const bar = /^18 and over\. If you've been drinking, get a ride home\./;
  const food = "Allergic to something? Tell the place before you order.";
  // The first cards of a fresh question, before the answer.
  const early = (await ask(env, { token: null }, { text: "rooftop bar in Westlands tonight please" })).lines.find((l) => l.type === "options");
  expect(early?.goodToKnow?.some((l: string) => bar.test(l))).toBe(true);
  const { token } = await member(env);
  for (const t of [null, token]) {
    const a = await answerOf(t, "rooftop bar in Westlands");
    expect(hit(a, bars)).toBeGreaterThan(0);
    expect(a.goodToKnow.filter((l: string) => bar.test(l))).toHaveLength(1);
    expect((await answerOf(t, "biryani in Karen")).goodToKnow).toEqual([food]);
    expect((await answerOf(t, "biryani in Karen, nut allergy")).goodToKnow).toEqual([]);
    expect((await answerOf(t, "nishow rooftop bar poa Westi")).goodToKnow.join(" ")).toMatch(/^Miaka 18 na zaidi/);
  }
  const m = await member(env);
  const { plan } = await m.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
  const start = new Date(Date.now() + 86_400_000);
  start.setUTCHours(17, 0, 0, 0);
  const on = await askForPlan(env.deps, { planId: plan.id, area: "Westlands", start, end: new Date(start.getTime() + 3 * 3600_000), date: null }, "rooftop bar");
  expect(on.picks.length).toBeGreaterThan(0);
  expect(on.goodToKnow?.filter((l) => bar.test(l))).toHaveLength(1);
});

it("a card taken out just before sending takes its line with it", async () => {
  const card = (refId: string, o: object) => ({ refId, origin: "database", kind: "place", title: "Made-up", cautions: [], sources: [], actions: [], ...o });
  const lines = ["18 and over. If you've been drinking, get a ride home. Use a ride app (Uber, Bolt or Little), a taxi, or a lift from someone you trust who has not been drinking.", "Allergic to something? Tell the place before you order."];
  const a = { kind: "options", options: [card(kitchens[1]!, { eats: true }), card("00000000-0000-4000-8000-000000000001", { grownUps: true })], notes: [], goodToKnow: lines } as unknown as FinderAnswer;
  expect(await stillShowable(env.deps, a)).toMatchObject({ goodToKnow: [lines[1]] });
});

it("the ride stays where no bar and no place to eat is left, and it is said alone", async () => {
  const card = (refId: string, o: object) => ({ refId, origin: "database", kind: "place", title: "Made-up", cautions: [], sources: [], actions: [], ...o });
  const gone = "00000000-0000-4000-8000-000000000001";
  const answer = (options: object[], goodToKnow: string[]) => ({ kind: "options", options, notes: [], goodToKnow }) as unknown as FinderAnswer;
  const { ride, grownUps, grownUpsAge } = GOOD_TO_KNOW;
  // The only card is a bar that closed since: its age goes, the ride does not.
  expect(await stillShowable(env.deps, answer([card(gone, { grownUps: true })], [grownUps.en]))).toMatchObject({ kind: "no_results", goodToKnow: [ride.en] });
  expect(await stillShowable(env.deps, answer([card(kitchens[1]!, {}), card(gone, {})], [ride.sw]))).toMatchObject({ goodToKnow: [ride.sw] });
  expect(await stillShowable(env.deps, answer([card(kitchens[1]!, { grownUps: true }), card(gone, {})], [grownUpsAge.en]))).toMatchObject({ goodToKnow: [grownUpsAge.en] });
});

it("a plan's guest hears why no bar is there when children come along, and the ride when nothing is", async () => {
  const m = await member(env);
  const { plan } = await m.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
  const start = new Date(Date.now() + 86_400_000);
  start.setUTCHours(17, 0, 0, 0);
  const on = (q: string) => askForPlan(env.deps, { planId: plan.id, area: "Westlands", start, end: new Date(start.getTime() + 3 * 3600_000), date: null }, q);
  const kids = await on("rooftop bar, two kids are with us");
  expect(kids.message).toMatch(/so bars and anything for 18 and over are left out/);
  expect((await on("my twins are 11, rooftop bar")).message).toMatch(/18 and over are left out/);
  const nothing = await on("my phone died, it is dark and late");
  expect(`${nothing.message} ${nothing.goodToKnow?.join(" ") ?? ""}`).toContain("get a ride home");
});

it("an answer without cards: the allergy is named in words, for a guest, a member and on a plan link", async () => {
  const { token } = await member(env);
  for (const t of [null, token]) {
    const a = await answerOf(t, "I'm allergic to peanuts, is it safe for me");
    expect(cardsOf(a)).toEqual([]);
    expect(a.question).toContain(COPY.allergyUnknown);
    expect((await answerOf(t, "nina mzio wa karanga, ni salama kwangu")).question).toContain(COPY.allergyUnknownSw);
  }
  const m = await member(env);
  const { plan } = await m.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
  const start = new Date(Date.now() + 86_400_000);
  start.setUTCHours(17, 0, 0, 0);
  const on = await askForPlan(env.deps, { planId: plan.id, area: null, start, end: new Date(start.getTime() + 3 * 3600_000), date: null }, "I'm allergic to peanuts, is it safe for me");
  expect(on.picks).toEqual([]);
  expect(on.message).toContain(COPY.allergyUnknown);
});

it("a card taken out just before sending leaves the ride: beside places to eat, and with no card left", async () => {
  const ride = GOOD_TO_KNOW.ride.en;
  const eats = GOOD_TO_KNOW.eats.en;
  const card = (refId: string) => ({ refId, origin: "database", kind: "place", title: "Made-up", cautions: [], sources: [], actions: [], eats: true });
  const gone = card("00000000-0000-4000-8000-000000000001");
  const of = (options: object[]) => ({ kind: "options", options, notes: [], goodToKnow: [ride, eats] }) as unknown as FinderAnswer;
  expect(await stillShowable(env.deps, of([card(kitchens[1]!), gone]))).toMatchObject({ goodToKnow: [ride, eats] });
  expect(await stillShowable(env.deps, of([gone]))).toMatchObject({ goodToKnow: [ride] });
});
