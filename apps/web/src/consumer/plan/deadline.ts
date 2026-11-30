import { formatCountdown } from "@tonightly/ui-web";

/** "Closes in 3h 12m", or null once passed. */
export function formatDeadline(deadline: string, now = Date.now()): string | null {
  const left = Date.parse(deadline) - now;
  return left > 0 ? `Closes in ${formatCountdown(left)}` : null;
}
