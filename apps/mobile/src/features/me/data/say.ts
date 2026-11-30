import { messageFor } from "@/src/shell/api";

/**
 * A sentence safe to show for a failed call: the shell's `messageFor`, with the app's new name
 * (its offline line still says Tonightly; B12's rename pass changes it at source).
 */
export function sayError(e: unknown): string {
  return messageFor(e).replace(/Tonightly/g, "Plansy");
}
