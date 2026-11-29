import { isIn } from "./plan.js";
import type { HuddleWord, MemberId, PlaceId, Plan, Swipe, SwipeDirection, Vote, VoteValue } from "./types.js";

const FROM_WORD: Record<HuddleWord, VoteValue> = { love: "love", in: "yes", maybe: "fine", pass: "no" };
const TO_WORD: Record<VoteValue, HuddleWord> = { love: "love", yes: "in", fine: "maybe", no: "pass" };
const VALUES = new Set<string>(["love", "yes", "fine", "no"]);
const FROM_SWIPE: Record<SwipeDirection, VoteValue> = { right: "yes", left: "no", up: "love", tap: "fine" };

/** Brand words (In, Maybe, Pass, Love) to the spec's vote scale. */
export function fromHuddleWord(word: HuddleWord): VoteValue {
  return FROM_WORD[word];
}

export function toHuddleWord(value: VoteValue): HuddleWord {
  return TO_WORD[value];
}

/** Swipe mode: right Yes, left No, up Love, tap Fine. */
export function swipeToVote(s: Swipe): Vote {
  return { memberId: s.memberId, placeId: s.placeId, value: FROM_SWIPE[s.direction], at: s.at };
}

/**
 * The votes that count, keyed by member then place.
 * - Only members who are in. The concierge never votes.
 * - Only places in the pool.
 * - Values other than love, yes, fine or no are ignored.
 * - A member's latest vote on a place wins.
 * - One Love per member per plan: a newer Love turns their older Love into a Yes.
 */
export function countedVotes(
  votes: Vote[],
  plan: Plan,
  placeIds: Iterable<PlaceId>,
): Map<MemberId, Map<PlaceId, VoteValue>> {
  const places = new Set(placeIds);
  const ordered = votes
    .map((v, i) => ({ v, i }))
    .sort((a, b) => a.v.at - b.v.at || a.i - b.i)
    .map((x) => x.v);
  const out = new Map<MemberId, Map<PlaceId, VoteValue>>();
  for (const v of ordered) {
    if (!places.has(v.placeId) || !isIn(plan, v.memberId) || !VALUES.has(v.value)) continue;
    let mine = out.get(v.memberId);
    if (!mine) {
      mine = new Map();
      out.set(v.memberId, mine);
    }
    if (v.value === "love") {
      for (const [pid, val] of mine) if (val === "love" && pid !== v.placeId) mine.set(pid, "yes");
    }
    mine.set(v.placeId, v.value);
  }
  return out;
}
