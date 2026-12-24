// A place's own status, in the words people see once it is the plan's place. In its own module, with no
// schema library, for the same reason as event-status.ts (first-screen budget).

/** "closed for good": a place we know is shut. Null for one that is open, not checked, or not known. */
export function placeShutWord(status: string | null | undefined): string | null {
  switch (status) {
    case "closed_temporarily": return "closed for now";
    case "closed_permanently": return "closed for good";
    case "opening_soon": return "not open yet";
    default: return null;
  }
}

/** The headline that takes the place of "It's on" when the place is shut. */
export function placeShutHeadline(status: string | null | undefined): string | null {
  const word = placeShutWord(status);
  return word ? `This place is ${word}` : null;
}

/** The warning on the plan and the night. `ask` is who a friend checks with; leave it out for the organiser. */
export function placeShutNotice(name: string, status: string | null | undefined, ask?: string): string | null {
  const word = placeShutWord(status);
  if (!word) return null;
  return `We have ${name} as ${word}. ${ask ? `Check with ${ask} before you go.` : "Check with them, then tell your friends."}`;
}
