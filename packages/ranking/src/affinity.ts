/**
 * Learned affinity for events, places and things to do (docs/product/20, part 6).
 *
 * - `learnAffinity`: pure. Signals and time decay in, one score per target out.
 * - `relearnAffinity`: one person, in the database. The database decides what may be read and
 *   written: nothing with the switch off or consent off, never a sensitive target. A person's
 *   questions are read from the parsed request only, never from the words they typed.
 * - `personaliseCandidates`: pure. Takes out what the person hid, then lifts the scores of Explore
 *   candidates, before `applyExploreRules`. It does not read a window, so every window gets the same.
 *
 * The switch (`app_config` `ranking.affinity`, `enabled`) is off unless it is exactly `true`.
 */
import type { Queryable } from "./db.js";
import type { ExploreCandidate, ExploreKind, ExploreRequest } from "./explore.js";

export const AFFINITY_SIGNALS = [
  "save",
  "take_good",
  "take_ok",
  "take_bad",
  "plan_win",
  "rsvp",
  "visit",
  "follow",
  "hide",
  "ask",
] as const;
export type AffinitySignalName = (typeof AFFINITY_SIGNALS)[number];

export const AFFINITY_TARGETS = ["category", "tag", "place", "organiser", "area"] as const;
export type AffinityTargetKind = (typeof AFFINITY_TARGETS)[number];

/** One thing a person did, with what it points at. */
export interface AffinitySignal {
  signal: AffinitySignalName;
  at: Date | string;
  categories?: readonly string[] | null;
  tags?: readonly string[] | null;
  placeId?: string | null;
  organiser?: string | null;
  areaId?: string | null;
}

/** What was learned about one target: from -1 (not for them) to 1. */
export interface AffinityScore {
  kind: AffinityTargetKind;
  key: string;
  score: number;
}

export interface AffinitySettings {
  /** The personalisation switch. Off unless exactly true. */
  enabled: boolean;
  /** A signal counts half as much after this many days. */
  halfLifeDays: number;
  /** The decayed weight at which a target's score is full. */
  fullAt: number;
  /** The most a candidate's score can move. */
  lift: number;
  weights: Record<AffinitySignalName, number>;
  targetWeights: Record<AffinityTargetKind, number>;
}

export const AFFINITY_DEFAULTS: AffinitySettings = Object.freeze({
  enabled: false,
  halfLifeDays: 90,
  fullAt: 3,
  lift: 0.3,
  weights: Object.freeze({
    save: 1,
    take_good: 1.5,
    take_ok: 0.3,
    take_bad: -1,
    plan_win: 1,
    rsvp: 1,
    visit: 0.8,
    follow: 2,
    hide: -1.5,
    ask: 0.3,
  }),
  targetWeights: Object.freeze({ place: 1, organiser: 1, tag: 1, category: 0.5, area: 0.25 }),
});

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function numberOr(value: unknown, fallback: number, ok: (n: number) => boolean = () => true): number {
  return typeof value === "number" && Number.isFinite(value) && ok(value) ? value : fallback;
}

/** The stored setting as the learner reads it. Anything missing or wrong takes the default. */
export function parseAffinitySettings(value: unknown): AffinitySettings {
  const v = record(value);
  const d = AFFINITY_DEFAULTS;
  const w = record(v.weights);
  const t = record(v.target_weights);
  return {
    enabled: v.enabled === true,
    halfLifeDays: numberOr(v.half_life_days, d.halfLifeDays, (n) => n > 0),
    fullAt: numberOr(v.full_at, d.fullAt, (n) => n > 0),
    lift: numberOr(v.lift, d.lift, (n) => n >= 0),
    weights: Object.fromEntries(AFFINITY_SIGNALS.map((k) => [k, numberOr(w[k], d.weights[k])])) as AffinitySettings["weights"],
    targetWeights: Object.fromEntries(
      AFFINITY_TARGETS.map((k) => [k, numberOr(t[k], d.targetWeights[k], (n) => n >= 0)]),
    ) as AffinitySettings["targetWeights"],
  };
}

