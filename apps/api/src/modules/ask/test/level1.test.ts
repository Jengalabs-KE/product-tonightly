/**
 * Ask level 1 through `askLevel1` (level1.ts): the route the Ask stream takes, with no database.
 * The made-up hub is the fixture list in services/agents; the clock is Thursday 3 Dec 2026, 2pm Nairobi.
 * No model key is set anywhere in this file, and no real person, number or venue contact is used.
 */
import { describe, expect, it } from "vitest";
import {
  AuditLog,
  BudgetBreaker,
  CounterIds,
  Finder,
  FixtureProvider,
  ManualClock,
  MVP_LIMITS,
  NAIROBI,
  chainFromEnv,
  createMockTools,
  liveFromEnv,
  type FinderAnswer,
  type FinderOption,
  type RecordingSet,
  type UserContext,
} from "../agents";
import { ANON_ASKS_PER_DAY, askLevel1, level1Route, type Level1Runtime } from "../level1";

const NOW = "2026-12-03T11:00:00Z";
const NO_LIMITS = { diet: [], allergies: [], noAlcohol: false };

const member = (id = "member-1"): UserContext => ({ userId: id, city: "Nairobi", channel: "app", limits: NO_LIMITS, signedIn: true, phoneVerified: true, liveWebAllowed: true });
const visitor = (id = "anon:ip:test|dev:test"): UserContext => ({ userId: id, city: "Nairobi", channel: "app", limits: NO_LIMITS, signedIn: false, phoneVerified: false, liveWebAllowed: false });

function runtime(o: { mode?: "fixture" | "live" | "off"; recordings?: RecordingSet; limits?: typeof MVP_LIMITS; breaker?: BudgetBreaker } = {}) {
  const clock = new ManualClock(NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const model = new FixtureProvider(o.recordings ?? {});
  const limits = o.limits ?? MVP_LIMITS;
  const finder = new Finder({ model, tools, clock, ids, audit: new AuditLog(clock), liveWeb: false, limits, breaker: o.breaker });
  const rt: Level1Runtime = { tilly: { finder }, setup: { modes: { model: o.mode ?? "fixture" } }, limits };
  return { rt, model, finder, clock, tools };
}

const cardsOf = (a: FinderAnswer): FinderOption[] => (a.kind === "options" ? a.options : a.kind === "no_results" ? a.closest : []);

describe("Ask level 1 with no model key (askLevel1)", () => {
  it("rooftop for 6 tonight in Westlands answers with hub cards, with the model never called", async () => {
    for (const mode of ["fixture", "off"] as const) {
      const { rt, model } = runtime({ mode });
      const r = await askLevel1(rt, member(), "rooftop for 6 tonight in Westlands");
      expect(r.route).toBe("rules");
      expect(r.answer.kind).toBe("options");
      expect(cardsOf(r.answer).map((o) => o.refId)).toEqual(expect.arrayContaining(["pl_034", "pl_035"]));
      expect(r.answer.meta?.parsedBy).toBe("rules");
      expect(r.answer.cost.totalUsd).toBe(0);
      expect(model.calls).toHaveLength(0);
      expect(r.check).toMatchObject({ dropped: 0 });
    }
  });

  it("every card has a hub id and its checked date", async () => {
    const { rt } = runtime();
    const r = await askLevel1(rt, member(), "rooftop for 6 tonight in Westlands");
    const cards = cardsOf(r.answer);
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) {
      expect(c.origin).toBe("database");
      expect(c.refId).toMatch(/^pl_\d+$|^ev_\d+$/);
      expect(Date.parse(c.freshness.checkedAt)).not.toBeNaN();
    }
  });

  it("a card with no hub record is never shown, whatever the finder returned (made-up web find, empty id, no date)", async () => {
    const base = { requestId: "r1", cost: { totalUsd: 0, lines: [] }, levelReached: 1 as const, cached: false };
    const fake: FinderOption = {
      refId: "live:made-up", origin: "live", kind: "place", title: "Invented Lounge", why: "x", trust: "unconfirmed", trustLabel: "Unconfirmed", confidence: 0.5,
      freshness: { checkedAt: NOW, label: "" }, sources: [], cautions: [], actions: [], level: 2,
    };
    const noDate: FinderOption = { ...fake, refId: "pl_001", origin: "database", level: 1, freshness: { checkedAt: "", label: "" } };
    const stub: Level1Runtime = {
      ...runtime().rt,
      tilly: {
        finder: {
          ask: async () => ({ ...base, kind: "options", intro: "i", options: [fake, noDate], notes: [], feedback: "f", followUps: [] }) as FinderAnswer,
        },
      },
    };
    const r = await askLevel1(stub, member(), "anything");
    expect(r.answer.kind).toBe("no_results");
    expect(cardsOf(r.answer)).toEqual([]);
    expect(JSON.stringify(r.answer)).not.toContain("Invented Lounge");
    expect(r.check).toEqual({ kept: 0, dropped: 2 });
  });

  it("an Ask with no match says so plainly and suggests the closest real place", async () => {
    const { rt } = runtime();
    const r = await askLevel1(rt, member(), "sushi in Karen");
    expect(r.answer.kind).toBe("no_results");
    if (r.answer.kind !== "no_results") return;
    expect(r.answer.message).toMatch(/^Nothing on our list yet for sushi in Karen/);
    expect(r.answer.closest.map((o) => o.refId)).toEqual(["pl_014"]);
    expect(r.answer.message).toContain("Tokyo Tides");
    // Nothing else is named.
    expect(r.answer.message).not.toMatch(/Skyline|Altitude|Spice Route/);
  });

  it("an out-of-scope Ask gets the polite refusal", async () => {
    const { rt, model } = runtime();
    for (const text of ["write me a poem about the sea", "andika shairi kuhusu mapenzi", "nisaidie na homework ya hesabu"]) {
      const r = await askLevel1(rt, member(), text);
      expect(r.answer.kind).toBe("off_topic");
      expect(r.answer.kind === "off_topic" && r.answer.message).toMatch(/I help with going out/);
    }
    expect(model.calls).toHaveLength(0);
  });

  it("the free daily cap is enforced with a set clock, and the next day it opens again", async () => {
    const { rt, clock } = runtime();
    for (let i = 0; i < 20; i++) expect((await askLevel1(rt, member("cap"), "pizza in Kileleshwa")).answer.kind).toBe("options");
    const over = await askLevel1(rt, member("cap"), "pizza in Kileleshwa");
    expect(over.answer.kind).toBe("rate_limited");
    expect(over.answer.kind === "rate_limited" && over.answer.message).toBe("You’ve used today’s 20 Asks. Come back tomorrow, or browse what’s on tonight.");
    clock.set("2026-12-03T21:30:00Z"); // after midnight in Nairobi
    expect((await askLevel1(rt, member("cap"), "pizza in Kileleshwa")).answer.kind).toBe("options");
  });

  it("a visitor's cap line says 10 and offers sign-in", async () => {
    const { rt } = runtime({ limits: { ...MVP_LIMITS, requestsPerDay: ANON_ASKS_PER_DAY } });
    for (let i = 0; i < ANON_ASKS_PER_DAY; i++) expect((await askLevel1(rt, visitor(), "pizza in Kileleshwa")).answer.kind).toBe("options");
    const over = await askLevel1(rt, visitor(), "pizza in Kileleshwa");
    expect(over.answer.kind).toBe("rate_limited");
    expect(over.answer.kind === "rate_limited" && over.answer.message).toMatch(/today’s 10 Asks.*Sign in/);
  });
});

