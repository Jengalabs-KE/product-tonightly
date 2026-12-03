import { FAMILY_NAMES, buzzText, type BuzzFamily, type BuzzLabel, type BuzzSource, type BuzzText } from "./buzz.js";

/**
 * The words of the "Where this buzz comes from" sheet (docs/product/19, card spec, detail page). The
 * UI kits draw it; this decides what it says, so web and phone say the same thing.
 */

export interface BuzzSheetFamilyLine {
  family: BuzzFamily;
  text: string;
}

export interface BuzzSheetLink {
  family: BuzzFamily;
  source: string;
  url: string;
  /** "2 hours ago" */
  when: string;
}

export interface BuzzSheet {
  title: string;
  /** The label's own words (ranking.buzzText). */
  text: BuzzText;
  /** For Selling fast: "Mookh shows few tickets left · checked 40 minutes ago". */
  ticketLine: string | null;
  /**
   * One line per family with its count: families with a dated source newest first, then the rest
   * (Plansy, which has no outside link) by count. Ticket sites are in ticketLine instead.
   */
  families: BuzzSheetFamilyLine[];
  /** Credit links to the posts and pages we counted, newest first. */
  links: BuzzSheetLink[];
  footer: string;
}

export const BUZZ_SHEET_TITLE = "Where this buzz comes from";

const TICKET_SHOWS: Record<string, string> = {
  few_left: "shows few tickets left",
  tier_sold_out: "shows a ticket tier sold out",
  extra_date: "added an extra date",
};

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

/** "just now", "5 minutes ago", "1 hour ago", "3 days ago". */
export function agoText(at: string | Date, now: Date): string {
  const t = at instanceof Date ? at.getTime() : Date.parse(at);
  if (!Number.isFinite(t)) return "";
  const mins = Math.floor(Math.max(0, now.getTime() - t) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${plural(mins, "minute", "minutes")} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `${plural(hours, "hour", "hours")} ago`;
  return `${plural(Math.floor(hours / 24), "day", "days")} ago`;
}

/** One family's line: "Instagram: 41 posts by 23 accounts". Null when there is nothing to say. */
export function familyLine(family: BuzzFamily, c: { mentions: number; voices: number }): string | null {
  const m = Math.max(0, Math.floor(c.mentions));
  const v = Math.max(0, Math.floor(c.voices));
  switch (family) {
    case "ticketing":
      return null;
    case "plansy":
      return v > 0 ? `Plansy: ${plural(v, "person", "people")} saved, reviewed or shared it` : null;
    case "whatsapp":
      return v > 0 ? `Posters: forwarded by ${plural(v, "person", "people")}` : null;
    case "press":
      return m > 0 ? `News and guides: ${plural(m, "piece", "pieces")} from ${plural(Math.max(v, 1), "outlet", "outlets")}` : null;
    default:
      return m > 0 ? `${FAMILY_NAMES[family] ?? family}: ${plural(m, "post", "posts")} by ${plural(Math.max(v, 1), "account", "accounts")}` : null;
  }
}

/**
 * The sheet for one item, or null when it has no label (no buzz, held, or too thin to word). Never says
 * anything about buzz for an item without a label.
 */
export function buzzSheet(label: BuzzLabel | null | undefined, sources: readonly BuzzSource[], now: Date): BuzzSheet | null {
  if (!label) return null;
  const text = buzzText(label);
  if (!text) return null;

  const newestBy = new Map<BuzzFamily, number>();
  for (const s of sources) {
    const t = Date.parse(s.observedAt);
    if (Number.isFinite(t) && t > (newestBy.get(s.family) ?? -Infinity)) newestBy.set(s.family, t);
  }

  const families = (Object.entries(label.byFamily) as [BuzzFamily, { mentions: number; voices: number }][])
    .map(([family, c]) => ({ family, text: familyLine(family, c), newest: newestBy.get(family) ?? -Infinity, mentions: c.mentions }))
    .filter((f): f is { family: BuzzFamily; text: string; newest: number; mentions: number } => f.text !== null)
    .sort((a, b) => b.newest - a.newest || b.mentions - a.mentions || a.family.localeCompare(b.family))
    .map(({ family, text: t }) => ({ family, text: t }));

  const links = sources
    .filter((s): s is BuzzSource & { url: string } => typeof s.url === "string" && /^https?:\/\//.test(s.url))
    .slice()
    .sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt))
    .map((s) => ({ family: s.family, source: s.source, url: s.url, when: agoText(s.observedAt, now) }));

  const ticketLine = label.label === "selling_fast" && label.ticket
    ? `${label.ticket.source} ${TICKET_SHOWS[label.ticket.signal] ?? "shows few tickets left"} · checked ${agoText(label.ticket.seenAt, now)}`
    : null;

  const updated = agoText(label.asOf, now);
  return {
    title: BUZZ_SHEET_TITLE,
    text,
    ticketLine,
    families,
    links,
    footer: `Counted from public posts and Plansy activity in the last 7 days.${updated ? ` Updated ${updated}.` : ""} Venues cannot pay for this.`,
  };
}
