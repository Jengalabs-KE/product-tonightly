// Ask results (screen 9, flow F-2). Level 1 of the finder: our own listings, read straight away.
// Tilly's live web search (level 2) arrives with B28; until then this page says nothing about it.
import type { Metadata } from "next";
import { EmptyState, Notice, Text, TillyBubble } from "@tonightly/ui-web";
import { AskForm } from "@/src/consumer/components/AskForm";
import { EventTile, PlaceTile, type PlaceCardData } from "@/src/consumer/components/cards";
import { ButtonLink } from "@/src/consumer/components/links";
import { DirectionsLink, ReportProblem, SaveButton } from "@/src/consumer/components/PlaceActions";
import { areaByName, areaNameAt } from "@/src/consumer/lib/areas";
import { parseAsk } from "@/src/consumer/lib/ask";
import { DEFAULT_CITY } from "@/src/consumer/lib/config";
import { eventHref, kindLabel, money, placeHref } from "@/src/consumer/lib/format";
import { orUnavailable, serverApi } from "@/src/consumer/lib/server-api";
import { weekRange } from "@/src/consumer/lib/time";
import { cityDay, windowRange } from "@/src/consumer/lib/windows";
import { eventWheres } from "@/src/consumer/lib/venues";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ask Tilly", robots: { index: false, follow: true } };

type SP = Record<string, string | string[] | undefined>;

function whyFor(p: PlaceCardData, budgetMinor: number | null): string | undefined {
  if (budgetMinor && p.pricePerHeadMinor !== null && p.pricePerHeadMinor <= budgetMinor) return `Under ${money(budgetMinor, p.currency)} a head`;
  return undefined;
}

