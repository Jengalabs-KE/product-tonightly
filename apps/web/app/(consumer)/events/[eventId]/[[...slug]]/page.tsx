// Event page (docs/product/11 screen 19): details, source label and checked time, Get tickets, Plan this.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ageLabel, iDecideOn } from "@tonightly/contracts";
import { Badge, Illustration, Notice, Text, TrustLabel } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import { DirectionsLink, ReportProblem, SaveButton, ShareButton, SuggestToPlan } from "@/src/consumer/components/PlaceActions";
import { FreedAlertButton } from "@/src/consumer/components/FreedAlert";
import { isMadeUpVenueName, MADE_UP_VENUE, ticketAlertOffered, webLink } from "@tonightly/contracts";
import { areaNameAt } from "@/src/consumer/lib/areas";
import { siteOrigin } from "@/src/site-origin";
import { artFor, artVariant, calledOffWord, categoryName, clock, dayLabel, eventHref, freshness, joinMeta, money, placeHref, slugify, whenLabel } from "@/src/consumer/lib/format";
import { orNotFound, serverApi } from "@/src/consumer/lib/server-api";
import { eventJsonLd } from "@/src/consumer/lib/structured";

type Params = { eventId: string; slug?: string[] };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function load(eventId: string) {
  if (!UUID.test(eventId)) return null;
  const r = await orNotFound(serverApi(0).call("getEvent", { params: { eventId } }));
  if (!r) return null;
  const venue = r.event.placeId ? (await orNotFound(serverApi(0).call("getPlace", { params: { placeId: r.event.placeId } })).catch(() => null))?.place ?? null : null;
  return { event: r.event, venue };
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { eventId } = await params;
  const d = await load(eventId).catch(() => null);
  if (!d) return { title: "Event not found", robots: { index: false } };
  const { event: e, venue } = d;
  const where = venue?.name ?? e.venueText ?? "Nairobi";
  const when = `${dayLabel(e.startsAt)}, ${clock(e.startsAt)} at ${where}.`;
  // A called-off event says so first, and drops the organiser's text, which may still sell tickets.
  const off = calledOffWord(e.status);
  const heading = off ? `${off}: ${e.title}` : e.title;
  const description = off ? `${off}. It was set for ${when}` : `${when}${e.description ? ` ${e.description}` : ""}`;
  return {
    title: `${heading}, ${dayLabel(e.startsAt)}`,
    description: description.slice(0, 300),
    alternates: { canonical: eventHref(e) },
    robots: Date.parse(e.endsAt ?? e.startsAt) < Date.now() - 86_400_000 ? { index: false, follow: true } : undefined,
    openGraph: { title: heading, description, url: eventHref(e), type: "website", images: [{ url: `/cards/event/${e.id}`, width: 1200, height: 630, alt: heading }] },
    twitter: { card: "summary_large_image", images: [`/cards/event/${e.id}`] },
  };
}

const STATUS: Record<string, { tone: "warning" | "error" | "dusk"; text: string } | undefined> = {
  sold_out: { tone: "warning", text: "Sold out. The organiser may release more at the door." },
  cancelled: { tone: "error", text: "Cancelled by the organiser." },
  postponed: { tone: "warning", text: "Postponed. We'll update this page when there's a new date." },
  moved: { tone: "warning", text: "Moved. Check the new place below before you go." },
  expected: { tone: "dusk", text: "Expected: it usually happens, but the organiser hasn't confirmed this date yet." },
};

