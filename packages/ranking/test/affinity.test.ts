/**
 * Learned affinity (pex32), the pure parts: the learner, and the order it gives Explore. The
 * database side is in test/db/affinity.test.ts and supabase/tests/pex_affinity_test.sql.
 *
 * Every row here is made up: ids are words, venues and organisers are called "Test ...".
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AFFINITY_DEFAULTS,
  AFFINITY_SIGNALS,
  affinityWord,
  learnAffinity,
  parseAffinitySettings,
  personaliseCandidates,
  type AffinityCandidate,
  type AffinityScore,
  type AffinitySettings,
  type AffinitySignal,
} from "../src/affinity.js";
import {
  EXPLORE_WINDOWS,
  applyExploreRules,
  resolveExploreWindow,
  type CityCalendar,
  type ExploreRequest,
  type ExploreWindowName,
} from "../src/explore.js";
import * as ranking from "../src/index.js";

const NAIROBI: CityCalendar = { timeZone: "Africa/Nairobi", holidays: [] };
/** A Nairobi wall-clock time as an instant. 4 Dec 2026 is a Friday. */
const eat = (t: string) => new Date(`${t}:00+03:00`);
const NOW = eat("2026-12-04T10:00");
const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);

/** The switch turned on, for the tests only. The shipped default is off. */
const ON: AffinitySettings = { ...AFFINITY_DEFAULTS, enabled: true };

const savedLiveMusic = (n: number): AffinitySignal[] =>
  Array.from({ length: n }, (_, i) => ({
    signal: "save" as const,
    at: daysAgo(i + 1),
    categories: ["nightlife"],
    tags: ["live-music"],
  }));

function event(id: string, score: number, startsAt: string, over: Partial<AffinityCandidate> = {}): AffinityCandidate {
  return { kind: "event", id, score, category: "culture", startsAt: eat(startsAt), ...over };
}
const liveMusic = (id: string, score: number, startsAt: string) =>
  event(id, score, startsAt, { category: "nightlife", tags: ["live music"] });

function order(candidates: AffinityCandidate[], request: ExploreRequest, at: Date): string[] {
  const window = resolveExploreWindow(request, at, NAIROBI);
  return applyExploreRules(candidates, request, window).cards.map((c) => c.id);
}

describe("a person with 3 saved live-music events", () => {
  const scores = learnAffinity(savedLiveMusic(3), NOW);
  const tonight = [
    event("test-gallery-night", 0.7, "2026-12-04T19:00"),
    liveMusic("test-jazz-night", 0.55, "2026-12-04T20:00"),
    event("test-film-night", 0.6, "2026-12-04T19:30", { category: "family" }),
  ];

  it("sees live music higher tonight", () => {
    expect(order(tonight, { window: "tonight" }, NOW)).toEqual(["test-gallery-night", "test-film-night", "test-jazz-night"]);
    const mine = personaliseCandidates(tonight, { settings: ON, consent: true, affinity: scores });
    expect(mine.personalised).toBe(true);
    expect(order(mine.candidates, { window: "tonight" }, NOW)[0]).toBe("test-jazz-night");
  });

  // A time inside each window, asked on Friday 4 Dec at 10:00.
  const cases: Record<ExploreWindowName, { request: ExploreRequest; startsAt: string }> = {
    now: { request: { window: "now" }, startsAt: "2026-12-04T11:00" },
    today: { request: { window: "today" }, startsAt: "2026-12-04T14:00" },
    tonight: { request: { window: "tonight" }, startsAt: "2026-12-04T20:00" },
    tomorrow: { request: { window: "tomorrow" }, startsAt: "2026-12-05T20:00" },
    day: { request: { window: "day", date: "2026-12-10" }, startsAt: "2026-12-10T20:00" },
    weekend: { request: { window: "weekend" }, startsAt: "2026-12-05T20:00" },
  };

  it.each(EXPLORE_WINDOWS)("gets the same lift in the %s window", (name) => {
    const { request, startsAt } = cases[name];
    const rows = [event("test-gallery", 0.7, startsAt), liveMusic("test-jazz", 0.55, startsAt)];
    expect(order(rows, request, NOW)).toEqual(["test-gallery", "test-jazz"]);
    const mine = personaliseCandidates(rows, { settings: ON, consent: true, affinity: scores });
    expect(order(mine.candidates, request, NOW)).toEqual(["test-jazz", "test-gallery"]);
    expect(mine.candidates[1]!.score - 0.55).toBeCloseTo(ON.lift, 10);
    expect(mine.candidates[0]!.score).toBe(0.7);
  });
});

