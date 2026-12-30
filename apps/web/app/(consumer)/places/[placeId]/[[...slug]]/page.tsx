// Place page (docs/product/11 screen 16, flow F-3). Server-rendered for search engines, with
// structured data and a share card. Facts and their sources only; nothing is made up for a gap.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Badge, EmptyState, Illustration, Notice, Text, TrustLabel } from "@tonightly/ui-web";
import { EventTile, placeChecked } from "@/src/consumer/components/cards";
import { ButtonLink } from "@/src/consumer/components/links";
import { ClaimThisPage, DirectionsLink, ReportProblem, SaveButton, ShareButton, SuggestToPlan } from "@/src/consumer/components/PlaceActions";
import { FreedAlertButton } from "@/src/consumer/components/FreedAlert";
import { ageLabel, iDecideOn, isMadeUpVenueName, isPlaceStale, MADE_UP_VENUE, takesPlansyBookings } from "@tonightly/contracts";
import { Tabs } from "@/src/consumer/components/Tabs";
import { areaNameAt } from "@/src/consumer/lib/areas";
import { siteOrigin } from "@/src/site-origin";
import { artFor, artVariant, categoryName, joinMeta, kindLabel, placeHref, placeTrust, priceLine, slugify } from "@/src/consumer/lib/format";
import { openState, weekLines } from "@/src/consumer/lib/hours";
import { placeTag } from "@/src/consumer/lib/place-tag";
import { orNotFound, orUnavailable, serverApi, viewerHeaders } from "@/src/consumer/lib/server-api";
import { safeHttpUrl } from "@/src/consumer/lib/safe-url";
import { placeJsonLd } from "@/src/consumer/lib/structured";
import { placeDishes, placeRatings, placeTakes, ratingsLink } from "../../../_lib/takes";
import { PopularHere, RatingsRows, TakesPanel } from "../../../_lib/TakesPanel";
import { PlaceVibes } from "../../../_lib/Vibes";
import { placePhotoHref } from "../../_lib/photo";
import { PlaceGallery } from "../../_lib/PlaceGallery";