export default async function EventPage({ params }: { params: Promise<Params> }) {
  const { eventId, slug } = await params;
  const d = await load(eventId);
  if (!d) notFound();
  const { event: e, venue } = d;
  const canonical = eventHref(e);
  if ((slug?.[0] ?? "") !== (slugify(e.title) || "event")) permanentRedirect(canonical);
  const now = new Date();
  const area = venue ? areaNameAt(venue.location) : null;
  const price = e.priceFromMinor === 0 ? "Free entry" : money(e.priceFromMinor, e.currency) ? `From ${money(e.priceFromMinor, e.currency)}` : "Price not listed";
  const status = STATUS[e.status];
  const checked = freshness(e.lastChecked, "event", now);
  // With no end time, an event counts as on for 4 hours after it starts.
  const past = (e.endsAt ? Date.parse(e.endsAt) : Date.parse(e.startsAt) + 4 * 3600_000) < now.getTime();
  // plan/25: ask about an event that has not started; the API refuses one that has.
  const asks = iDecideOn(process.env) && !past && e.status !== "cancelled" && (Date.parse(e.startsAt) > now.getTime() || (!!e.endsAt && Date.parse(e.endsAt) - Date.parse(e.startsAt) > 18 * 3600_000));
  const target = { kind: "event" as const, eventId: e.id };
  const tickets = webLink(e.ticketUrl);
  // A venue that is words only: a map search for them, as Tilly's card gives it. A linked place that can not be read gets none.
  const toWords = !e.placeId && e.venueText?.trim() ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${e.venueText.trim()}, Nairobi`)}` : null;
  const sourceUrl = e.source?.url?.startsWith("https://") ? webLink(e.source.url) : null;

  return (
    <div className="c-wrap">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: eventJsonLd(e, venue ? { name: venue.name, address: venue.address } : null, (await siteOrigin()) + canonical) }} />
      <nav className="c-crumbs" aria-label="Breadcrumb">
        <Link href="/events">Events</Link>
        {e.category !== "events" ? <><span aria-hidden>›</span><Link href={`/events?when=week&category=${e.category}`}>{categoryName(e.category)}</Link></> : null}
      </nav>
      <div className="c-row-between" style={{ alignItems: "flex-end" }}>
        <div>
          <Text variant="label" color="text-2" as="p" style={{ marginTop: "0.75rem" }}>{whenLabel(e.startsAt, now)}{e.endsAt ? ` – ${clock(e.endsAt)}` : ""}</Text>
          <h1 className="c-title" style={{ marginTop: 4 }}>{e.title}</h1>
          <Text variant="body-lg" color="text-2" as="p" style={{ marginTop: 4 }}>{joinMeta([venue?.name ?? e.venueText, area, price])}</Text>
        </div>
        <div className="c-mini-actions">
          <ShareButton title={e.title} text={`${e.title} on Plansy`} />
          <SaveButton target={target} name={e.title} />
        </div>
      </div>
      <div className="c-two">
        <div className="c-stack-lg">
          <Illustration kind={artFor(e.category)} variant={artVariant(e.id)} className="c-event-art" />
          {past ? <Notice tone="plain">This event has finished.</Notice> : status ? <Notice tone={status.tone}>{status.text}</Notice> : null}
          <div className="c-wrap-row">
            {e.label === "unconfirmed" ? <TrustLabel kind="unconfirmed" /> : null}
            {isMadeUpVenueName(venue?.name) ? <Badge tone="new">{MADE_UP_VENUE}</Badge> : null}
          </div>
          <div className="c-mini-actions">
            {!past && e.status !== "cancelled" ? <ButtonLink href={`/plans/new?eventId=${e.id}`} variant="glow" size="sm" icon="users-three" className="c-phone-only">Plan this</ButtonLink> : null}
            {asks ? <ButtonLink href={`/plans/ask?eventId=${e.id}`} prefetch={false} variant="secondary" size="sm" className="c-phone-only">Ask the group</ButtonLink> : null}
            {!past ? <SuggestToPlan target={target} name={e.title} /> : null}
            {venue ? <DirectionsLink lat={venue.location.lat} lng={venue.location.lng} name={venue.name} /> : null}
            {toWords ? <ButtonLink href={toWords} variant="ghost" size="sm" icon="navigation-arrow" external aria-label={`Directions to ${e.venueText} (opens a map in a new tab)`}>Directions</ButtonLink> : null}
          </div>
          {/* pt4: a real event in the friends' test. */}
          {e.bookingNote ? <Notice tone="dusk">{e.bookingNote}</Notice> : null}
          {/* pt28: only on sold-out events that have not started (DECISIONS #50). */}
          {!past && !e.bookingNote && ticketAlertOffered(e, now) ? <FreedAlertButton target={{ kind: "ticket", eventId: e.id }} name={e.title} /> : null}
          {e.description ? <Text variant="body-lg" color="text-2" as="p">{e.description}</Text> : null}
          <dl className="c-facts">
            <div><dt>When</dt><dd>{dayLabel(e.startsAt)}, {clock(e.startsAt)}{e.endsAt ? ` – ${clock(e.endsAt)}` : ""}</dd></div>
            <div><dt>Where</dt><dd>{venue ? <Link href={placeHref(venue)} className="c-inline-tap">{venue.name}</Link> : e.venueText ?? "Nairobi"}</dd></div>
            <div><dt>Price</dt><dd>{price}</dd></div>
            {e.ageLimit ? <div><dt>Age</dt><dd>{ageLabel(e.ageLimit)}</dd></div> : null}
            {e.organiserName ? <div><dt>Organiser</dt><dd>{e.organiserName}</dd></div> : null}
            {e.performers.length ? <div><dt>Line-up</dt><dd>{e.performers.join(", ")}</dd></div> : null}
            {e.dressCode ? <div><dt>Dress code</dt><dd>{e.dressCode}</dd></div> : null}
          </dl>
          {/* When it was checked and where we found it. The only line about the source: with it, the words after it say nothing about one. */}
          <div className="c-stack" style={{ gap: 4 }} data-testid="event-trust">
          <Text variant="caption" color={checked.stale ? "warning" : "muted"} as="p" style={{ margin: 0, overflowWrap: "anywhere" }}>
            {checked.text}{checked.stale ? <span className="tn-sr"> (may be out of date)</span> : null}
            {e.source ? <> · {sourceUrl ? (
              <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="c-inline-tap" style={{ color: "var(--primary-text)" }}>
                via {e.source.name}<span className="tn-sr"> (opens in a new tab)</span>
              </a>
            ) : <>via {e.source.name}</>}</> : null}
          </Text>
          {e.source && e.label === "verified" ? null : (
            <Text variant="caption" color="muted" as="p">
              {e.label === "verified" ? "Listed by two sources, or checked by our team." : e.label === "found" ? (e.source ? "Check details before you buy." : "Found on a public page. Check details before you buy.") : "Not confirmed by the organiser yet. Check before you go."}
            </Text>
          )}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-start" }}>
            <ReportProblem name={e.title} target={{ kind: "event", id: e.id }} />
          </div>
        </div>
        <aside className="c-aside" aria-labelledby="go-h">
          <div className="c-panel" style={{ padding: "1.375rem" }}>
            <Text variant="title-3" as="h2" id="go-h">Go with friends</Text>
            <Text variant="caption" color="muted" as="p" style={{ marginTop: 2 }}>{price}</Text>
            <div className="c-stack" style={{ marginTop: "1rem", gap: "0.5rem" }}>
              {!past && e.status !== "cancelled" ? <ButtonLink href={`/plans/new?eventId=${e.id}`} variant="glow" icon="users-three" full className="c-wide-only">Plan this with friends</ButtonLink> : null}
              {asks ? <ButtonLink href={`/plans/ask?eventId=${e.id}`} prefetch={false} variant="secondary" full className="c-wide-only">Ask the group</ButtonLink> : null}
              {!past && tickets && e.status !== "cancelled" ? <ButtonLink href={tickets} variant="secondary" icon="ticket" full external>Get tickets</ButtonLink> : null}
            </div>
            <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.75rem", textAlign: "center" }}>{e.bookingNote ?? (tickets ? "Tickets are sold by the organiser, not Plansy." : "We have no ticket link for this. Check with the organiser.")}</Text>
          </div>
        </aside>
      </div>
    </div>
  );
}
