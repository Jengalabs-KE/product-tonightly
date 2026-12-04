// Whose line is it in the Plan chat? Only a message a person wrote can be "mine". A system line
// (such as "Baraka is home safe.") or a Tilly line can carry a person's id, and is still not theirs.

export interface ChatLine {
  authorId: string | null;
  authorKind: string;
}

/** True when the signed-in person wrote this line themselves. */
export function isMine(line: ChatLine, meId: string): boolean {
  return line.authorKind === "user" && line.authorId !== null && line.authorId === meId;
}

/** The name shown above a line. */
export function authorLabel(line: ChatLine, meId: string, names: ReadonlyMap<string, string>): string {
  if (line.authorKind === "tilly") return "Tilly";
  if (line.authorKind === "system") return "Tonightly";
  if (isMine(line, meId)) return "You";
  return names.get(line.authorId ?? "") ?? "Someone";
}