/** A mixed set with something every learned target kind can reach. */
const FIXTURES: AffinityCandidate[] = [
  event("test-e1", 0.9, "2026-12-04T19:00", { areaId: "area-a", organiser: "Test Stage Co" }),
  liveMusic("test-e2", 0.2, "2026-12-04T20:00"),
  liveMusic("test-e3", 0.2, "2026-12-04T21:00"),
  event("test-e4", 0.5, "2026-12-04T14:00", { placeId: "test-hall", areaId: "area-b" }),
  event("test-e5", 0.4, "2026-12-05T20:00", { organiser: "Test Jazz Collective" }),
  { kind: "place", id: "test-hall", score: 0.3, category: "drinks", tags: ["rooftop"], areaId: "area-b" },
  { kind: "place", id: "test-grill", score: 0.8, category: "food", areaId: "area-a" },
  { kind: "place", id: "test-cafe", score: 0.6, category: "food", areaId: "area-a" },
  { kind: "activity", id: "test-walk", score: 0.45, category: "wellness", dayParts: ["morning", "afternoon"] },
  { kind: "activity", id: "test-karaoke", score: 0.1, category: "nightlife", tags: ["live music"] },
];

const STRONG: AffinityScore[] = [
  { kind: "tag", key: "live music", score: 1 },
  { kind: "tag", key: "rooftop", score: 0.8 },
  { kind: "place", key: "test-hall", score: 1 },
  { kind: "organiser", key: "test jazz collective", score: 1 },
  { kind: "category", key: "food", score: -1 },
  { kind: "area", key: "area-a", score: -0.5 },
];

const everyWindow: ExploreRequest[] = EXPLORE_WINDOWS.map((window) =>
  window === "day" ? { window, date: "2026-12-05" } : { window },
);

describe("with personalisation off, nothing moves", () => {
  it("the strong scores do reorder the fixture set when consent is on", () => {
    const mine = personaliseCandidates(FIXTURES, { settings: ON, consent: true, affinity: STRONG });
    expect(order(mine.candidates, { window: "tonight" }, NOW)).not.toEqual(order(FIXTURES, { window: "tonight" }, NOW));
  });

  it("with consent off the order equals the non-personal order item for item", () => {
    const off = personaliseCandidates(FIXTURES, { settings: ON, consent: false, affinity: STRONG });
    expect(off.personalised).toBe(false);
    expect(off.candidates).toHaveLength(FIXTURES.length);
    off.candidates.forEach((c, i) => expect(c).toBe(FIXTURES[i]));
    for (const request of everyWindow) {
      expect(order(off.candidates, request, NOW)).toEqual(order(FIXTURES, request, NOW));
    }
  });

  it("with the switch at its default, personalisation is OFF and no personal order is served, consent on or not", () => {
    expect(AFFINITY_DEFAULTS.enabled).toBe(false);
    for (const stored of [undefined, null, {}, { enabled: false }, { enabled: "true" }, { enabled: 1 }, []]) {
      expect(parseAffinitySettings(stored).enabled).toBe(false);
    }
    const served = personaliseCandidates(FIXTURES, { settings: parseAffinitySettings(undefined), consent: true, affinity: STRONG });
    expect(served.personalised).toBe(false);
    served.candidates.forEach((c, i) => expect(c).toBe(FIXTURES[i]));
  });

  it("the migration ships the switch off, with the same values as the code's defaults", () => {
    const sql = readFileSync(new URL("../../../supabase/migrations/20261207121000_pex_05_affinity.sql", import.meta.url), "utf8");
    const stored = /'ranking\.affinity',\s*'(\{.*?\})', false,/s.exec(sql)?.[1];
    expect(parseAffinitySettings(JSON.parse(stored!))).toEqual(AFFINITY_DEFAULTS);
  });

  it("a Plan never gets a personal order", () => {
    const shared = personaliseCandidates(FIXTURES, { settings: ON, consent: true, affinity: STRONG, for: { plan: "test-plan" } });
    expect(shared.personalised).toBe(false);
    shared.candidates.forEach((c, i) => expect(c).toBe(FIXTURES[i]));
    expect(personaliseCandidates(FIXTURES, { settings: ON, consent: true, affinity: STRONG, for: "me" }).personalised).toBe(true);
  });
});

describe("hides", () => {
  const hides = [{ kind: "event" as const, id: "TEST-E2" }, { kind: "place" as const, id: "test-grill" }];

  it.each([
    ["on", true, ON],
    ["off", false, ON],
    ["on with the switch off", true, AFFINITY_DEFAULTS],
  ] as const)("remove the item with consent %s", (_name, consent, settings) => {
    const out = personaliseCandidates(FIXTURES, { settings, consent, affinity: STRONG, hides });
    const ids = out.candidates.map((c) => c.id);
    expect(ids).not.toContain("test-e2");
    expect(ids).not.toContain("test-grill");
    expect(ids).toHaveLength(FIXTURES.length - 2);
    for (const request of everyWindow) {
      expect(order(out.candidates, request, NOW)).not.toContain("test-e2");
    }
  });

  it("a hide takes out only its own kind", () => {
    const out = personaliseCandidates(FIXTURES, { settings: ON, consent: false, affinity: [], hides: [{ kind: "event", id: "test-hall" }] });
    expect(out.candidates.map((c) => c.id)).toContain("test-hall");
  });
});

