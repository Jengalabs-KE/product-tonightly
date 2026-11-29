import type { PlanSummary } from '../clients/huddle.js';
import { formatDay, formatTime } from '../util/clock.js';

export function planWhen(p: Pick<PlanSummary, 'windowStart' | 'windowEnd'>, tz: string): string {
  return `${formatDay(p.windowStart, tz)}, ${formatTime(p.windowStart, tz)}–${formatTime(p.windowEnd, tz)}`;
}

export function planLink(base: string, code: string): string {
  return `${base.replace(/\/$/, '')}/${code}`;
}

export function occasionLabel(occasion: string): string {
  return occasion.charAt(0).toUpperCase() + occasion.slice(1).toLowerCase();
}
