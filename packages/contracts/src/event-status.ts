// In its own module, with no schema library, so a web page using only this does not download every schema
// (first-screen budget, apps/web/scripts).

/** An event status people must see before they vote, book or set off. Null for a normal one. */
export function eventStatusWord(status: string | null | undefined): string | null {
  switch (status) {
    case "cancelled": return "Cancelled";
    case "postponed": return "Postponed";
    case "sold_out": return "Sold out";
    case "moved": return "Moved to another venue";
    default: return null;
  }
}

/** The headline that takes the place of "It's on" when the winning event will not happen as planned. */
export function eventOffHeadline(status: string | null | undefined): string | null {
  return status === "cancelled" ? "This event was cancelled" : status === "postponed" ? "This event was postponed" : null;
}
