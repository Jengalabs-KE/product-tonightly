import type { Queryable } from "./db.js";

/**
 * The social buzz label (docs/product/19, B46). The database decides whether an item has a label
 * (ranking.refresh_buzz, every hour); this file reads the labels for a page of cards and words them.
 * Buzz is shown, never ranked: nothing here changes a feed's order.
 */

export type BuzzFamily = "instagram" | "facebook" | "tiktok" | "ticketing" | "press" | "whatsapp" | "plansy";
export type BuzzLabelKind = "selling_fast" | "talked_about" | "saved_on_plansy";
export type TicketSignal = "few_left" | "tier_sold_out" | "extra_date";

export interface BuzzLabel {
  kind: "place" | "event";
  id: string;
  label: BuzzLabelKind;
  /** One per outside account or Plansy person per day, last 7 days; never self, paid or suspect. */
  mentions: number;
  /** Families with enough different voices, loudest first. */
  families: BuzzFamily[];
  rising: boolean;
  plansyPeople: number;
  ticket: { signal: TicketSignal; source: string; seenAt: string } | null;
  byFamily: Partial<Record<BuzzFamily, { mentions: number; voices: number; points: number }>>;
  newestAt: string | null;
  asOf: string;
}

export interface BuzzSource {
  family: BuzzFamily;
  channel: "mention" | "poster" | "ticket_signal";
  source: string;
  url: string | null;
  mentions: number;
  observedAt: string;
}

/** What a card and the detail page show. `pill` fits the card (32 characters at most). */
export interface BuzzText {
  icon: "flame" | "ticket" | "bookmark";
  pill: string;
  line: string;
  spoken: string;
}

export const FAMILY_NAMES: Record<BuzzFamily, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  ticketing: "ticket sites",
  press: "news and guides",
  whatsapp: "forwarded posters",
  plansy: "Plansy",
};

const TICKET_WORDS: Record<TicketSignal, string> = {
  few_left: "few tickets left",
  tier_sold_out: "a ticket tier sold out",
  extra_date: "an extra date added",
};

/**
 * Counts are rounded down so we never overstate: below 100 to the ten (47 → 40), from 100 to two
 * figures (127 → 120, 1,340 → 1,300). Below 10 the number stands.
 */
export function roundDownTwoFigures(n: number): number {
  if (!Number.isFinite(n) || n <= 0) return 0;
  const whole = Math.floor(n);
  if (whole < 10) return whole;
  if (whole < 100) return Math.floor(whole / 10) * 10;
  const step = 10 ** (Math.floor(Math.log10(whole)) - 1);
  return Math.floor(whole / step) * step;
}

/** "120+", "1,300+". */
export function countText(n: number): string {
  return `${roundDownTwoFigures(n).toLocaleString("en-GB")}+`;
}

function joinNames(names: string[], last: string): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} ${last} ${names[names.length - 1]}`;
}

/** The words for a label, or null when there is nothing to show. */
export function buzzText(b: Pick<BuzzLabel, "label" | "mentions" | "families" | "rising" | "plansyPeople" | "ticket">): BuzzText | null {
  switch (b.label) {
    case "selling_fast": {
      if (!b.ticket) return null;
      const what = TICKET_WORDS[b.ticket.signal] ?? "few tickets left";
      return {
        icon: "ticket",
        pill: "Selling fast",
        line: `Selling fast · ${b.ticket.source}`,
        spoken: `Selling fast: ${b.ticket.source} shows ${what}.`,
      };
    }
    case "talked_about": {
      if (b.mentions < 10 || b.families.length === 0) return null;
      const names = b.families.slice(0, 3).map((f) => FAMILY_NAMES[f] ?? f);
      const n = countText(b.mentions);
      const rise = b.rising ? " · up from last week" : "";
      return {
        icon: "flame",
        pill: `${n} this week`,
        line: `${n} mentions this week · ${names.join(", ")}${rise}`,
        spoken: `${n.replace("+", " plus")} mentions this week on ${joinNames(names, "and")}${b.rising ? ", up from last week" : ""}.`,
      };
    }
    case "saved_on_plansy": {
      if (b.plansyPeople < 10) return null;
      const n = countText(b.plansyPeople);
      return {
        icon: "bookmark",
        pill: `Saved by ${n}`,
        line: `Saved by ${n} people on Plansy this week`,
        spoken: `Saved by ${n.replace("+", " plus")} people on Plansy this week.`,
      };
    }
    default:
      return null;
  }
}

/** Card warnings that always win over a buzz label (docs/product/19, card spec). */
const WARNINGS_WIN = new Set(["sold_out", "cancelled", "not_rechecked"]);

/** Whether a card with these flags may show its buzz label. */
export function buzzAllowedWith(flags: readonly string[]): boolean {
  return !flags.some((f) => WARNINGS_WIN.has(f));
}

interface BuzzRow {
  kind: "place" | "event";
  id: string;
  buzz: {
    label: BuzzLabelKind;
    mentions: number;
    families: BuzzFamily[];
    rising: boolean;
    plansy_people: number;
    ticket: { signal: TicketSignal; source: string; seen_at: string } | null;
    by_family: BuzzLabel["byFamily"];
    newest_at: string | null;
    as_of: string;
  };
}

export const buzzKey = (kind: string, id: string) => `${kind}:${id}`;

/** Labels for a page of cards, keyed `kind:id`. Items with no label are simply missing. */
export async function readBuzzLabels(db: Queryable, items: { kind: "place" | "event"; id: string }[]): Promise<Map<string, BuzzLabel>> {
  const out = new Map<string, BuzzLabel>();
  const wanted = items.filter((i) => i.kind === "place" || i.kind === "event");
  if (wanted.length === 0) return out;
  const rows = (await db.query<BuzzRow>("select kind, id, buzz from ranking.buzz_labels($1::jsonb)", [
    JSON.stringify(wanted.slice(0, 200).map((i) => ({ kind: i.kind, id: i.id }))),
  ])).rows;
  for (const r of rows) {
    const b = r.buzz;
    out.set(buzzKey(r.kind, r.id), {
      kind: r.kind,
      id: r.id,
      label: b.label,
      mentions: b.mentions,
      families: b.families ?? [],
      rising: b.rising,
      plansyPeople: b.plansy_people,
      ticket: b.ticket ? { signal: b.ticket.signal, source: b.ticket.source, seenAt: b.ticket.seen_at } : null,
      byFamily: b.by_family ?? {},
      newestAt: b.newest_at,
      asOf: b.as_of,
    });
  }
  return out;
}

/** The buzz sheet: the outside posts and pages counted this week, newest first, with credit links. */
export async function readBuzzSources(db: Queryable, kind: "place" | "event", id: string, max = 30): Promise<BuzzSource[]> {
  const rows = (await db.query<{ family: BuzzFamily; channel: BuzzSource["channel"]; source: string; url: string | null; mentions: number; observed_at?: Date | string; observedAt?: Date | string }>(
    "select family, channel, source, url, mentions, observed_at from ranking.buzz_sources($1, $2, $3)", [kind, id, max])).rows;
  return rows.map((r) => {
    // The API's database client renames columns to camelCase; a plain client leaves them as written.
    const at = r.observed_at ?? r.observedAt;
    return {
      family: r.family,
      channel: r.channel,
      source: r.source,
      url: r.url,
      mentions: r.mentions,
      observedAt: at instanceof Date ? at.toISOString() : String(at),
    };
  });
}
