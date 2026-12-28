import type { PlanSummary } from '../clients/huddle.js';
import { formatDay, formatTime } from '../util/clock.js';

/** Day and time window. A plan with no time yet says so: its window is only a stand-in. */
export function planWhen(p: Pick<PlanSummary, 'windowStart' | 'windowEnd' | 'noTime'>, tz: string): string {
  if (p.noTime) return 'no time set yet';
  return `${formatDay(p.windowStart, tz)}, ${formatTime(p.windowStart, tz)}–${formatTime(p.windowEnd, tz)}`;
}

export function planLink(base: string, code: string): string {
  return `${base.replace(/\/$/, '')}/${code}`;
}

export function occasionLabel(occasion: string): string {
  return occasion.charAt(0).toUpperCase() + occasion.slice(1).toLowerCase();
}