type Params = { placeId: string; slug?: string[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function load(placeId: string) {
  if (!UUID.test(placeId)) return null;
  const r = await orNotFound(serverApi(0, { tags: [placeTag(placeId)] }).call("getPlace", { params: { placeId } }));
  return r?.place ?? null;
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { placeId } = await params;
  // Undefined: we could not ask. The tab must not say it is gone.
  const place = await load(placeId).catch(() => undefined);
  if (place === undefined) return { title: "Place" };
  if (!place) return { title: "Place not found", robots: { index: false } };
  const area = areaNameAt(place.location);
  const description = joinMeta([kindLabel(place.category, place.subcategory), area, priceLine(place)]) + (place.description ? `. ${place.description}` : "");
  const url = placeHref(place);
  return {
    title: `${place.name}${area ? `, ${area}` : ""}`,
    description: description.slice(0, 300),
    alternates: { canonical: url },
    robots: place.status === "closed_permanently" ? { index: false, follow: true } : undefined,
    openGraph: { title: place.name, description, url, type: "website", images: [{ url: `/cards/place/${place.id}`, width: 1200, height: 630, alt: place.name }] },
    twitter: { card: "summary_large_image", images: [`/cards/place/${place.id}`] },
  };
}

const BOOKING: Record<string, string> = {
  whatsapp: "Books by WhatsApp",
  call: "Books by phone",
  walk_in: "Walk-ins only",
  partner: "Books on their own site",
  tickets: "Entry by ticket",
};

export default async function PlacePage({ params }: { params: Promise<Params> }) {
  const { placeId, slug } = await params;
  const place = await load(placeId);
  if (!place) notFound();
  const canonical = placeHref(place);
  if ((slug?.[0] ?? "") !== (slugify(place.name) || "place")) permanentRedirect(canonical);

  const now = new Date();
  const area = areaNameAt(place.location);
  const open = place.status === "open" || place.status === "unverified" ? openState(place.hours, now, place.lastVerified) : null;
  const week = weekLines(place.hours, now);
  const hoursChecked = !isPlaceStale(place.lastVerified, now);
  const viewer = await viewerHeaders();
  const [{ value: ev }, takes, ratings, dishes] = await Promise.all([
    orUnavailable(serverApi(0).call("listEvents", { query: { placeId: place.id, limit: 12 } }), { events: [] }),
    placeTakes(place.id, viewer),
    placeRatings(place.id, viewer),
    placeDishes(place.id, viewer),
  ]);
  const art = artFor(place.category, place.subcategory);
  const hero = (place.photos ?? []).find((p) => /^https?:\/\//.test(p.url)) ?? null;
  const v = artVariant(place.id);
  const price = priceLine(place);
  const target = { kind: "place" as const, placeId: place.id };
  const waDigits = place.whatsapp?.replace(/[^0-9]/g, "");
  const telHref = place.phone ? `tel:${place.phone.replace(/[^0-9+]/g, "")}` : null;
  const website = safeHttpUrl(place.website);
  // Open (or not yet checked) and opening soon take plans; closed places don't.
  const takesPlans = place.status === "open" || place.status === "unverified" || place.status === "opening_soon";
  const askOn = iDecideOn(process.env); // plan/25
  const bookable = place.status === "open" || place.status === "unverified";
  // Closed for good: nothing about hours, calling ahead or booking.
  const gone = place.status === "closed_permanently";
  const call = gone ? null : telHref;

  const unconfirmed = placeTrust(place) === "unconfirmed";
  // A rating nobody gave is not drawn; one that could not be read says so.
  const r = ratings.ratings;
  const rated = ratings.failed || !!r?.friends || !!r?.tonightly.count || !!r?.outside || !!r?.removedForRules || !!ratingsLink(r);
  // What is known about this page and where it is from, with its date. Nothing about what is not known.
  const check = placeChecked(place, now);
  const source = place.credits.length ? `${place.credits.length > 1 ? "Sources" : "Source"}: ${place.credits.map((c) => c.attribution ?? c.source).join(", ")}` : "";

  const callAhead = place.bookingNote ? "" : " Call ahead.";

  const overview = (
    <div className="c-stack">
      {place.description ? <Text variant="body-lg" color="text-2" as="p">{place.description}</Text> : null}
      <dl className="c-facts">
        <div><dt>Kind</dt><dd>{kindLabel(place.category, place.subcategory)}</dd></div>
        {price ? <div><dt>Price</dt><dd>{price}</dd></div> : null}
        {place.bookingMethod && !gone ? <div><dt>Booking</dt><dd>{BOOKING[place.bookingMethod] ?? place.bookingMethod}</dd></div> : null}
        {place.groupCapacity ? <div><dt>Groups</dt><dd>Up to {place.groupCapacity} people</dd></div> : null}
        {place.ageLimit ? <div><dt>Age</dt><dd>{ageLabel(place.ageLimit)}</dd></div> : null}
        {place.address ? <div><dt>Address</dt><dd>{place.address}</dd></div> : null}
      </dl>
      {gone ? null : <section aria-labelledby="hours-h">
        <Text variant="title-3" as="h2" id="hours-h">{place.status === "closed_temporarily" || (week && !hoursChecked) ? "Usual hours" : "Opening hours"}</Text>
        {week ? (
          <table className="c-hours" style={{ marginTop: "0.5rem" }}>
            <tbody>
              {week.map((d) => (
                <tr key={d.day} aria-current={d.today && !place.status.startsWith("closed") ? "date" : undefined}>
                  <th scope="row">{d.day}</th>
                  <td>{d.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Text variant="body" color="muted" as="p" style={{ marginTop: "0.5rem" }}>We don&apos;t have checked hours yet.{callAhead}</Text>
        )}
        {week && !hoursChecked ? (
          <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.5rem" }}>{place.lastVerified ? `Last ${placeChecked(place, now).text.replace("Checked", "checked")}. They may have changed${place.bookingNote ? "." : ": call ahead."}` : `We haven't checked these hours.${callAhead}`}</Text>
        ) : null}
      </section>}
      {!call && !website && !place.instagram && (gone || !place.bookingNote) ? null : <section aria-labelledby="contact-h">
        <Text variant="title-3" as="h2" id="contact-h">Contact</Text>
        <div className="c-mini-actions" style={{ marginTop: "0.5rem" }}>
          {call ? <ButtonLink href={call} variant="ghost" size="sm" icon="device-mobile">Call</ButtonLink> : null}
          {website ? <ButtonLink href={website} variant="ghost" size="sm" icon="link" external>Website</ButtonLink> : null}
          {place.instagram ? <ButtonLink href={`https://www.instagram.com/${encodeURIComponent(place.instagram.replace(/^@/, ""))}/`} variant="ghost" size="sm" icon="link" external>Instagram</ButtonLink> : null}
          {!call && !website && !place.instagram ? <Text variant="body" color="muted">Hidden in this test.</Text> : null}
        </div>
      </section>}
      <div data-testid="place-trust">
        {/* An old check, or none, is a warning here as on the event page. */}
        <Text variant="caption" color={check.stale ? "warning" : "muted"} as="p">
          {place.isClaimed ? "Claimed by the venue · " : ""}{check.text}{check.stale ? <span className="tn-sr"> (may be out of date)</span> : null}{source ? ` · ${source}` : ""}
        </Text>
      </div>
    </div>
  );

  return (
    <div className="c-wrap">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: placeJsonLd(place, area, (await siteOrigin()) + canonical) }} />
      <nav className="c-crumbs" aria-label="Breadcrumb">
        <Link href="/explore">Nairobi</Link><span aria-hidden>›</span>
        {area ? <><Link href={`/explore?area=${encodeURIComponent(area)}`}>{area}</Link><span aria-hidden>›</span></> : null}
        <Link href={`/explore?category=${place.category}`}>{categoryName(place.category)}</Link>
      </nav>
      <div className="c-row-between" style={{ alignItems: "flex-end" }}>
        <div>
          <h1 className="c-title">{place.name}</h1>
          <Text variant="body-lg" color="text-2" as="p" style={{ marginTop: 4 }}>{joinMeta([kindLabel(place.category, place.subcategory), area, price])}</Text>
        </div>
        <div className="c-mini-actions">
          <ShareButton title={place.name} text={`${place.name} on Plansy`} />
          <SaveButton target={target} name={place.name} />
        </div>
      </div>

      {/* ps204: the first free photo (venue, venue website, Take), credited; with none, one drawing on the phone. */}
      <PlaceGallery
        photo={hero ? { src: placePhotoHref(place.id, hero.id), alt: `Photo of ${place.name}. Photo: ${hero.credit}`, credit: hero.credit } : null}
        art={<Illustration kind={art} variant={v} />}
      />

      <div className="c-two" style={gone ? { gridTemplateColumns: "minmax(0, 1fr)" } : undefined}>
        <div className="c-stack-lg">
          {place.status === "closed_permanently" ? (
            <Notice tone="warning"><b>Closed for good.</b> We keep this page so links still work. <Link href={`/explore?category=${place.category}`}>Find somewhere like it</Link>.</Notice>
          ) : place.status === "closed_temporarily" ? (
            <Notice tone="warning"><b>Closed for now.</b> Check with the venue before you go.</Notice>
          ) : place.status === "opening_soon" ? (
            <Notice tone="dusk"><b>Opening soon</b>{place.opensOn ? `: from ${place.opensOn}` : ""}.</Notice>
          ) : null}

          <div className="c-wrap-row">
            {/* One tag here: that it is unconfirmed, else its hours. What we know of the page's source ends the overview. */}
            {unconfirmed ? <TrustLabel kind="unconfirmed" /> : null}
            {open ? unconfirmed ? <Text variant="label" as="span">{open.text}</Text> : <Badge tone={open.open ? "success" : "promo"} icon="clock">{open.text}</Badge> : null}
            {isMadeUpVenueName(place.name) ? <Badge tone="new">{MADE_UP_VENUE}</Badge> : null}
          </div>

          {/* pt4: a real place in the friends' test. The server has already taken its number and links out. */}
          {place.bookingNote ? <Notice tone="dusk">{place.bookingNote}</Notice> : null}

          <div className="c-mini-actions">
            {takesPlans ? <ButtonLink href={`/plans/new?placeId=${place.id}`} variant="glow" size="sm" icon="users-three" className="c-phone-only">Start a plan</ButtonLink> : null}
            {takesPlans && askOn ? <ButtonLink href={`/plans/ask?placeId=${place.id}`} prefetch={false} variant="secondary" size="sm" className="c-phone-only">Ask the group</ButtonLink> : null}
            {takesPlans ? <SuggestToPlan target={target} name={place.name} /> : null}
            <DirectionsLink lat={place.location.lat} lng={place.location.lng} name={place.name} />
          </div>

          <PlaceVibes vibes={place.vibes} />

          <PopularHere dishes={dishes} />

          {/* pt28: only on places that take Plansy bookings (DECISIONS #50). */}
          {takesPlansyBookings(place) ? <FreedAlertButton target={{ kind: "table", placeId: place.id }} name={place.name} /> : null}

          {rated ? <section aria-labelledby="ratings-h">
            <Text variant="title-3" as="h2" id="ratings-h">Ratings by source</Text>
            <RatingsRows ratings={ratings.ratings} failed={ratings.failed} />
            <Text variant="caption" color="muted" as="p" style={{ marginTop: 6 }}>We show each source on its own, never blended.</Text>
          </section> : null}

          <Tabs
            label={`About ${place.name}`}
            tabs={[
              { key: "overview", label: "Overview", panel: overview },
              { key: "menu", label: "Menu", panel: <EmptyState kind="no-results" title="No menu yet." body="Menus and allergy info appear when the venue adds them or our team checks them. We never guess allergens." /> },
              { key: "reviews", label: `Takes${takes.takes.length ? ` (${takes.takes.length})` : ""}`, panel: (
                <div className="c-stack">
                  <TakesPanel takes={takes.takes} failed={takes.failed} outside={ratings.ratings?.outside} />
                  <div className="c-mini-actions"><ButtonLink href={`/takes/new?placeId=${place.id}`} variant="secondary" size="sm" icon="pencil-simple-line">Write a take</ButtonLink></div>
                </div>
              ) },
              {
                key: "events",
                label: `Events${ev.events.length ? ` (${ev.events.length})` : ""}`,
                panel: ev.events.length ? (
                  <div className="c-grid">{ev.events.map((e) => <EventTile key={e.id} event={e} now={now} where={place.name} />)}</div>
                ) : (
                  <Text variant="body" color="muted" as="p">No events listed here in the next two weeks.</Text>
                ),
              },
            ]}
          />

          {/* The Takes tab opens with scripts only: without them its way to write one is here. */}
          <noscript><ButtonLink href={`/takes/new?placeId=${place.id}`} variant="secondary" size="sm" icon="pencil-simple-line">Write a take</ButtonLink></noscript>

          <div className="c-stack" style={{ gap: 4, alignItems: "flex-start" }}>
            <ReportProblem name={place.name} target={{ kind: "place", id: place.id }} />
            {place.isClaimed ? null : <ClaimThisPage placeId={place.id} name={place.name} />}
          </div>
        </div>

        {/* Closed for good: nobody can go, so there is no box about going. */}
        {gone ? null : <aside className="c-aside" aria-labelledby="book-h">
          <div className="c-panel" style={{ padding: "1.375rem" }}>
            <Text variant="title-3" as="h2" id="book-h">Go with friends</Text>
            {place.bookingNote || place.bookingMethod ? <Text variant="caption" color="muted" as="p" style={{ marginTop: 2 }}>{place.bookingNote ?? BOOKING[place.bookingMethod!]}</Text> : null}
            <div className="c-stack" style={{ marginTop: "1rem", gap: "0.5rem" }}>
              {takesPlans ? <ButtonLink href={`/plans/new?placeId=${place.id}`} variant="glow" icon="users-three" full className="c-wide-only">Start a plan with friends</ButtonLink> : <Text variant="body" color="muted" as="p">Not taking plans while it&apos;s closed.</Text>}
              {takesPlans && askOn ? <ButtonLink href={`/plans/ask?placeId=${place.id}`} prefetch={false} variant="secondary" full className="c-wide-only">Ask the group</ButtonLink> : null}
              {bookable && place.bookingMethod === "whatsapp" && waDigits ? (
                <ButtonLink href={`https://wa.me/${waDigits}?text=${encodeURIComponent(`Hi ${place.name}, I found you on Plansy. Do you have a table for `)}`} variant="whatsapp" icon="whatsapp-logo" full external>Message them on WhatsApp</ButtonLink>
              ) : null}
              {bookable && (place.bookingMethod === "call" || (place.bookingMethod === "whatsapp" && !waDigits)) && telHref ? (
                <ButtonLink href={telHref} variant="secondary" icon="device-mobile" full>Call to book</ButtonLink>
              ) : null}
              {place.bookingMethod === "partner" && website ? (
                <ButtonLink href={website} variant="secondary" icon="link" full external>Book on their site</ButtonLink>
              ) : null}
            </div>
            <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.75rem", textAlign: "center" }}>
              Your crew votes on the web, no app needed.{place.bookingNote ? "" : " Book with the venue directly; Plansy never charges you."}
            </Text>
          </div>
        </aside>}
      </div>
    </div>
  );
}
