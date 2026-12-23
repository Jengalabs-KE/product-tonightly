/**
 * The age limit of a place, event or thing to do, in the same words on every screen. It is information: nobody
 * is asked their age, and the venue checks at the door. Null when there is no limit.
 */
export function ageLabel(ageLimit: number | null | undefined): string | null {
  if (!ageLimit || ageLimit <= 0) return null;
  return ageLimit >= 18 ? `${ageLimit}+, bring ID` : `${ageLimit}+`;
}