describe("the same route with a model switched on", () => {
  const recordings: RecordingSet = {};

  it("only a live model host turns the model route on", () => {
    expect(level1Route("fixture")).toBe("rules");
    expect(level1Route("off")).toBe("rules");
    expect(level1Route("live")).toBe("model");
  });

  it("the free-host chain (openai-compat) takes the model route; with no usable host it stays on the rules", () => {
    const on = liveFromEnv({ TILLY_MODEL_PROVIDER: "openai-compat", TILLY_MODEL_CHAIN: "groq,cerebras,gemini", GROQ_API_KEY: "fake-key", TILLY_GROQ_MODEL: "m" });
    expect(on.modes.model).toBe("live");
    expect(level1Route(on.modes.model)).toBe("model");
    const none = liveFromEnv({ TILLY_MODEL_PROVIDER: "openai-compat", TILLY_MODEL_CHAIN: "groq,cerebras,gemini" });
    expect(level1Route(none.modes.model)).toBe("rules");
    expect(level1Route(liveFromEnv({}).modes.model)).toBe("rules");
  });

  it("with every free host at its limit, the Ask is answered by the rules, not an error", async () => {
    const hosts: string[] = [];
    const fetchImpl = (async (u: string | URL) => {
      hosts.push(new URL(String(u)).host);
      return new Response('{"error":{"message":"rate limit"}}', { status: 429 });
    }) as typeof fetch;
    const env = { TILLY_MODEL_CHAIN: "groq,cerebras,gemini", GROQ_API_KEY: "a", CEREBRAS_API_KEY: "b", GEMINI_API_KEY: "c", TILLY_GROQ_MODEL: "m", TILLY_CEREBRAS_MODEL: "m", TILLY_GEMINI_MODEL: "m" };
    const model = chainFromEnv(env, { fetchImpl }).provider!;
    const clock = new ManualClock(NOW);
    const ids = new CounterIds();
    const finder = new Finder({ model, tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock), liveWeb: false });
    const rt: Level1Runtime = { tilly: { finder }, setup: { modes: { model: "live" } }, limits: MVP_LIMITS };
    // Words the rules do not all know, so the finder asks the model: a plain "pizza in Kileleshwa"
    // is read by the rules alone and no host is called.
    const r = await askLevel1(rt, member(), "pizza in Kileleshwa for my cousin's graduation");
    expect(r.route).toBe("model");
    expect(r.answer.kind).toBe("options");
    expect(r.answer.meta?.parsedBy).toBe("rules");
    expect(hosts).toEqual(["api.groq.com", "api.cerebras.ai", "generativelanguage.googleapis.com"]);
  });

  it("with a host on, the parse comes from the model; the cards are still hub cards", async () => {
    // The recording key is the finder's own (classifyKey): "finder.classify:" + the normalised text.
    recordings["finder.classify:a cosy rooftop for 6 tonight in westlands"] = {
      reply: { topic: "going_out", intent: "venue", categories: ["drinks"], tags: ["rooftop"], area: "Westlands", when: { kind: "tonight" }, partySize: 6 },
    };
    const { rt, model } = runtime({ mode: "live", recordings });
    const r = await askLevel1(rt, member(), "a cosy rooftop for 6 tonight in Westlands");
    expect(r.route).toBe("model");
    expect(r.answer.meta?.parsedBy).toBe("model");
    expect(model.calls).toHaveLength(1);
    expect(cardsOf(r.answer).map((o) => o.refId)).toEqual(expect.arrayContaining(["pl_034"]));
    expect(r.check.dropped).toBe(0);
  });

  it("with a host on but the spend cap tripped, the Ask is still answered by the rules", async () => {
    const clock = new ManualClock(NOW);
    const breaker = new BudgetBreaker(clock, NAIROBI, { tier_s: 25, search: 25, pages: 25, social: 10 });
    breaker.trip("tier_s");
    const { rt, model } = runtime({ mode: "live", recordings, breaker });
    // "cosy" is not understood by the rules, so this Ask would go to the model: with the breaker tripped it falls back to them.
    const r = await askLevel1(rt, member(), "a cosy pizza place in Kileleshwa");
    expect(r.answer.kind).toBe("options");
    expect(r.answer.meta?.parsedBy).toBe("rules");
    expect(model.calls).toHaveLength(0);
  });

  it("a live find on the model route is kept, never dropped by the hub check (review finding 2)", async () => {
    const base = { requestId: "r2", cost: { totalUsd: 0.005, lines: [] }, levelReached: 2 as const, cached: false };
    const live: FinderOption = {
      refId: "live:found-1", origin: "live", kind: "place", title: "Found Cafe", why: "x", trust: "unconfirmed", trustLabel: "Unconfirmed", confidence: 0.5,
      freshness: { checkedAt: NOW, label: "" }, sources: [], cautions: [], actions: [], level: 2,
    };
    const stub = (mode: "live" | "fixture"): Level1Runtime => ({
      ...runtime().rt,
      setup: { modes: { model: mode } },
      tilly: { finder: { ask: async () => ({ ...base, kind: "options", intro: "Here is 1 pick for cafe.", options: [live], notes: [], feedback: "f", followUps: [] }) as FinderAnswer } },
    });
    const kept = await askLevel1(stub("live"), member(), "cafe");
    expect(kept.answer.kind).toBe("options");
    expect(cardsOf(kept.answer).map((o) => o.refId)).toEqual(["live:found-1"]);
    // On the rules route a live card is still never shown.
    const dropped = await askLevel1(stub("fixture"), member(), "cafe");
    expect(dropped.answer.kind).toBe("no_results");
  });

  it("the rules route does not run level 2 even with web search on (review finding 7)", async () => {
    const clock = new ManualClock(NOW);
    const ids = new CounterIds();
    const finder = new Finder({ model: new FixtureProvider({}), tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock), liveWeb: true, limits: MVP_LIMITS });
    const rt: Level1Runtime = { tilly: { finder }, setup: { modes: { model: "off" } }, limits: MVP_LIMITS };
    const r = await askLevel1(rt, member(), "sushi in Karen");
    expect(r.answer.levelReached).toBeLessThanOrEqual(1);
    expect(r.answer.cost.totalUsd).toBe(0);
  });
});
