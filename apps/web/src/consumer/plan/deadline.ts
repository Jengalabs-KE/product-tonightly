import { formatCountdown } from "@tonightly/ui-web";

/** "Closes in 3h", as short as a tag; or null once passed. */
export function shortDeadline(deadline: string, now = Date.now()): string | null {
  const left = Date.parse(deadline) - now;
  return left > 0 ? `Closes in ${formatCountdown(left).split(/(?<=\d[dh]) /)[0]}` : null;
}

/** "Closes in 3h 12m", or null once passed. */
export function formatDeadline(deadline: string, now = Date.now()): string | null {
  const left = Date.parse(deadline) - now;
  return left > 0 ? `Closes in ${formatCountdown(left)}` : null;
}