export default async function AskPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const text = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 200);
  if (text.length < 2) {
    return (
      <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem" }}>
        <Text variant="title-1" as="h1">Ask Tilly</Text>
        <AskForm large id="ask-page" placeholder={'"rooftop for 6 tonight"'} />
      </div>
    );
  }
  const ask = parseAsk(text, (w) => !!areaByName(w));
  const area = ask.areaWord ? areaByName(ask.areaWord) : null;
  const centre = area?.centre ?? DEFAULT_CITY.centre;
  const api = serverApi(120);
  const now = new Date();

  const search = (q: string | null) =>
    api.call("searchPlaces", { query: { q: q ?? undefined, category: ask.category ?? undefined, near: `${centre.lat},${centre.lng}`, radiusM: area ? 4000 : 15_000, limit: 40 } });
  let { value, failed } = await orUnavailable(search(ask.name), { places: [] });
  // A name that matches nothing falls back to the rest of the Ask only when there is a rest to go on.
  if (!failed && ask.name && !value.places.length && (ask.category || area)) ({ value, failed } = await orUnavailable(search(null), { places: [] }));
  let places = value.places.filter((p) => p.status === "open" || p.status === "unverified");
  if (ask.kinds.length) {
    const kinded = places.filter((p) => ask.kinds.some((k) => (p.subcategory ?? "").includes(k)));
    if (kinded.length) places = kinded;
  }
  if (ask.budgetMinor) {
    const within = places.filter((p) => p.pricePerHeadMinor === null || p.pricePerHeadMinor <= ask.budgetMinor!);
    if (within.length) places = within;
  }
  places = places.slice(0, 7);

  const range = ask.when === "weekend" ? windowRange("weekend", now, { includeStarted: true }) : ask.when === "tonight" ? windowRange("tonight", now, { includeStarted: true }) : ask.when === "tomorrow" ? windowRange("day", now, { date: cityDay(now, 1) }) : weekRange(now);
  const evRes = (ask.wantsEvents || ask.when) && !(ask.name && !ask.category && !places.length) ? await orUnavailable(api.call("listEvents", { query: { ...range, limit: 100 } }), { events: [] }) : { value: { events: [] }, failed: false };
  const words = text.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  const events = evRes.value.events
    .filter((e) => e.status !== "cancelled")
    .filter((e) => !ask.category || e.category === ask.category || words.some((w) => e.title.toLowerCase().includes(w)))
    .slice(0, 6);
  const wheres = await eventWheres(api, events);

  const pick = places[0];
  const rest = places.slice(1);
  const lead = pick
    ? `${places.length > 1 ? `I found ${places.length} places in our listings` : "I found one place in our listings"}${area ? ` around ${area.name}` : ""}. My pick: ${pick.name}${areaNameAt(pick.location) ? `, ${areaNameAt(pick.location)}` : ""}.`
    : events.length
      ? `No places matched all of that, but here's what's on.`
      : "Nothing in our listings matches all of that yet.";

  const actions = (p: PlaceCardData) => (
    <div className="c-card-actions">
      <ButtonLink href={`/plans/new?placeId=${p.id}`} variant="secondary" size="xs" icon="users-three">Plan this</ButtonLink>
      <ButtonLink href={placeHref(p)} variant="ghost" size="xs" icon="fork-knife" prefetch={false}>How to book</ButtonLink>
      <SaveButton target={{ kind: "place", placeId: p.id }} name={p.name} size="xs" />
      <DirectionsLink lat={p.location.lat} lng={p.location.lng} name={p.name} size="xs" />
    </div>
  );

  return (
    <div className="c-wrap" style={{ paddingTop: "1.5rem" }}>
      <h1 className="tn-sr">Tilly&apos;s answer: {text}</h1>
      <div className="c-narrow c-stack">
        <AskForm id="ask-again" defaultValue={text} />
        <TillyBubble>
          <span>{lead}</span>
          {pick && ask.partySize ? <span> Ask for a table for {ask.partySize} when you book.</span> : null}
        </TillyBubble>
      </div>
      {failed ? <div style={{ marginTop: "1rem" }}><Notice tone="warning">We can&apos;t reach our listings right now. Try again in a moment.</Notice></div> : null}

      {pick ? (
        <section aria-labelledby="pick-h" style={{ marginTop: "1.5rem" }}>
          <Text variant="overline" color="accent" as="h2" id="pick-h">Tilly&apos;s pick</Text>
          <div className="c-grid-2" style={{ marginTop: "0.75rem" }}>
            <div>
              <PlaceTile place={pick} area={areaNameAt(pick.location)} why={whyFor(pick, ask.budgetMinor) ?? `Best match: ${kindLabel(pick.category, pick.subcategory).toLowerCase()}${area ? ` in ${area.name}` : ""}`} />
              {actions(pick)}
            </div>
          </div>
        </section>
      ) : null}

      {rest.length ? (
        <section aria-labelledby="more-h" style={{ marginTop: "2rem" }}>
          <Text variant="title-3" as="h2" id="more-h">Also worth a look</Text>
          <div className="c-grid" style={{ marginTop: "0.75rem" }}>
            {rest.map((p) => (
              <div key={p.id}>
                <PlaceTile place={p} area={areaNameAt(p.location)} why={whyFor(p, ask.budgetMinor)} />
                {actions(p)}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {events.length ? (
        <section aria-labelledby="ev-h" style={{ marginTop: "2rem" }}>
          <Text variant="title-3" as="h2" id="ev-h">Events {ask.when === "weekend" ? "this weekend" : ask.when === "tonight" ? "tonight" : ask.when === "tomorrow" ? "tomorrow" : "coming up"}</Text>
          <div className="c-grid" style={{ marginTop: "0.75rem" }}>
            {events.map((e) => (
              <div key={e.id}>
                <EventTile event={e} now={now} where={wheres.get(e.id)} />
                <div className="c-card-actions">
                  <ButtonLink href={`/plans/new?eventId=${e.id}`} variant="secondary" size="xs" icon="users-three">Plan this</ButtonLink>
                  <ButtonLink href={eventHref(e)} variant="ghost" size="xs" icon="ticket" prefetch={false}>Get tickets</ButtonLink>
                  <SaveButton target={{ kind: "event", eventId: e.id }} name={e.title} size="xs" />
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {!pick && !events.length && !failed ? <EmptyState kind="no-results" body="Try fewer words, another area, or explore by kind of place." /> : null}

      <div className="c-narrow" style={{ marginTop: "2rem" }}>
        <Text variant="label" as="p">Wrong or missing?</Text>
        <ReportProblem name="these results" />
      </div>
    </div>
  );
}
