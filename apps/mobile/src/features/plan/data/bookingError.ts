import { ApiCallError } from "@tonightly/contracts";
import { messageFor } from "@/src/shell/api";

/** What went wrong with a booking step: the port's own plain words, or the app's words for a failed call. */
export function bookingError(e: unknown): string {
  return e instanceof Error && !(e instanceof ApiCallError) ? e.message : messageFor(e);
}
