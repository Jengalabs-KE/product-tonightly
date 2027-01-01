import type { FlowContext } from '../flows/context.js';
import type { IdempotencyStore } from '../webhook/dedupe.js';
import { DAY, HOUR, localDay, localMonth } from '../util/clock.js';
import type { PhoneHash } from './hash.js';

/**
 * How long this service keeps each kind of data (from docs/product/12, "Data minimisation
 * and retention", plus assumptions marked * that a lawyer should confirm).
 *
 * | Data                                   | Kept for                                           |
 * | -------------------------------------- | -------------------------------------------------- |
 * | Text of inbound messages               | Not stored. Read once to act, then dropped         |
 * | Message ids for de-duplication         | 7 days                                             |
 * | Delivery status rows                   | 30 days                                            |
 * | Per-message cost rows *                | 90 days (daily totals kept)                        |
 * | Booking details shared with a venue    | 90 days after the booking time                     |
 * | Posters waiting for a yes              | 24 hours                                           |
 * | Poster images (copy for the queue) *   | 30 days                                            |
 * | Who is in which plan on WhatsApp       | 90 days after the plan ends (party guest lists)    |
 * | Phone number (encrypted vault)         | 30 days after STOP *; 12 months after last message *|
 * | Consent log                            | While the number is kept, then 24 months *         |
 * | Opt-out list (hash only)               | Kept, so we never message the person by mistake    |
 */
export const RETENTION = {
  idempotencyMs: 7 * DAY,
  statusMs: 30 * DAY,
  costRowsDays: 90,
  bookingAfterSlotMs: 90 * DAY,
  pendingPosterMs: 24 * HOUR,
  posterImageMs: 30 * DAY,
  planThreadAfterEndMs: 90 * DAY,
  contactAfterStopMs: 30 * DAY,
  contactInactiveMs: 365 * DAY,
  consentAfterContactMs: 730 * DAY,
} as const;

export interface RetentionReport {
  idempotency: number;
  statuses: number;
  costRows: number;
  bookings: number;
  pendingPosters: number;
  posterImages: number;
  planThreads: number;
  contacts: number;
  consentRows: number;
}

export async function sweepRetention(ctx: FlowContext, idempotency: IdempotencyStore): Promise<RetentionReport> {
  const now = ctx.clock.now();
  const t = now.getTime();
  const r: RetentionReport = { idempotency: 0, statuses: 0, costRows: 0, bookings: 0, pendingPosters: 0, posterImages: 0, planThreads: 0, contacts: 0, consentRows: 0 };
  r.idempotency = idempotency.sweep(now);
  r.statuses = ctx.statuses.sweep(now, RETENTION.statusMs);
  r.costRows = ctx.meter.sweep(localDay(new Date(t - RETENTION.costRowsDays * DAY), ctx.cfg.timeZone));
  ctx.meter.sweepAlerts(localDay(now, ctx.cfg.timeZone), localMonth(now, ctx.cfg.timeZone));
  for (const b of ctx.bookings.all()) {
    if (t - b.slot.getTime() >= RETENTION.bookingAfterSlotMs) {
      ctx.bookings.delete(b.bookingId);
      r.bookings++;
    }
  }
  r.pendingPosters = ctx.pendingPosters.sweep(new Date(t - RETENTION.pendingPosterMs));
  for (const m of await ctx.media.list()) {
    if (t - m.at.getTime() >= RETENTION.posterImageMs) {
      await ctx.media.delete(m.key);
      r.posterImages++;
    }
  }
  r.planThreads = ctx.threads.sweep(new Date(t - RETENTION.planThreadAfterEndMs));
  ctx.windows.sweep(now);

  const venueHashes = new Set(ctx.bookings.all().map((b) => b.venueHash));
  for (const { hash, lastSeen } of ctx.vault.entries()) {
    const stoppedAt = ctx.optOut.since(hash);
    const isVenue = venueHashes.has(hash) || Boolean(ctx.venues.byPhone(hash)?.optedIn);
    const expired = (stoppedAt && t - stoppedAt.getTime() >= RETENTION.contactAfterStopMs) || (!isVenue && t - lastSeen.getTime() >= RETENTION.contactInactiveMs);
    if (expired) {
      // Silent for long is no answer: the account keeps its link, for the day they write again.
      await forgetContact(ctx, hash, { keepLinks: !stoppedAt });
      r.contacts++;
    }
  }
  // Consent rows outlive the number by 24 months as proof of what was agreed.
  r.consentRows = ctx.consent.purgeGone(now, RETENTION.consentAfterContactMs);
  // Poster counters only matter for today.
  const today = localDay(now, ctx.cfg.timeZone);
  for (const key of ctx.posterCounts.keys()) if (!key.endsWith(`:${today}`)) ctx.posterCounts.delete(key);
  return r;
}

/**
 * Deletes what this service holds about one person: number, plan threads, pending posters,
 * delivery rows, window, contact links, poster counters and the poster images they sent. The opt-out hash stays (so we never message them),
 * and consent rows stay as proof of consent until their own retention ends. `keepNumber`: the number is also a
 * venue's that takes booking requests. Only what is about the person goes. `keepLinks`: an account that stays has
 * this number. `at`: since when it is to be forgotten (default now); what was sent until then is not acted on.
 */
export async function forgetContact(ctx: FlowContext, hash: PhoneHash, opts: { keepNumber?: boolean; keepLinks?: boolean; at?: Date } = {}): Promise<void> {
  const at = opts.at ?? ctx.clock.now();
  if (opts.keepNumber) {
    ctx.consent.markForgotten(hash, at);
    if (!opts.keepLinks) ctx.windows.close(hash, 'people'); // kept for the venue's booking talk only
  } else {
    ctx.vault.delete(hash);
    ctx.consent.markGone(hash, at);
    ctx.statuses.forgetRecipient(hash);
    ctx.windows.forget(hash);
  }
  for (const key of ctx.posterCounts.keys()) if (key.startsWith(`${hash}:`)) ctx.posterCounts.delete(key);
  for (const m of await ctx.media.list()) if (m.owner === hash) await ctx.media.delete(m.key);
  ctx.threads.forget(hash);
  ctx.pendingPosters.take(hash);
  if (!opts.keepLinks) ctx.contacts.forget(hash);
}
