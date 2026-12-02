import { createHmac } from "node:crypto";
import type { Queryable } from "./db.js";
import type { TicketSignal } from "./buzz.js";

/**
 * The discovery writer for buzz (docs/product/19 and 16, "Popularity signals for the buzz label").
 *
 * Discovery already re-checks ticket pages, reads press feeds and takes forwarded posters. This turns
 * what it saw into rows for `ranking.record_buzz()`, so they land in `ranking.buzz_observations` with
 * their source. It fetches nothing itself.
 *
 * Only three families come through here: ticketing, press and forwarded posters (WhatsApp). There is no
 * way to write Instagram, Facebook or TikTok rows with it, and a credit link on one of those sites is
 * refused (Meta App Review is pending; nothing is fetched from them).
 *
 * Privacy: a press outlet is stored as a keyed fingerprint of its site, never its name. A forwarded
 * poster is a count of different people that day, never a number or a name. Rows are built from known
 * fields only, so anything else a caller passes is dropped.
 */

export type DiscoverySignal = TicketSignalInput | PressSignalInput | PosterSignalInput;

/** A ticket page or partner feed showed few left, a tier sold out or an extra date. Events only. */
export interface TicketSignalInput {
  type: "ticket";
  eventId: string;
  sourceId: string;
  signal: TicketSignal;
  /** The ticket page, for the buzz sheet's credit link. */
  url?: string | null;
  observedAt: string | Date;
}

/** A news piece, blog post or city guide that names the place or event. One per outlet per day. */
export interface PressSignalInput {
  type: "press";
  kind: "place" | "event";
  itemId: string;
  sourceId: string;
  /** The outlet's site, e.g. "nairobiguide.example". Stored only as a keyed fingerprint. */
  outlet: string;
  url?: string | null;
  /** The piece is marked as sponsored or advertorial: it counts at a low weight and never as a mention. */
  isPaid?: boolean;
  observedAt: string | Date;
}

/** Posters for the event forwarded to the Plansy number that day: how many different people sent one. */
export interface PosterSignalInput {
  type: "poster";
  kind: "place" | "event";
  itemId: string;
  sourceId: string;
  /** Different people who forwarded it that day (a count only). */
  people: number;
  observedAt: string | Date;
}

/** One row for ranking.record_buzz (snake_case, as the SQL reads it). */
export interface BuzzObservationRow {
  kind: "place" | "event";
  item_id: string;
  source_id: string;
  family: "ticketing" | "press" | "whatsapp";
  channel: "ticket_signal" | "mention" | "poster";
  voice_key: string;
  voices: number;
  mentions: number;
  ticket_signal: TicketSignal | null;
  is_paid: boolean;
  url: string | null;
  observed_at: string;
}

export interface WriterOptions {
  /** The key for outlet fingerprints (at least 16 characters). Held by the discovery worker, never in git. */
  fingerprintKey: string;
  /** For tests; defaults to the clock. Signals more than 10 minutes in the future are refused. */
  now?: Date;
  /** Rows per call to record_buzz. */
  batchSize?: number;
}

export interface WriteResult {
  written: number;
  /** Rows the database skipped: unknown item, unknown, paused or opted-out source. */
  skipped: number;
  /** Signals refused before the database, with the reason. */
  rejected: { index: number; reason: string }[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TICKET_SIGNALS: readonly TicketSignal[] = ["few_left", "tier_sold_out", "extra_date"];
/** Sites we never take buzz from or link to through discovery (Meta App Review pending; no TikTok). */
const SOCIAL_HOSTS = ["instagram.com", "instagr.am", "facebook.com", "fb.com", "fb.me", "fb.watch", "messenger.com", "threads.net", "tiktok.com"];
const FUTURE_SLACK_MS = 10 * 60 * 1000;

export function isSocialHost(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  return SOCIAL_HOSTS.some((s) => h === s || h.endsWith(`.${s}`));
}

/** The credit link: http(s) only, no query or fragment (they can carry tracking or personal tokens). */
export function creditLink(url: string | null | undefined): string | null {
  if (url == null || url === "") return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new Error("the link is not a valid address");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("the link must be http or https");
  if (isSocialHost(u.hostname)) throw new Error(`links to ${u.hostname} are not taken from discovery`);
  if (u.username || u.password) throw new Error("the link must not carry a login");
  u.search = "";
  u.hash = "";
  return u.toString().slice(0, 500);
}

/** The outlet's site, lower case, without "www." or a path: one voice per outlet. */
export function outletSite(outlet: string): string {
  const raw = outlet.trim().toLowerCase();
  if (!raw) throw new Error("the outlet is empty");
  let host = raw;
  try {
    host = new URL(raw.includes("://") ? raw : `https://${raw}`).hostname;
  } catch {
    throw new Error("the outlet is not a site");
  }
  host = host.replace(/^www\./, "").replace(/\.$/, "");
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) throw new Error("the outlet is not a site");
  if (isSocialHost(host)) throw new Error(`${host} is not a press outlet`);
  return host;
}

/** A keyed fingerprint of the outlet (HMAC-SHA256, 32 hex characters), so no name is stored. */
export function outletFingerprint(outlet: string, key: string): string {
  if (key.length < 16) throw new Error("the fingerprint key must have at least 16 characters");
  return createHmac("sha256", key).update(`press:${outletSite(outlet)}`).digest("hex").slice(0, 32);
}

function when(at: string | Date, now: Date): string {
  const d = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(d.getTime())) throw new Error("observedAt is not a time");
  if (d.getTime() > now.getTime() + FUTURE_SLACK_MS) throw new Error("observedAt is in the future");
  return d.toISOString();
}