describe("the learner", () => {
  const facts = { categories: ["nightlife"], tags: ["live-music"], placeId: "TEST-HALL", organiser: "Test Stage Co.", areaId: "area-a" };

  it.each(AFFINITY_SIGNALS)("learns every target from a %s", (signal) => {
    const out = learnAffinity([{ signal, at: daysAgo(0), ...facts }], NOW);
    expect(out.map((s) => `${s.kind}:${s.key}`)).toEqual([
      "area:area-a", "category:nightlife", "organiser:test stage co", "place:test-hall", "tag:live music",
    ]);
    const sign = Math.sign(AFFINITY_DEFAULTS.weights[signal]);
    expect(sign).toBe(signal === "hide" || signal === "take_bad" ? -1 : 1);
    for (const s of out) expect(Math.sign(s.score)).toBe(sign);
  });

  it("counts an old signal for less, half as much after one half-life", () => {
    const score = (days: number) => learnAffinity([{ signal: "save", at: daysAgo(days), tags: ["jazz"] }], NOW)[0]!.score;
    expect(score(90)).toBeCloseTo(score(0) / 2, 3);
    expect(score(365)).toBeLessThan(score(90));
  });

  it("holds a score between -1 and 1 and drops what has faded to nothing", () => {
    const many = Array.from({ length: 50 }, () => ({ signal: "save" as const, at: NOW, tags: ["jazz"] }));
    expect(learnAffinity(many, NOW)).toEqual([{ kind: "tag", key: "jazz", score: 1 }]);
    expect(learnAffinity([{ signal: "save", at: daysAgo(5000), tags: ["jazz"] }], NOW)).toEqual([]);
  });

  it("gives the same list for the same signals in any order, and counts a repeated tag once", () => {
    const signals: AffinitySignal[] = [
      ...savedLiveMusic(2),
      { signal: "hide", at: daysAgo(4), tags: ["karaoke", "Karaoke"], categories: ["nightlife"] },
      { signal: "ask", at: daysAgo(200), categories: ["food"] },
    ];
    expect(learnAffinity([...signals].reverse(), NOW)).toEqual(learnAffinity(signals, NOW));
    expect(learnAffinity([{ signal: "save", at: NOW, tags: ["a b", "A-B"] }], NOW)).toHaveLength(1);
  });

  it("writes words as the search documents do", () => {
    expect(affinityWord("Live-Music")).toBe("live music");
    expect(affinityWord("Café_Bar!")).toBe("cafe bar");
    expect(affinityWord(null)).toBe("");
  });

  it("a hidden kind of night scores lower than before", () => {
    const rows = [liveMusic("test-jazz", 0.6, "2026-12-04T20:00"), event("test-gallery", 0.55, "2026-12-04T20:00")];
    const against = learnAffinity([{ signal: "hide", at: NOW, categories: ["nightlife"], tags: ["live music"] }], NOW);
    const mine = personaliseCandidates(rows, { settings: ON, consent: true, affinity: against });
    expect(order(mine.candidates, { window: "tonight" }, NOW)).toEqual(["test-gallery", "test-jazz"]);
  });
});

describe("the guards", () => {
  it("the learner's code never names the table of typed words", () => {
    const source = readFileSync(new URL("../src/affinity.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/ask_texts/i);
    const sql = readFileSync(new URL("../../../supabase/migrations/20261207121000_pex_05_affinity.sql", import.meta.url), "utf8");
    // Only the data export, copied whole from the earlier definition, reads it.
    const beforeExport = sql.slice(0, sql.indexOf("-- Data export"));
    expect(beforeExport).not.toMatch(/ask_texts/i);
  });

  it("these fixtures hold no real people: no email, phone number or coordinate", () => {
    const text = JSON.stringify([FIXTURES, STRONG, savedLiveMusic(3)]);
    expect(text).not.toMatch(/@/);
    expect(text).not.toMatch(/\+\d{7,}|\b0[17]\d{8}\b/);
    expect(text).not.toMatch(/"(lat|lng|phone|email|name)"/);
    for (const c of FIXTURES) {
      expect(c.id).toMatch(/^test-/);
      if (c.organiser) expect(c.organiser).toMatch(/^Test /);
    }
  });

  it("is exported from the package", () => {
    expect(ranking.personaliseCandidates).toBe(personaliseCandidates);
    expect(ranking.learnAffinity).toBe(learnAffinity);
    expect(typeof ranking.relearnAffinity).toBe("function");
  });
});
