// One card of Tilly's answer, as the Ask page draws it. Pure: the page and the tests both read it.
// Rules: a card with no source is never shown (the answer must say where it found a thing);
// a link from a source or an action is shown only if it is a plain web address; a place or event
// that is not in our records yet (a find from the web) gets no Plan, Save or detail-page link.
// Each fact is said once (F11): name; facts; one reason; when it was checked, and where it is from.
import type { AskOption } from "@/src/consumer/lib/ask";
import { ago, eventHref, joinMeta, money, placeHref, whenLabel } from "@/src/consumer/lib/format";
import { safeHttpUrl } from "@/src/consumer/lib/safe-url";

export type CardView = {
  id: string;
  kind: "place" | "event";
  /** In our records (true) or a find from the web (false). */
  ours: boolean;
  title: string;
  /** "Street food · Westlands · about KSh 300 a head", or "Tonight · 8pm · Test Rooftop · Westlands · Free". */
  meta: string;
  /** Why it fits: what the server says and the line above does not. */
  why: string;
  /** Not sure, and no caution of its own says so. */
  unsure: boolean;
  cautions: string[];
  /** "Checked 10 days ago · their website", or "Found on the ticket page, just now". */
  proof: { text: string; href: string | null };
  /** The part of town, for the heading "A little further away". */
  area: string | null;
  planHref: string | null;
  detailHref: string | null;
  ticketsHref: string | null;
  directionsHref: string | null;
  messageHref: string | null;
  save: { kind: "place"; placeId: string } | { kind: "event"; eventId: string } | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The most cards the page draws. */
export const MAX_CARDS = 8;

export function priceWords(kes: number | undefined, kind: "place" | "event" = "event"): string | null {
  if (kes === undefined || !Number.isFinite(kes) || kes < 0) return null;
  if (kes === 0) return "Free";
  // U46: a place's figure is what people spend a head, not the lowest price. An event's is its lowest.
  const words = money(Math.round(kes) * 100, "KES");
  return kind === "place" ? `about ${words} a head` : `From ${words}`;
}

/** The server writes "KES 300"; people read "KSh 300" everywhere else. */
export const ksh = (s: string) => s.replace(/\bKES (?=\d)/g, "KSh ");

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "street-food", a kind as our records keep it, reads "Street food". */
const kindWords = (s: string) => capital(/^[a-z]+([-_][a-z]+)+$/.test(s) ? s.replace(/[-_]/g, " ") : s);

/** The labels our own records come with (apps/api/src/modules/ask/catalog.ts) that need words of their own. */
const OUR_LABELS = new Map([
  ["Overture Maps", "Overture Maps"],
  ["Partner", "a partner of ours"],
  ["Plansy members", "Plansy members"],
  ["Checked by Plansy", "the Plansy team"],
  ["Data partner", "a data partner"],
  ["Listing", "a listing"],
  ["News", "a news page"],
]);

/** "Their website" reads "their website"; "Venue page" reads "the venue page"; a name keeps its capital. */
function sourceWords(label: string): string {
  const ours = OUR_LABELS.get(label);
  if (ours) return ours;
  if (/^their /i.test(label)) return label.replace(/^T/, "t");
  const name = /^(Plansy|OpenStreetMap|Foursquare|Overture|Wikidata)\b/.exec(label)?.[0];
  return name ? (name === label ? name : `the ${label}`) : `the ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

const PRICE = /^((about |from )?(KES|KSh) ?[\d,]+( a person| a head)?|free( entry)?)$/i;
const START = /^[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}, \d{1,2}:\d\d[ap]m$/;

/** The server's reason, less what the card says already: each fact goes only when its own line is there. */
function reason(o: AskOption, startsOk: boolean): string {
  const kind = o.subtitle ?? o.category;
  // An event's line above does not say its kind.
  const said = [o.area, o.kind === "place" && kind ? kindWords(kind) : null, o.venueName, o.venueName && o.area ? `${o.venueName}, ${o.area}` : null].map((s) => s?.toLowerCase());
  const left = o.why.split(" · ").map((s) => s.trim()).filter((s) => s
    && !said.includes(s.toLowerCase())
    && !(o.priceFromKes !== undefined && PRICE.test(s))
    && !(o.kind === "event" && startsOk && START.test(s))
    && !(o.origin === "live" && /^seen on /i.test(s)));
  return capital(ksh(left.join(" · ")).replace(/(KSh [\d,]+) a person/g, "$1 a head").replace(/\bfits (\d+)(?= ·|$)/g, "fits $1 people"));
}

const readable = (at: string | undefined) => !!at && !Number.isNaN(Date.parse(at));

/** The one line about where it is from. A source with a link and a time of its own comes first, with that time. The server
 * gives the venue's website and the ticket page no time: our check was of the listing, so they never stand beside its date,
 * and the name of the data source stays. A find on the web never says "checked": nobody at Plansy did. */
function proofOf(o: AskOption, now: Date): CardView["proof"] {
  const src = o.sources.find((s) => safeHttpUrl(s.url) && readable(s.seenAt)) ?? o.sources[0]!;
  const from = sourceWords(src.label);
  const at = readable(src.seenAt) ? src.seenAt : o.freshness?.checkedAt;
  const when = readable(at) ? ago(at, now) : null;
  const text = o.freshness?.seenOnly ? `${capital(o.freshness.label)} · ${from}`
    : o.origin === "live" ? `Found on ${from}${when ? `, ${when}` : ""}`
    : `${o.freshness && when ? `Checked ${when}` : "Not checked"} · ${from}`;
  return { text, href: safeHttpUrl(src.url) };
}

/** The card, or null when it has no source to show. */
export function toCard(o: AskOption, now: Date): CardView | null {
  if (!o.sources.length) return null;
  const ours = o.origin === "database" && UUID.test(o.refId);
  const link = (kind: "tickets" | "directions" | "message_venue") => {
    const a = o.actions.find((x) => x.kind === kind);
    return a && "url" in a ? safeHttpUrl(a.url) : null;
  };
  const wantsPlan = o.actions.some((a) => a.kind === "plan_this");
  const wantsSave = o.actions.some((a) => a.kind === "save");
  const startsOk = readable(o.startsAt);
  const kind = o.subtitle ?? o.category;
  const price = priceWords(o.priceFromKes, o.kind);
  return {
    id: o.refId,
    kind: o.kind,
    ours,
    title: o.title,
    meta: joinMeta(o.kind === "event" ? [startsOk && whenLabel(o.startsAt!, now), o.venueName, o.area, price] : [kind && kindWords(kind), o.area, price]),
    why: reason(o, startsOk),
    unsure: o.trust === "unconfirmed" && !o.cautions.some((c) => /^unconfirmed\b/i.test(c)),
    cautions: o.cautions,
    proof: proofOf(o, now),
    area: o.area ?? null,
    planHref: ours && wantsPlan ? `/plans/new?${o.kind === "event" ? "eventId" : "placeId"}=${encodeURIComponent(o.refId)}` : null,
    detailHref: ours ? (o.kind === "event" ? eventHref({ id: o.refId, title: o.title }) : placeHref({ id: o.refId, name: o.title })) : null,
    ticketsHref: link("tickets"),
    // The way there and a message are on our own page, also for an event whose venue is words only. A find from the web has none.
    directionsHref: ours ? null : link("directions"),
    messageHref: ours ? null : link("message_venue"),
    save: ours && wantsSave ? (o.kind === "event" ? { kind: "event", eventId: o.refId } : { kind: "place", placeId: o.refId }) : null,
  };
}

/** The cards in the area that was asked for, and those in another one (as the phone app splits them). `understood`: how the
 * server read the question ("Near Westlands"). With no area asked for, or a card that names none, nothing is further away. */
export function byArea(cards: CardView[], understood: readonly string[], areas: readonly string[]): { here: CardView[]; further: CardView[] } {
  const said = understood.map((u) => u.replace(/^near /i, "").toLowerCase());
  const asked = areas.map((a) => a.toLowerCase()).filter((a) => said.includes(a));
  const far = (c: CardView) => asked.length > 0 && !!c.area && !asked.includes(c.area.toLowerCase());
  return { here: cards.filter((c) => !far(c)), further: cards.filter(far) };
}

/** The cards of a list of options: those with a source, at most MAX_CARDS. */
export function toCards(options: AskOption[], now: Date): CardView[] {
  return options.map((o) => toCard(o, now)).filter((c): c is CardView => c !== null).slice(0, MAX_CARDS);
}
