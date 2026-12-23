import { z } from "zod";

/**
 * Who is coming to a Plan: one count, made on the server (apps/api plans/card.ts), used by every
 * screen and by the table size. People who are waiting for approval, invited or out are not in it.
 */
export const PlanComing = z.object({
  /** Account holders, link guests and named plus-ones who are in, or the head count the organiser set by hand. */
  count: z.number().int().min(0),
  /** People who said maybe. Never part of `count`. */
  maybe: z.number().int().min(0),
  setByHand: z.boolean(),
  /**
   * First names of the people who are in, as the caller may see them: empty until the caller is in
   * (or organises). A plus-one nobody has said "they know" is counted and never named, so this list
   * can be shorter than `count`. No id, phone or link of a guest is ever here.
   */
  names: z.array(z.object({ firstName: z.string(), guest: z.boolean() })),
});
export type PlanComing = z.infer<typeof PlanComing>;

interface ComingPlan {
  coming?: PlanComing | undefined;
  members: readonly { firstName: string | null; state: string; joinApproved: boolean }[];
}

/** The plan's count. A plan saved on the phone, or read from an older server, has none: then its members are counted. */
export function comingOf(plan: ComingPlan): PlanComing {
  if (plan.coming) return plan.coming;
  const approved = plan.members.filter((m) => m.joinApproved);
  const going = approved.filter((m) => m.state === "in");
  return {
    count: going.length,
    maybe: approved.filter((m) => m.state === "maybe").length,
    setByHand: false,
    names: going.map((m) => ({ firstName: m.firstName?.trim() || "Friend", guest: false })),
  };
}

/** First names of the guests who are in: people who are not in `plan.members`. */
export const comingGuests = (c: PlanComing): string[] => c.names.filter((n) => n.guest).map((n) => n.firstName);

/** "3 coming · 1 maybe". */
export const comingText = (c: Pick<PlanComing, "count" | "maybe">): string => `${c.count} coming${c.maybe ? ` · ${c.maybe} maybe` : ""}`;

/** The table to ask for: everyone who is coming, within what a booking can take. */
export const tableSizeOf = (plan: ComingPlan): number => Math.min(40, Math.max(1, comingOf(plan).count));
