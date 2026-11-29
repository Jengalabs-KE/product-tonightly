import type { Member, MemberId, Place, TasteVector } from "./types.js";
import { clamp } from "./util.js";

/** A place's taste features. Without explicit features, each tag counts as 1. */
export function placeFeatures(place: Place): TasteVector {
  if (place.features && Object.keys(place.features).length > 0) return place.features;
  const v: TasteVector = {};
  for (const t of place.tags) v[t] = 1;
  return v;
}

function norm(v: TasteVector): number {
  let s = 0;
  for (const x of Object.values(v)) if (Number.isFinite(x)) s += x * x;
  return Math.sqrt(s);
}

/**
 * Taste match in [0, 1]: cosine similarity mapped from [-1, 1] to [0, 1].
 * An empty profile or a place with no features gives a neutral 0.5.
 */
export function tasteMatch(taste: TasteVector, features: TasteVector): number {
  const nt = norm(taste);
  const nf = norm(features);
  if (nt === 0 || nf === 0) return 0.5;
  let dot = 0;
  for (const [k, x] of Object.entries(taste)) {
    const y = features[k];
    if (Number.isFinite(x) && y !== undefined && Number.isFinite(y)) dot += x * y;
  }
  return clamp((dot / (nt * nf) + 1) / 2);
}

export interface MergeOptions {
  /** Weight per member, for example 1 + fairness credit. Defaults to 1. */
  weights?: Record<MemberId, number>;
  /**
   * Strong dislikes are kept: if any member's weight for a feature is at or
   * below this value, the merged weight is no higher than that member's.
   * Set to undefined to turn off. Default -0.5.
   */
  dislikeFloor?: number | undefined;
}

/**
 * Merge member taste vectors into one group vector: a weighted average of
 * each feature (members without the feature count as 0), with strong
 * dislikes kept so one person's "never" is not averaged away.
 */
export function mergeTaste(members: Member[], options: MergeOptions = {}): TasteVector {
  const floor = "dislikeFloor" in options ? options.dislikeFloor : -0.5;
  const weightOf = (id: MemberId) => Math.max(0, options.weights?.[id] ?? 1);
  const total = members.reduce((s, m) => s + weightOf(m.id), 0);
  if (members.length === 0 || total === 0) return {};
  const keys = new Set<string>();
  for (const m of members) for (const k of Object.keys(m.taste)) keys.add(k);
  const out: TasteVector = {};
  for (const k of [...keys].sort()) {
    let sum = 0;
    let lowest = Infinity;
    for (const m of members) {
      const x = clamp(m.taste[k] ?? 0, -1, 1);
      sum += weightOf(m.id) * x;
      if (m.taste[k] !== undefined) lowest = Math.min(lowest, x);
    }
    let v = sum / total;
    if (floor !== undefined && lowest <= floor) v = Math.min(v, lowest);
    if (v !== 0) out[k] = v;
  }
  return out;
}
