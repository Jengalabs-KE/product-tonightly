import { ApiCallError } from "@tonightly/contracts";
import { isNetworkError, messageFor } from "@/src/shell/api";

/**
 * A sentence safe to show for a failed call: the shell's `messageFor`, with a guard that turns the
 * old name into Plansy in case a message still carries it.
 */
export function sayError(e: unknown): string {
  return messageFor(e).replace(/Tonightly/g, "Plansy");
}

/**
 * True when our API refused: only that proves that nothing was saved. A lost connection can lose the answer as well as
 * the question, after a server's error or a cut-off answer the save may have been made, and something between the
 * phone and the server can answer too: the client gives its page the code "unavailable", and its empty answer or its own
 * JSON the code "internal" with a note of its own ("HTTP 408") for a message.
 */
export function refused(e: unknown): boolean {
  return e instanceof ApiCallError && !isNetworkError(e) && e.status >= 400 && e.status < 500 && e.code !== "unavailable" && !(e.code === "internal" && /^HTTP \d+$/.test(e.message));
}

/** For a change that was shown before it was saved: say that it wasn't, or that nobody can say, then why. */
export function notSaved(e: unknown): string {
  return `${refused(e) ? "That wasn't saved" : "We couldn't confirm that was saved"}. ${sayError(e)}`;
}