/** A word as the database's search documents write it: lower case, no accents, single spaces. */
export function affinityWord(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const DAY_MS = 86_400_000;

function clamp(n: number): number {
  return Math.max(-1, Math.min(1, n));
}

function targetsOf(s: AffinitySignal): [AffinityTargetKind, string][] {
  const out: [AffinityTargetKind, string][] = [];
  // A category is a slug; a tag and an organiser are words.
  for (const c of new Set(s.categories ?? [])) if (c) out.push(["category", c]);
  for (const t of new Set((s.tags ?? []).map(affinityWord))) if (t) out.push(["tag", t]);
  if (s.placeId) out.push(["place", s.placeId.toLowerCase()]);
  const organiser = affinityWord(s.organiser);
  if (organiser) out.push(["organiser", organiser]);
  if (s.areaId) out.push(["area", s.areaId.toLowerCase()]);
  return out;
}

/**
 * Signals in, scores per target out. Each signal adds its weight, halved for every half-life of
 * age, to every target it points at. The score is that sum over `fullAt`, held between -1 and 1.
 * Deterministic: the same signals in any order give the same list.
 */
export function learnAffinity(
  signals: readonly AffinitySignal[],
  now: Date,
  settings: AffinitySettings = AFFINITY_DEFAULTS,
): AffinityScore[] {
  const sums = new Map<string, { kind: AffinityTargetKind; key: string; parts: number[] }>();
  for (const s of signals) {
    const weight = settings.weights[s.signal];
    const at = new Date(s.at).getTime();
    if (!weight || Number.isNaN(at)) continue;
    const age = Math.max(0, now.getTime() - at) / DAY_MS;
    const value = weight * 0.5 ** (age / settings.halfLifeDays);
    for (const [kind, key] of targetsOf(s)) {
      const id = `${kind}:${key}`;
      const sum = sums.get(id);
      if (sum) sum.parts.push(value);
      else sums.set(id, { kind, key, parts: [value] });
    }
  }
  const out: AffinityScore[] = [];
  for (const id of [...sums.keys()].sort()) {
    const { kind, key, parts } = sums.get(id)!;
    // Added smallest first, so the order of the signals cannot change the last decimal.
    const raw = parts.sort((a, b) => a - b).reduce((n, x) => n + x, 0);
    const score = Math.round(clamp(raw / settings.fullAt) * 10_000) / 10_000;
    if (Math.abs(score) >= 0.01) out.push({ kind, key, score });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Ordering Explore candidates
// ---------------------------------------------------------------------------------------------

/** An Explore candidate with the facts affinity is matched on. All are optional. */
export type AffinityCandidate = ExploreCandidate & {
  tags?: readonly string[] | null;
  /** The venue. For a place it is the candidate itself and need not be set. */
  placeId?: string | null;
  organiser?: string | null;
};

export interface HiddenItem {
  kind: ExploreKind;
  id: string;
}

export interface PersonaliseOptions {
  /** The stored setting. With `enabled` false, nothing is lifted. */
  settings: AffinitySettings;
  /** The person's latest personalisation answer is a yes. */
  consent: boolean;
  affinity: readonly AffinityScore[];
  /** What the person hid. Taken out with consent on or off. */
  hides?: readonly HiddenItem[];
  /** Who the request is for. A Plan never gets a personal order. Default `me`. */
  for?: ExploreRequest["for"];
}

export interface Personalised<T> {
  candidates: T[];
  /** True only with the switch on, consent on and the request for the person themselves. */
  personalised: boolean;
}

function affinityOf(c: AffinityCandidate, scores: Map<string, number>, w: AffinitySettings["targetWeights"]): number {
  const get = (kind: AffinityTargetKind, key: string) => (key ? (scores.get(`${kind}:${key}`) ?? 0) : 0);
  // The category's own word also counts as a tag: a candidate filed under "live-music" is live music.
  const tags = [...(c.tags ?? []), c.category ?? ""].map((t) => get("tag", affinityWord(t)));
  const placeId = c.placeId ?? (c.kind === "place" ? c.id : "");
  return clamp(
    w.place * get("place", placeId.toLowerCase())
      + w.organiser * get("organiser", affinityWord(c.organiser))
      // The strongest liked tag and the strongest disliked one, so many tags do not add up.
      + w.tag * (Math.max(0, ...tags) + Math.min(0, ...tags))
      + w.category * get("category", c.category ?? "")
      + w.area * get("area", (c.areaId ?? "").toLowerCase()),
  );
}

/**
 * Prepare scored candidates for `applyExploreRules`. Hidden items go, always. With the switch on,
 * consent on and a request for the person, each score moves by up to `lift` with the affinity;
 * otherwise the candidates are returned unchanged, in the order given.
 */
export function personaliseCandidates<T extends AffinityCandidate>(
  candidates: readonly T[],
  options: PersonaliseOptions,
): Personalised<T> {
  const hidden = new Set((options.hides ?? []).map((h) => `${h.kind}:${h.id.toLowerCase()}`));
  const kept = candidates.filter((c) => !hidden.has(`${c.kind}:${c.id.toLowerCase()}`));
  const forMe = options.for === undefined || options.for === "me";
  if (options.settings.enabled !== true || options.consent !== true || !forMe) {
    return { candidates: kept, personalised: false };
  }
  const scores = new Map(options.affinity.map((a) => [`${a.kind}:${a.key}`, a.score]));
  const lifted = kept.map((c) => {
    const affinity = affinityOf(c, scores, options.settings.targetWeights);
    if (!affinity || !Number.isFinite(c.score)) return c;
    return { ...c, score: c.score + options.settings.lift * affinity, parts: { ...c.parts, affinity } };
  });
  return { candidates: lifted, personalised: true };
}

// ---------------------------------------------------------------------------------------------
// Read and re-learn one person
// ---------------------------------------------------------------------------------------------

/**
 * What `personaliseCandidates` needs for one person, apart from their hides. The database gives no
 * score unless the switch and the person's latest answer are both on.
 */
export async function readAffinity(
  db: Queryable,
  personId: string,
): Promise<Pick<PersonaliseOptions, "settings" | "consent" | "affinity">> {
  const read = await db.query<{ r: { settings: unknown; consent: boolean; affinity: AffinityScore[] } }>(
    "select ranking.affinity_of($1) as r",
    [personId],
  );
  const r = read.rows[0]!.r;
  return { settings: parseAffinitySettings(r.settings), consent: r.consent === true, affinity: r.affinity };
}

export interface RelearnResult {
  /** Rows now stored for the person. 0 when skipped. */
  written: number;
  skipped?: "switch_off" | "consent_off" | "no_person";
}

type Inputs =
  | { state: "ok"; settings: unknown; signals: AffinitySignal[] }
  | { state: "switch_off" | "consent_off" | "no_person" };

/**
 * Work out one person's affinity again from their own records and replace what is stored. Skips
 * (reads and writes nothing) with the switch off, consent off or the account going.
 */
export async function relearnAffinity(db: Queryable, personId: string, now: Date = new Date()): Promise<RelearnResult> {
  const read = await db.query<{ r: Inputs }>("select ranking.affinity_inputs($1, $2) as r", [personId, now.toISOString()]);
  const inputs = read.rows[0]!.r;
  if (inputs.state !== "ok") return { written: 0, skipped: inputs.state };
  const targets = learnAffinity(inputs.signals, now, parseAffinitySettings(inputs.settings));
  const wrote = await db.query<{ n: number | null }>("select ranking.replace_affinity($1, $2::jsonb) as n", [
    personId,
    JSON.stringify(targets),
  ]);
  const n = wrote.rows[0]?.n;
  // Null: the answer changed between the read and the write.
  return n === null || n === undefined ? { written: 0, skipped: "consent_off" } : { written: n };
}
