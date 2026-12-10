// The new Explore page body: the Ask Tilly bar, the time switch, the kind chips, then the cards as a list
// or on the map. Drawn on the server from the address and one Explore reply; the switch, the chips and the
// cards' why sheets are the browser pieces. The look is the kit and the page classes the web has today.
import Link from "next/link";
import { EmptyState, Icon, Notice, Text } from "@tonightly/ui-web";
import { ExploreMapLoader } from "@/src/consumer/components/ExploreMapLoader";
import { ButtonLink } from "@/src/consumer/components/links";
import { DEFAULT_CITY } from "@/src/consumer/lib/config";
import { cityDay } from "@/src/consumer/lib/windows";
import { ExploreCard } from "./ExploreCard";
import { ExploreControls } from "./ExploreControls";
import { ExploreTheme } from "./ExploreTheme";
import type { Loaded } from "./load";
import { MAX_DAYS_AHEAD, dateLabel, href, pinsFor, type CardView, type ExploreState } from "./model";

const LIST_STYLE = { listStyle: "none", padding: 0, margin: 0 } as const;

export function ExploreView({ s, data, now }: { s: ExploreState; data: Loaded; now: Date }) {
  const ready = data.status === "ready" ? data : null;
  return (
    <ExploreTheme>
    <div className="c-wrap" data-testid="explore-page">
      <div className="c-toolbar">
        <Text variant="title-1" as="h1">Explore {DEFAULT_CITY.name}</Text>
        <Link href="/ask" className="tn-ask" data-testid="explore-ask" aria-label="Ask Tilly. For example: something to do Saturday afternoon, outdoors" style={{ textDecoration: "none" }}>
          <Icon name="sparkle" weight="fill" size={22} className="tn-ask-spark" />
          <span className="tn-ask-q tn-ell">Ask Tilly: something to do Saturday afternoon, outdoors</span>
        </Link>
        <ExploreControls s={s} dayLabel={s.when === "day" && s.date ? dateLabel(s.date) : undefined} minDate={cityDay(now)} maxDate={cityDay(now, MAX_DAYS_AHEAD)} />
        {ready ? (
          <div data-testid="explore-window">
            <Text variant="label" as="p">{ready.label}</Text>
            <Text variant="caption" color="muted" as="p">{[ready.where, ready.sunset ? `Sunset ${ready.sunset}` : null, ready.weather].filter(Boolean).join(" · ")}</Text>
          </div>
        ) : null}
        <div className="c-row-between">
          <div data-testid="explore-count">
            <Text variant="caption" color="muted" as="p">{ready?.cards.length ? `${ready.cards.length} ${ready.cards.length === 1 ? "thing" : "things"} to do` : ""}</Text>
          </div>
          <nav className="c-view" aria-label="View">
            <Link href={href(s, { view: "list" })} aria-current={s.view === "list" ? "page" : undefined}>List</Link>
            <Link href={href(s, { view: "map" })} aria-current={s.view === "map" ? "page" : undefined}>Map</Link>
          </nav>
        </div>
      </div>
      <div style={{ marginTop: "1rem" }}>
        <h2 className="tn-sr">Things to do</h2>
        <Results s={s} data={data} now={now} />
      </div>
    </div>
    </ExploreTheme>
  );
}

function Results({ s, data, now }: { s: ExploreState; data: Loaded; now: Date }) {
  if (data.status === "failed") {
    return (
      <div data-testid="explore-error">
        <Notice tone="warning">We can&apos;t reach our listings right now. Try again in a moment.</Notice>
        <p><Link href={href(s)}>Try again</Link></p>
      </div>
    );
  }
  if (data.status === "day-over") {
    return (
      <section data-testid="explore-day-over" className="tn-state" aria-labelledby="day-over-h">
        <Text variant="title-3" as="h3" id="day-over-h">Today&apos;s daytime is over</Text>
        <Text variant="body" color="text-2" as="p">See what is on tonight, or pick another day.</Text>
        <div className="tn-state-actions">
          <ButtonLink href={href(s, { when: "tonight", date: null })} size="sm">Tonight</ButtonLink>
          <ButtonLink href={href(s, { when: "day", date: cityDay(now, 1) })} size="sm" variant="secondary">Pick a day</ButtonLink>
        </div>
      </section>
    );
  }
  if (!data.cards.length) {
    return (
      <div data-testid="explore-empty">
        <EmptyState kind="no-results" title="Nothing for this time" body={data.empty?.sentence} />
        <div className="tn-state-actions">
          <ButtonLink href="/ask" size="sm" icon="sparkle">Ask Tilly</ButtonLink>
          {(data.empty?.closest ?? []).map((c) => (
            <ButtonLink key={`${c.window}-${c.date ?? ""}`} href={href(s, { when: c.window, date: c.window === "day" ? c.date ?? null : null })} size="sm" variant="secondary">{c.label}</ButtonLink>
          ))}
          {s.kinds.length ? <ButtonLink href={href(s, { kinds: [] })} size="sm" variant="ghost">All kinds</ButtonLink> : null}
        </div>
      </div>
    );
  }
  return s.view === "map" ? <CardsMap cards={data.cards} /> : <CardList cards={data.cards} />;
}

function CardList({ cards, mapView }: { cards: CardView[]; mapView?: boolean }) {
  return (
    <ul className="c-grid-2" data-testid="explore-list" style={LIST_STYLE}>
      {cards.map((c) => <ExploreCard key={c.id} card={c} mapView={mapView} />)}
    </ul>
  );
}

/** The map view: the same cards as the list. Each with a spot is a pin; every card is listed under the map, with its source. */
function CardsMap({ cards }: { cards: CardView[] }) {
  const pins = pinsFor(cards);
  return (
    <div data-testid="explore-map">
      <ExploreMapLoader pins={pins} centre={DEFAULT_CITY.centre} />
      <h3 className="tn-sr">On the map</h3>
      <ul data-testid="map-pins" className="tn-sr">
        {pins.map((p) => <li key={p.id} data-pin={p.id}><a href={p.href}>{p.name}</a></li>)}
      </ul>
      <div style={{ marginTop: "1rem" }}>
        <CardList cards={cards} mapView />
      </div>
    </div>
  );
}
