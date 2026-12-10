// The one-tag rule (design fix spec 4 Dec, system rule 6): a card, row or photo shows at most one tag.
// Pure, no React: the same file is in both kits.
import type { TagKind } from "./base";

/** Every fact that may become a tag. Nothing else is a tag. */
export type TagFact =
  | "sold-out" | "cancelled" | "postponed" | "closed-now" | "unconfirmed"
  | "booked" | "youre-in"
  | "new" | "tillys-pick";

export type PickedTag = { fact: TagFact; label: string; kind: TagKind };

/** Winner order: (1) problems, (2) your plans, (3) news. Earlier wins. */
export const TAG_ORDER: readonly PickedTag[] = [
  { fact: "sold-out", label: "Sold out", kind: "neutral" },
  { fact: "cancelled", label: "Cancelled", kind: "neutral" },
  { fact: "postponed", label: "Postponed", kind: "neutral" },
  { fact: "closed-now", label: "Closed now", kind: "neutral" },
  { fact: "unconfirmed", label: "Unconfirmed", kind: "warning" },
  { fact: "booked", label: "Booked", kind: "pri" },
  { fact: "youre-in", label: "You're in", kind: "pri" },
  { fact: "new", label: "New", kind: "new" },
  { fact: "tillys-pick", label: "Tilly's pick", kind: "tilly" },
];

/** Pick the one tag to show from the facts that are true. Unknown facts are ignored; none gives null. */
export function pickTag(facts: Iterable<string | null | undefined | false>): PickedTag | null {
  const have = new Set<string>();
  for (const f of facts) if (typeof f === "string") have.add(f);
  return TAG_ORDER.find((t) => have.has(t.fact)) ?? null;
}

/** For a page header: up to `max` tags (at most three), in winner order. */
export function pickTags(facts: Iterable<string | null | undefined | false>, max = 3): PickedTag[] {
  const have = new Set<string>();
  for (const f of facts) if (typeof f === "string") have.add(f);
  return TAG_ORDER.filter((t) => have.has(t.fact)).slice(0, Math.min(3, Math.max(0, max)));
}
