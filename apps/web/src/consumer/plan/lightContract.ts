// The few helpers the plan page needs, kept here so that neither its first load nor the parts fetched beside the
// plan carry the API's schemas.
// In @tonightly/contracts they live in the files that build the schemas, so taking one of them brings every plan
// schema and the checking library with it: about 40 KB of the first-screen budget (apps/web/scripts). The API
// client brings those later, with the first call (lib/lazy-client.ts). A part loaded later that took them would
// download a second copy of its own.
// These are copies. lightContract.test.ts holds them to the originals, and plan-first-load.test.ts keeps the
// schemas out of the first load. Change the original first.
import type { Plan, PlanComing } from "@tonightly/contracts";
import type { Pitch } from "./usePlan";

export const TABLE_STATUS_TEXT: Record<NonNullable<Pitch["tableStatus"]>, string> = {
  asked_venue: "Asked venue · not confirmed",
  typical_hours: "Typical hours only · table not checked",
  unknown: "Table unknown",
};

export const ALL_GONE_LINE = "These options are no longer listed.";

export function allGoneText(
  plan: { status: string; myState: string; myRole: string; loop?: unknown; pitchAllowance: { limit: number; left: number } },
  pitches: readonly { status: string; mine: boolean; target?: unknown }[],
): string | null {
  if (plan.status !== "gathering" && plan.status !== "voting") return null;
  const on = pitches.filter((p) => p.status === "active");
  if (on.length === 0 || on.some((p) => p.target)) return null;
  if (plan.myState === "out") return ALL_GONE_LINE;
  const host = plan.myRole === "organiser" || plan.myRole === "co_organiser";
  if (plan.loop && !host && plan.pitchAllowance.limit > 0 && on.some((p) => p.mine))
    return `${ALL_GONE_LINE} Take back your own pitch first, then pitch another spot.`;
  return plan.pitchAllowance.left > 0 ? `${ALL_GONE_LINE} Pitch another spot.` : ALL_GONE_LINE;
}

export function comingOf(plan: { coming?: PlanComing | undefined; members: readonly Pick<Plan["members"][number], "firstName" | "state" | "joinApproved">[] }): PlanComing {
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

export const tableSizeOf = (plan: Parameters<typeof comingOf>[0]): number => Math.min(40, Math.max(1, comingOf(plan).count));

export const comingGuests = (c: PlanComing): string[] => c.names.filter((n) => n.guest).map((n) => n.firstName);

export const comingText = (c: Pick<PlanComing, "count" | "maybe">): string => `${c.count} coming${c.maybe ? ` · ${c.maybe} maybe` : ""}`;
