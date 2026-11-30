import { mentionsIncentive, nearDuplicate } from "./text";

/**
 * Fake-review patterns v0 (docs/product/06, Fake review defence, "Patterns"). Each check looks at a
 * new or edited Take beside recent Takes and returns flags. A flag sends the Take to the moderation
 * queue for a person; it never hides or deletes on its own.
 *
 * Not checked in v0: "reviews from people with no location history near the venue". We do not
 * keep location history (only the pass or fail of a location check), so this waits for a design
 * that needs no history.
 */
export type PatternCode = "burst" | "shared_device" | "shared_network" | "duplicate_text" | "incentive_mentioned";

export interface PatternFlag {
  code: PatternCode;
  detail: string;
}

/** A recent Take on the same target, by anyone. */
export interface NearbyTake {
  takeId: string;
  authorId: string | null;
  createdAt: Date;
  authorAgeDays: number;
  deviceHash: string | null;
  networkHash: string | null;
}

/** Text of another recent Take, for copy checks. */
export interface OtherText {
  takeId: string;
  authorId: string | null;
  targetId: string;
  text: string;
}

export interface PatternInput {
  takeId: string;
  authorId: string;
  targetId: string;
  text: string | null;
  createdAt: Date;
  authorAgeDays: number;
  deviceHash: string | null;
  networkHash: string | null;
  /** Takes on the same target in the last 30 days, this one left out. */
  sameTarget: NearbyTake[];
  /** Recent Takes with text: other people's anywhere, and the author's own on other targets. */
  otherTexts: OtherText[];
}

export const PATTERN_RULES = {
  burstHours: 24,
  burstTakes: 5,
  burstNewAccounts: 3,
  newAccountDays: 30,
  sharedDeviceDays: 30,
  sharedNetworkDays: 7,
  sharedNetworkAuthors: 3,
} as const;

const hoursBetween = (a: Date, b: Date) => Math.abs(a.getTime() - b.getTime()) / 3_600_000;

export function checkPatterns(t: PatternInput): PatternFlag[] {
  const R = PATTERN_RULES;
  const flags: PatternFlag[] = [];
  const others = t.sameTarget.filter((o) => o.takeId !== t.takeId);

  // A burst: many Takes on one place in a day, mostly from new accounts.
  const inBurst = others.filter((o) => hoursBetween(o.createdAt, t.createdAt) <= R.burstHours);
  const newOnes = [...inBurst, t].filter((o) => o.authorAgeDays < R.newAccountDays).length;
  if (inBurst.length + 1 >= R.burstTakes && newOnes >= R.burstNewAccounts) {
    flags.push({ code: "burst", detail: `${inBurst.length + 1} Takes in ${R.burstHours} h, ${newOnes} from new accounts` });
  }

  // Several people on one device.
  if (t.deviceHash) {
    const same = others.filter(
      (o) => o.deviceHash === t.deviceHash && o.authorId !== t.authorId && hoursBetween(o.createdAt, t.createdAt) <= R.sharedDeviceDays * 24,
    );
    if (same.length) flags.push({ code: "shared_device", detail: `${same.length + 1} accounts on one device` });
  }

  // A small cluster on one network.
  if (t.networkHash) {
    const authors = new Set(
      others
        .filter((o) => o.networkHash === t.networkHash && hoursBetween(o.createdAt, t.createdAt) <= R.sharedNetworkDays * 24)
        .map((o) => o.authorId ?? o.takeId),
    );
    authors.add(t.authorId);
    if (authors.size >= R.sharedNetworkAuthors) {
      flags.push({ code: "shared_network", detail: `${authors.size} accounts on one network in ${R.sharedNetworkDays} days` });
    }
  }

  if (t.text) {
    // Copied text: someone else's words, or the author's own Take pasted onto another place.
    const copy = t.otherTexts.find(
      (o) => o.takeId !== t.takeId && (o.authorId !== t.authorId || o.targetId !== t.targetId) && nearDuplicate(t.text!, o.text),
    );
    if (copy) flags.push({ code: "duplicate_text", detail: copy.authorId === t.authorId ? "same text on another place" : "near copy of another Take" });
    if (mentionsIncentive(t.text)) flags.push({ code: "incentive_mentioned", detail: "mentions a reward for reviewing" });
  }
  return flags;
}
