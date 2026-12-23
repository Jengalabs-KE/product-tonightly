// The one rule for showing vote totals, used by the app, the web and the guest page (and the API
// behind the guest page). GD-10, accepted in DECISIONS #38: totals only after your own vote. Once
// the plan is decided everyone in it sees them. An organiser who chose to hide votes until the vote
// closes wins over your own vote.

export function voteTotalsVisible({ voted, decided, hidden }: { voted: boolean; decided: boolean; hidden: boolean }): boolean {
  return decided || (voted && !hidden);
}

/** Said next to the vote, on every screen: when totals show, and that a small plan is not anonymous (#4). */
export const VOTE_TOTALS_NOTE =
  "You see the totals once you've voted. In a small plan, the totals can show how each person voted.";
