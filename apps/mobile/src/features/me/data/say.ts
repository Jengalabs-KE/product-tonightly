import { messageFor } from "@/src/shell/api";

/**
 * A sentence safe to show for a failed call: the shell's `messageFor`, with a guard that turns the
 * old name into Plansy in case a message still carries it.
 */
export function sayError(e: unknown): string {
  return messageFor(e).replace(/Tonightly/g, "Plansy");
}

/** For a change that was shown before it was saved: say that it wasn't, then why. */
export function notSaved(e: unknown): string {
  return `That wasn't saved. ${sayError(e)}`;
}
