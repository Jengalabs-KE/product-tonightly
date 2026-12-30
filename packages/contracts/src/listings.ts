// pf22: "Report a problem" and "Claim this page" on a place or event page, and the ticket link rule.
// Both web and phone use these, so the words and the limits are the same everywhere.
// A report and a claim request only open a case for a person. Neither changes a listing, and a claim
// request never gives anyone access to a page.
import { z } from "zod";
import { Uuid } from "./common";
import type { RouteDef } from "./routes";

export const ListingKind = z.enum(["place", "event"]);
export type ListingKind = z.infer<typeof ListingKind>;

/** Spec C11: closed, moved, wrong hours, wrong price, safety. "cancelled" is the event's "closed". */
export const ListingReportReason = z.enum(["closed", "moved", "wrong_hours", "wrong_price", "cancelled", "safety", "other"]);
export type ListingReportReason = z.infer<typeof ListingReportReason>;

/** What each page offers, in the order shown. */
export const LISTING_REPORT_REASONS: Record<ListingKind, ReadonlyArray<{ key: ListingReportReason; label: string }>> = {
  place: [
    { key: "closed", label: "It has closed" },
    { key: "moved", label: "It moved or the address is wrong" },
    { key: "wrong_hours", label: "Wrong opening hours" },
    { key: "wrong_price", label: "Wrong price" },
    { key: "safety", label: "Safety concern" },
    { key: "other", label: "Something else" },
  ],
  event: [
    { key: "cancelled", label: "It's cancelled or postponed" },
    { key: "moved", label: "Wrong venue, date or time" },
    { key: "wrong_price", label: "Wrong price" },
    { key: "safety", label: "Safety concern" },
    { key: "other", label: "Something else" },
  ],
};

export const LISTING_NOTE_MAX = 500;
/** New listing reports one account may file in a day. */
export const LISTING_REPORTS_PER_DAY = 10;
/** Claim requests one account may send in a day. */
export const PAGE_CLAIMS_PER_DAY = 3;
/** After we turn a claim down, the same account waits this long before asking for that page again. */
export const PAGE_CLAIM_WAIT_DAYS = 7;

/** Control characters (a zero character breaks the database) and the marks that re-order text on screen. */
// eslint-disable-next-line no-control-regex -- matching them is the point
const UNSAFE_TEXT = /[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

export const ListingReportBody = z
  .strictObject({
    kind: ListingKind,
    id: Uuid,
    reason: ListingReportReason,
    note: z.string().overwrite((s) => s.replace(UNSAFE_TEXT, "")).trim().max(LISTING_NOTE_MAX).optional(),
  })
  .refine((b) => LISTING_REPORT_REASONS[b.kind].some((r) => r.key === b.reason), {
    message: "That reason does not fit this kind of page.",
    path: ["reason"],
  });
export type ListingReportBody = z.infer<typeof ListingReportBody>;

/**
 * `repeat`: we already had this person's report on this page, so no new one was filed. With
 * `checked`, that report has already been decided; without it, it is still waiting for a person.
 */
export const ListingReportResponse = z.object({ received: z.literal(true), repeat: z.boolean(), checked: z.boolean().optional() });

/** The venue terms a claimant accepts (docs/legal/03-venue-terms.md). */
export const VENUE_TERMS_VERSION = "VT-1";

/**
 * The one switch. While the full venue terms have blanks, `final` is false: the terms show as a
 * draft and nobody can accept them, on any screen or on the server. Set it to true once the final
 * text is in, and give the final text a new VENUE_TERMS_VERSION: old records may name the draft's.
 * (An object, so tests of the claim flows can open it.)
 */
export const VENUE_TERMS: { final: boolean } = { final: false };
export const VENUE_TERMS_NOT_FINAL = "Our venue terms are not final yet; we will write to you";

/**
 * A plain web address we are willing to open or show: http or https, a real host name (with a dot,
 * not a bare IP address or localhost) and no user name or password in it. Returns the address, or null.
 */
export function webLink(raw: string | null | undefined): string | null {
  if (!raw || raw.length > 2000) return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password) return null;
  const host = u.hostname.replace(/\.$/, "");
  if (!host.includes(".") || host.startsWith("[") || /^[\d.]+$/.test(host) || /(^|\.)(localhost|local|internal|intranet|private|home|lan|corp|home\.arpa|localdomain)$/.test(host)) return null;
  return u.toString();
}

export const PageClaimRole = z.enum(["owner", "manager"]);
export type PageClaimRole = z.infer<typeof PageClaimRole>;

export const PageClaimBody = z.strictObject({
  role: PageClaimRole,
  /** A page that shows the claimant runs the place: its website or an official social page. */
  link: z.string().trim().max(500)
    .refine((s) => webLink(s) !== null, { message: "Give a full web address, starting with https://" })
    // The database keeps the cleaned address, which is longer when it has accents or spaces.
    .refine((s) => (webLink(s)?.length ?? 0) <= 500, { message: "That web address is too long. Give a shorter one." }),
  termsVersion: z.literal(VENUE_TERMS_VERSION),
});
export type PageClaimBody = z.infer<typeof PageClaimBody>;

/** Always "waiting": a person checks every request. `repeat`: one was already waiting. */
export const PageClaimResponse = z.object({ received: z.literal(true), status: z.literal("waiting"), repeat: z.boolean() });

const r = <const T extends RouteDef>(def: T): T => def;

export const listingRoutes = {
  reportListing: r({ method: "POST", path: "/listing-reports", access: "member", limit: "write", body: ListingReportBody,
    response: ListingReportResponse, status: 201,
    summary: "Report a problem with a live place or event. A person checks it; nothing changes by itself." }),
  requestPageClaim: r({ method: "POST", path: "/places/:placeId/claim-requests", access: "member", limit: "write",
    params: z.strictObject({ placeId: Uuid }), body: PageClaimBody, response: PageClaimResponse, status: 201,
    summary: "Ask to claim a place's page. Files a request for a person to check; it gives no access by itself." }),
} as const;
