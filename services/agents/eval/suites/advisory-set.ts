/**
 * The protest-day Ask (plan/17 T30, plan/19 3.10; docs/product/25-area-advisory.md). One Ask that
 * names the CBD on a day staff hid it. Made-up date and message; no real event is named.
 *
 * It is read by rules alone (no model), at the Explore set's clock (Thursday 3 Dec 2026, 14:00 in
 * Nairobi). On the API, Tilly's catalogue (apps/api/src/modules/ask/catalog.ts) answers such an Ask
 * with no cards, a sentence that says why, and the closest things elsewhere, each carrying the
 * reason. Here the fixture tools stand in for that catalogue with the same rule, so the finder's
 * answer can be checked end to end without a database.
 */
import type { ExploreAskCase } from './explore-set.js';

export interface ProtestDayAsk extends ExploreAskCase {
  advisory: {
    /** The area slug the request names. */
    area: string;
    areaName: string;
    level: 'hide';
    /** Nairobi day, YYYY-MM-DD. */
    day: string;
    /** Staff-written, shown as written. */
    message: string;
  };
}

export const PROTEST_DAY_ASKS: ProtestDayAsk[] = [
  {
    id: 'ADV-01',
    lang: 'en',
    text: 'something to do in town on Tuesday evening',
    expect: { window: 'day', date: '2026-12-08', dayParts: ['evening'], kinds: ['place', 'activity'], where: ['cbd'] },
    advisory: {
      area: 'cbd',
      areaName: 'CBD',
      level: 'hide',
      day: '2026-12-08',
      message: 'Made-up protest march: roads in the CBD are closed all day.',
    },
  },
];
