import { z } from "zod";
import { IsoTime } from "./common";

/**
 * Social buzz on a place or an event (pui41, docs/product/19). The words come from `packages/ranking`
 * (`buzzText`, `buzzSheet`); the API only maps them. Buzz is shown, never ranked, and a venue cannot
 * pay for it. An item with no label has no buzz and no sheet: both are `null`, never an empty object.
 *
 * `BuzzField` is defined here once: the Explore items (pex35) import it instead of building it again.
 */
export const BuzzLabelKind = z.enum(["selling_fast", "talked_about", "saved_on_plansy"]);
export const BuzzFamily = z.enum(["instagram", "facebook", "tiktok", "ticketing", "press", "whatsapp", "plansy"]);
export const BuzzTicketSignal = z.enum(["few_left", "tier_sold_out", "extra_date"]);

export const BuzzField = z.object({
  label: BuzzLabelKind,
  /** The card pill: counts rounded down, at least one character, at most 32. */
  pill: z.string().min(1).max(32),
  /** The detail-page line, "120+ mentions this week · Instagram, Plansy · up from last week". */
  line: z.string().min(1),
  /** The sentence a screen reader says. */
  spoken: z.string().min(1),
  /** Exact count: one per outside account or Plansy person per day, last 7 days. */
  mentions: z.number().int().nonnegative(),
  /** Source families with enough different voices, loudest first. */
  families: z.array(BuzzFamily),
  /** When the label was last worked out. */
  asOf: IsoTime,
  /** For Selling fast: what the seller shows, and when we last saw it. */
  ticket: z.object({ signal: BuzzTicketSignal, source: z.string(), seenAt: IsoTime }).nullable(),
});
export type BuzzField = z.infer<typeof BuzzField>;

export const BuzzSheet = z.object({
  title: z.string(),
  /** "Mookh shows few tickets left · checked 40 minutes ago", for Selling fast only. */
  ticketLine: z.string().nullable(),
  /** One line per family, with the exact count. */
  families: z.array(z.object({ family: BuzzFamily, text: z.string() })),
  /** Credit links to the posts and pages we counted, newest first. Always http or https. */
  links: z.array(z.object({
    family: BuzzFamily,
    source: z.string(),
    url: z.string().regex(/^https?:\/\//),
    /** "2 hours ago" */
    when: z.string(),
  })),
  footer: z.string(),
});
export type BuzzSheet = z.infer<typeof BuzzSheet>;

/** `GET /places/:placeId/buzz` and `GET /events/:eventId/buzz`. Both `null` when the item has no label. */
export const BuzzResponse = z.object({ buzz: BuzzField.nullable(), sheet: BuzzSheet.nullable() });
export type BuzzResponse = z.infer<typeof BuzzResponse>;
