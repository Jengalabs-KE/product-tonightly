import { webLink } from "@tonightly/contracts";
import { getDomain } from "tldts";
import type { Deps } from "../../deps";

/**
 * "via NAME": the one source an event is credited to, and the link to the event there.
 *
 * Who can be credited: only a source whose credit is stored. For a partner's own feed that is the partner's
 * name on the source; for any other source it is the `credit` the reader kept with the sighting. A source with
 * no stored credit is never named.
 *
 * Never credited: a source that is paused or opted out, one whose pages or link are on an opt-out list, and a
 * name that is on one.
 *
 * Several sources, one rule, in this order: a partner before the others; then one with a link we can give; then
 * the more reliable one; then the one that had the event first; then the source's key, so the answer never
 * changes from one read to the next.
 *
 * The link: https only. A partner's sighting holds the address of the feed, which is never shown. Its link is the
 * event link the partner sent, which is the event's own ticket link: a partner's value wins there, unless another
 * partner or the venue sent one too. Then nobody can say whose it is, and the name stands without a link.
 *
 * A listing keeps the ticket link it already had when a partner joins it, and staff may have set it. So a partner's
 * link is given only when the partner is the event's only source, or when the link is on the same site as the
 * partner's feed.
 */
export interface Sighting {
  eventId: string;
  key: string;
  type: string;
  /** The stored credit: a partner's name, or the words kept with the sighting. */
  credit: string | null;
  url: string;
  ticketUrl: string | null;
  /** This sighting is where a ticket link was read. */
  gaveTicket: boolean;
  /** Paused, opted out, or on an opt-out list. */
  off: boolean;
  reliability: number;
  firstSeen: Date;
}
export interface EventSource {
  name: string;
  url: string | null;
}

/** A file for machines, not a page for people. */
const FEED_FILE = /\.(ics|ical|ifb|rss|atom|xml|json|csv)$/i;

const page = (u: URL) => `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}`.toLowerCase();

/** The whole domain a web address belongs to (shared hosting counts each name on it as its own), or null. */
const site = (raw: string) => getDomain(raw, { allowPrivateDomains: true });

function sameSite(a: string, b: string): boolean {
  const domain = site(a);
  return domain !== null && domain === site(b);
}

function openLink(raw: string | null, feeds: ReadonlySet<string>): string | null {
  const link = webLink(raw);
  if (!link) return null;
  const u = new URL(link);
  return u.protocol !== "https:" || FEED_FILE.test(u.pathname) || feeds.has(page(u)) ? null : link;
}

/** A partner's name stands as it is ("Via Something" may be a real name); other stored credits may begin with "via". */
function creditName(s: Pick<Sighting, "type" | "credit">): string | null {
  const words = (s.credit ?? "").replace(/\s+/g, " ").trim();
  const name = s.type === "partner" ? words : words.replace(/^via( |$)/i, "");
  return name.length >= 2 && name.length <= 80 && !name.includes("@") ? name : null;
}

/** The rule above, for the sightings of one event. */
export function pickSource(sightings: readonly Sighting[]): EventSource | null {
  const feeds = new Set<string>();
  for (const s of sightings) if (s.type === "partner" && URL.canParse(s.url)) feeds.add(page(new URL(s.url)));
  const best = sightings
    .flatMap((s) => {
      const name = s.off ? null : creditName(s);
      if (!name) return [];
      const partner = s.type === "partner";
      const theirs = s.gaveTicket && !sightings.some((o) => o.key !== s.key && o.gaveTicket && (o.type === "partner" || o.type === "venue"));
      // Every source counts here, one that is switched off too: the link may be its.
      const alone = sightings.every((o) => o.key === s.key);
      const sent = theirs && s.ticketUrl && (alone || sameSite(s.ticketUrl, s.url)) ? s.ticketUrl : null;
      return [{ s, name, partner, url: openLink(partner ? sent : s.url, feeds) }];
    })
    .sort((a, b) =>
      Number(b.partner) - Number(a.partner) || Number(!!b.url) - Number(!!a.url) || b.s.reliability - a.s.reliability
      || a.s.firstSeen.getTime() - b.s.firstSeen.getTime() || (a.s.key < b.s.key ? -1 : a.s.key > b.s.key ? 1 : 0))[0];
  return best ? { name: best.name, url: best.url } : null;
}