function id(v: string, what: string): string {
  if (typeof v !== "string" || !UUID.test(v)) throw new Error(`${what} is not an id`);
  return v.toLowerCase();
}

function kindOf(v: unknown): "place" | "event" {
  if (v !== "place" && v !== "event") throw new Error("kind must be place or event");
  return v;
}

/** One signal as a record_buzz row. Throws with a plain reason when the signal cannot be written. */
export function toObservation(s: DiscoverySignal, opts: Pick<WriterOptions, "fingerprintKey" | "now">): BuzzObservationRow {
  const now = opts.now ?? new Date();
  switch (s?.type) {
    case "ticket": {
      if (!TICKET_SIGNALS.includes(s.signal)) throw new Error("unknown ticket signal");
      return {
        kind: "event",
        item_id: id(s.eventId, "eventId"),
        source_id: id(s.sourceId, "sourceId"),
        family: "ticketing",
        channel: "ticket_signal",
        voice_key: s.signal,
        voices: 1,
        mentions: 0,
        ticket_signal: s.signal,
        is_paid: false,
        url: creditLink(s.url),
        observed_at: when(s.observedAt, now),
      };
    }
    case "press":
      return {
        kind: kindOf(s.kind),
        item_id: id(s.itemId, "itemId"),
        source_id: id(s.sourceId, "sourceId"),
        family: "press",
        channel: "mention",
        voice_key: outletFingerprint(s.outlet, opts.fingerprintKey),
        voices: 1,
        mentions: 1,
        ticket_signal: null,
        is_paid: s.isPaid === true,
        url: creditLink(s.url),
        observed_at: when(s.observedAt, now),
      };
    case "poster": {
      if (!Number.isInteger(s.people) || s.people < 1 || s.people > 100_000) throw new Error("people must be a whole number from 1");
      return {
        kind: kindOf(s.kind),
        item_id: id(s.itemId, "itemId"),
        source_id: id(s.sourceId, "sourceId"),
        family: "whatsapp",
        channel: "poster",
        voice_key: "*",
        voices: s.people,
        mentions: 0,
        ticket_signal: null,
        is_paid: false,
        url: null,
        observed_at: when(s.observedAt, now),
      };
    }
    default:
      throw new Error("discovery writes only ticket, press and poster signals");
  }
}

/**
 * Write a batch of discovery signals into ranking.buzz_observations through ranking.record_buzz (service
 * key). Safe to repeat: the same signal sent twice keeps one row. Bad signals are reported, not thrown,
 * so one bad page never loses the rest of a run.
 */
export async function writeDiscoverySignals(db: Queryable, signals: readonly DiscoverySignal[], opts: WriterOptions): Promise<WriteResult> {
  const rows: BuzzObservationRow[] = [];
  const rejected: WriteResult["rejected"] = [];
  signals.forEach((s, index) => {
    try {
      rows.push(toObservation(s, opts));
    } catch (e) {
      rejected.push({ index, reason: e instanceof Error ? e.message : String(e) });
    }
  });
  const size = Math.max(1, Math.min(opts.batchSize ?? 500, 1000));
  let written = 0;
  let skipped = 0;
  for (let i = 0; i < rows.length; i += size) {
    const chunk = rows.slice(i, i + size);
    const r = (await db.query<{ r: { written: number; skipped: number } }>("select ranking.record_buzz($1::jsonb) as r", [JSON.stringify(chunk)])).rows[0]?.r;
    written += Number(r?.written ?? 0);
    skipped += Number(r?.skipped ?? 0);
  }
  return { written, skipped, rejected };
}
