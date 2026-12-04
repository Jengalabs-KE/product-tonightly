import type { BuzzField, BuzzResponse, BuzzSheet } from "@tonightly/contracts";
// B46's package, read from source (as places/trending.ts does): no package dependency.
import { buzzAllowedWith, buzzText, type BuzzLabel, type BuzzSource } from "../../../../../packages/ranking/src/buzz";
import { buzzSheet } from "../../../../../packages/ranking/src/buzzSheet";

/**
 * Words and rules for buzz on a place or event reply (pui41). No database in this file: the label and
 * the sources are read elsewhere and passed in, so the rules can be tested alone. Every word comes from
 * `packages/ranking`; this only decides whether to show it and maps it to the contract.
 */

/** How long a ticket signal keeps "Selling fast" alive. The same 48 hours as `ranking.buzz` (selling_fast_hours). */
export const SELLING_FAST_HOURS = 48;
/** The longest a card pill may be (docs/product/19). */
export const PILL_MAX = 32;

const HOUR_MS = 3_600_000;

/** An ISO time the contract accepts, or null when the value is not a time. */
function isoOrNull(value: string | Date | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const t = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/** What an event's own state says about its card. The same rules as `ranking.event_flags` (48 hours, 3 days). */
export function eventFlags(
  e: { status: string; startsAt: Date | string; lastChecked: Date | string | null },
  now: Date,
  opts: { staleHours?: number; startWithinDays?: number } = {},
): string[] {
  const staleMs = (opts.staleHours ?? 48) * HOUR_MS;
  const withinMs = (opts.startWithinDays ?? 3) * 24 * HOUR_MS;
  const flags: string[] = [];
  if (e.status === "sold_out") flags.push("sold_out");
  if (e.status === "cancelled") flags.push("cancelled");
  const starts = e.startsAt instanceof Date ? e.startsAt.getTime() : Date.parse(e.startsAt);
  const checked = e.lastChecked === null ? null : e.lastChecked instanceof Date ? e.lastChecked.getTime() : Date.parse(e.lastChecked);
  if (Number.isFinite(starts) && starts < now.getTime() + withinMs && (checked === null || !Number.isFinite(checked) || checked < now.getTime() - staleMs)) {
    flags.push("not_rechecked");
  }
  return flags;
}

/**
 * The label to show, or null. Null when there is none, when the card has a warning (Sold out, Cancelled,
 * Not re-checked yet: warnings win), when a Selling fast label has no ticket signal newer than 48 hours
 * (the label is only worked out hourly, so it can outlive its signal), or when the words do not fit.
 */
export function usableLabel(label: BuzzLabel | null | undefined, flags: readonly string[], now: Date): BuzzLabel | null {
  if (!label) return null;
  if (!buzzAllowedWith(flags)) return null;
  if (label.label === "selling_fast") {
    const seen = label.ticket ? Date.parse(label.ticket.seenAt) : NaN;
    if (!Number.isFinite(seen) || seen < now.getTime() - SELLING_FAST_HOURS * HOUR_MS) return null;
  }
  const text = buzzText(label);
  if (!text || text.pill.length === 0 || text.pill.length > PILL_MAX || /(^|\D)0\+/.test(text.pill)) return null;
  if (isoOrNull(label.asOf) === null) return null;
  return label;
}

/** The `buzz` field for a usable label (see `usableLabel`), or null. */
export function buzzField(label: BuzzLabel | null | undefined, flags: readonly string[], now: Date): BuzzField | null {
  const l = usableLabel(label, flags, now);
  const text = l && buzzText(l);
  if (!l || !text) return null;
  const seenAt = l.ticket ? isoOrNull(l.ticket.seenAt) : null;
  return {
    label: l.label,
    pill: text.pill,
    line: text.line,
    spoken: text.spoken,
    mentions: l.mentions,
    families: l.families,
    asOf: isoOrNull(l.asOf)!,
    ticket: l.ticket && seenAt ? { signal: l.ticket.signal, source: l.ticket.source, seenAt } : null,
  };
}

/** The sheet for a usable label, or null. Links keep only http and https, newest first (from `buzzSheet`). */
export function sheetField(label: BuzzLabel | null | undefined, sources: readonly BuzzSource[], flags: readonly string[], now: Date): BuzzSheet | null {
  const l = usableLabel(label, flags, now);
  const sheet = l && buzzSheet(l, sources, now);
  if (!sheet) return null;
  return { title: sheet.title, ticketLine: sheet.ticketLine, families: sheet.families, links: sheet.links, footer: sheet.footer };
}

/** The `{ buzz, sheet }` reply of the two buzz routes: both or neither. */
export function buzzReply(label: BuzzLabel | null | undefined, sources: readonly BuzzSource[], flags: readonly string[], now: Date): BuzzResponse {
  const buzz = buzzField(label, flags, now);
  const sheet = buzz ? sheetField(label, sources, flags, now) : null;
  return buzz && sheet ? { buzz, sheet } : { buzz: null, sheet: null };
}