const nameKey = (s: string) => s.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** The source to credit for each of these events; an event with none is not in the map. Sightings are service-only. */
export async function eventSources(deps: Deps, eventIds: readonly string[]): Promise<Map<string, EventSource>> {
  const out = new Map<string, EventSource>();
  if (!eventIds.length) return out;
  const { rows, names } = await deps.db.service(null, async (tx) => {
    // Evidence from the staff queue holds the fields' own evidence under `where`, for all its sources together: its
    // credit counts only when there was one source.
    const rows = await tx<Sighting[]>`
      with seen as (
        select es.event_id, s.key, s.type, es.url, e.ticket_url, s.reliability, es.first_seen, s.paused or s.opted_out as stopped,
               case when s.type = 'partner' then case when s.key not in ('partner', 'google') and s.name not like 'Discovery: %' then s.name end
                    -- Only text is a credit: a list or an object is not.
                    else coalesce(case when jsonb_typeof(es.evidence -> 'credit') = 'string' then es.evidence ->> 'credit' end,
                                  case when jsonb_typeof(es.evidence -> 'sources') = 'array' and jsonb_array_length(es.evidence -> 'sources') = 1
                                            and jsonb_typeof(es.evidence -> 'where' -> 'credit') = 'string'
                                       then es.evidence -> 'where' ->> 'credit' end) end as credit,
               coalesce(es.evidence ? 'ticket_url' or es.evidence -> 'where' ? 'ticket_url', false) as gave_ticket
          from public.event_sources es
          join public.sources s on s.id = es.source_id
          join public.events e on e.id = es.event_id
         where es.event_id = any(${[...eventIds]}::uuid[])),
      -- Each opt-out and each link is worked out once, into the spelling they are compared in.
      stops as materialized (
        select x.scope, private.optout_url_key(x.pattern) as k
          from (select o.scope, o.pattern from public.source_optouts o where o.scope in ('domain', 'url')
                union
                select case d.kind when 'domains' then 'domain' else 'url' end, d.value from public.discovery_optouts d where d.kind in ('domains', 'urls')) x),
      links as materialized (
        select l.link, private.optout_url_key(l.link) as held
          from (select url as link from seen
                union
                select ticket_url from seen where type = 'partner' and gave_ticket and ticket_url is not null) l),
      stopped_links as materialized (
        select links.link from links
         where exists (select 1 from stops o
                        where case o.scope when 'domain' then private.optout_key_in_domain(o.k, links.held)
                                           else private.optout_key_covers(o.k, links.held) end))
      select seen.event_id, seen.key, seen.type, seen.credit, seen.url, seen.ticket_url, seen.gave_ticket, seen.reliability, seen.first_seen,
             seen.stopped or (seen.credit is not null and exists (
               select 1 from stopped_links x
                where x.link = seen.url or (seen.type = 'partner' and seen.gave_ticket and x.link = seen.ticket_url))) as off
        from seen`;
    const names = rows.some((r) => r.credit && !r.off)
      ? await tx<{ name: string }[]>`
          select o.pattern as name from public.source_optouts o where o.scope = 'venue'
          union
          select d.value from public.discovery_optouts d where d.kind = 'venues'`
      : [];
    return { rows, names };
  });
  const removed = new Set(names.map((n) => nameKey(n.name)).filter(Boolean));
  const byEvent = new Map<string, Sighting[]>();
  for (const r of rows) {
    const name = creditName(r);
    const s = name && removed.has(nameKey(name)) ? { ...r, off: true } : r;
    byEvent.set(r.eventId, [...(byEvent.get(r.eventId) ?? []), s]);
  }
  for (const [id, list] of byEvent) {
    const source = pickSource(list);
    if (source) out.set(id, source);
  }
  return out;
}
