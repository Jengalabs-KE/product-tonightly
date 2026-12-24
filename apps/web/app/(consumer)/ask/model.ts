// One card of Tilly's answer, as the Ask page draws it. Pure: the page and the tests both read it.
// Rules: a card with no source is never shown (the answer must say where it found a thing);
// a link from a source or an action is shown only if it is a plain web address; a place or event
// that is not in our records yet (a find from the web) gets no Plan, Save or detail-page link.
import type { TrustKind } from "@tonightly/ui-web";
import type { AskOption } from "@/src/consumer/lib/ask";
import { ago, eventHref, joinMeta, money, placeHref, whenLabel } from "@/src/consumer/lib/format";
import { safeHttpUrl } from "@/src/consumer/lib/safe-url";

export type SourceView = { name: string; checked?: string; href?: string };

export type CardView = {
  id: string;
  kind: "place" | "event";
  /** In our records (true) or a find from the web (false). */
  ours: boolean;
  title: string;
  /** "Place · Rooftop bar" or "Event · Comedy". */
  kindLine: string;
  meta: string;
  when: string | null;
  price: string | null;
  trust: TrustKind;
  why: string;
  cautions: string[];
  /** "Checked 2h ago". */
  checked: string | null;
  sources: SourceView[];
  planHref: string | null;
  detailHref: string | null;
  detailLabel: string;
  ticketsHref: string | null;
  directionsHref: string | null;
  messageHref: string | null;
  save: { kind: "place"; placeId: string } | { kind: "event"; eventId: string } | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The most sources one card lists. */
export const MAX_SOURCES = 4;
/** The most cards the page draws. */
export const MAX_CARDS = 8;

export function priceWords(kes: number | undefined, kind: "place" | "event" = "event"): string | null {
  if (kes === undefined || !Number.isFinite(kes) || kes < 0) return null;
  if (kes === 0) return "Free";
  // U46: a place's figure is what people spend a head, not the lowest price. An event's is its lowest.
  const words = money(Math.round(kes) * 100, "KES");
  return kind === "place" ? `about ${words} a head` : `From ${words}`;
}

/** The card, or null when it has no source to show. */
export function toCard(o: AskOption, now: Date): CardView | null {
  const sources: SourceView[] = [];
  for (const s of o.sources) {
    const href = safeHttpUrl(s.url) ?? undefined;
    const checked = !o.freshness?.seenOnly && s.seenAt && !Number.isNaN(Date.parse(s.seenAt)) ? (ago(s.seenAt, now) ?? undefined) : undefined;
    sources.push({ name: s.label, ...(checked ? { checked } : {}), ...(href ? { href } : {}) });
  }
  if (!sources.length) return null;

  const ours = o.origin === "database" && UUID.test(o.refId);
  const link = (kind: "tickets" | "directions" | "message_venue") => {
    const a = o.actions.find((x) => x.kind === kind);
    return a && "url" in a ? safeHttpUrl(a.url) : null;
  };
  const wantsPlan = o.actions.some((a) => a.kind === "plan_this");
  const wantsSave = o.actions.some((a) => a.kind === "save");
  const startsOk = o.startsAt && !Number.isNaN(Date.parse(o.startsAt));
  const checkedAt = o.freshness?.checkedAt;
  return {
    id: o.refId,
    kind: o.kind,
    ours,
    title: o.title,
    kindLine: `${o.kind === "event" ? "Event" : "Place"}${o.subtitle ? ` · ${o.subtitle}` : ""}`,
    meta: joinMeta([o.kind === "event" ? o.venueName : null, o.area]),
    when: o.kind === "event" && startsOk ? whenLabel(o.startsAt!, now) : null,
    price: priceWords(o.priceFromKes, o.kind),
    trust: o.trust,
    why: o.why,
    cautions: o.cautions,
    checked: o.freshness?.seenOnly ? o.freshness.label.charAt(0).toUpperCase() + o.freshness.label.slice(1)
      : checkedAt && !Number.isNaN(Date.parse(checkedAt)) ? `Checked ${ago(checkedAt, now)}` : null,
    sources: sources.slice(0, MAX_SOURCES),
    planHref: ours && wantsPlan ? `/plans/new?${o.kind === "event" ? "eventId" : "placeId"}=${encodeURIComponent(o.refId)}` : null,
    detailHref: ours ? (o.kind === "event" ? eventHref({ id: o.refId, title: o.title }) : placeHref({ id: o.refId, name: o.title })) : null,
    detailLabel: o.kind === "event" ? "Event details" : "How to book",
    ticketsHref: link("tickets"),
    directionsHref: link("directions"),
    messageHref: link("message_venue"),
    save: ours && wantsSave ? (o.kind === "event" ? { kind: "event", eventId: o.refId } : { kind: "place", placeId: o.refId }) : null,
  };
}

/** The cards of a list of options: those with a source, at most MAX_CARDS. */
export function toCards(options: AskOption[], now: Date): CardView[] {
  return options.map((o) => toCard(o, now)).filter((c): c is CardView => c !== null).slice(0, MAX_CARDS);
}
