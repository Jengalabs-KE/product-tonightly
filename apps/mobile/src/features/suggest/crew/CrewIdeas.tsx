import { IdeasShelf } from "./IdeasShelf";

/** The title: "Ideas for Friday crew", or "Ideas for this crew" when the name is not known yet. */
export function crewIdeasTitle(crewName: string | null | undefined): string {
  const name = (crewName ?? "").replace(/\s+/g, " ").trim();
  return name ? `Ideas for ${name}` : "Ideas for this crew";
}

/** "Ideas for this crew" on the crew page: 3 cards from a request `for: plan`, shared reasons only. */
export function CrewIdeas({ crewId, crewName, memberNames }: { crewId: string; crewName?: string | null; memberNames: readonly string[] }) {
  return <IdeasShelf testID="crew-ideas" title={crewIdeasTitle(crewName)} target={{ crewId }} memberNames={memberNames} />;
}

/**
 * Tilly's picks for a plan (UI plan P5): the same shelf and the same rule as the crew page. A plan screen mounts this
 * where it shows Tilly's picks; it takes a Plan's id and the first names of the Plan's members.
 */
export function TillyPicksForPlan({ planId, memberNames }: { planId: string; memberNames: readonly string[] }) {
  return <IdeasShelf testID="tilly-picks-plan" title="Tilly's picks" target={{ planId }} memberNames={memberNames} />;
}
