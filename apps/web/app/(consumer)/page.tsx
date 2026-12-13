// Home: the Ask bar, time chips (plan/17 T24), events tonight, collections, and your live plans (docs/product/11 screen 8, F-2).
import type { Metadata } from "next";
import { Illustration, Mark, Notice } from "@tonightly/ui-web";
import { AskForm } from "@/src/consumer/components/AskForm";
import { EventTile, PlaceTile } from "@/src/consumer/components/cards";
import { ChipLink } from "@/src/consumer/components/links";
import { Section } from "@/src/consumer/components/Section";
import { MyPlansStrip } from "@/src/consumer/plan/MyPlansStrip";
import { areaNameAt } from "@/src/consumer/lib/areas";
import { ASK_EXAMPLES } from "@/src/consumer/lib/ask";
import { homeTiles } from "@/src/consumer/lib/collections";
import { DEFAULT_CITY } from "@/src/consumer/lib/config";
import { dayLabel } from "@/src/consumer/lib/format";
import { orUnavailable, serverApi } from "@/src/consumer/lib/server-api";
import { weekRange } from "@/src/consumer/lib/time";
import { browseRange } from "@/src/consumer/lib/windows";
import { eventWheres } from "@/src/consumer/lib/venues";
import Link from "next/link";

// Rendered per visit so "tonight" and the date are never yesterday's; the API reads underneath are
// cached for 5 minutes (the time ranges are rounded so they share a cache entry).
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Plansy: plans with your people" },
  description: "Events tonight, places worth going and a plan your crew agrees on. Ask for anything, vote together, go.",
  alternates: { canonical: "/" },
};

/** Each chip opens the list for that time. Right now is the search for places open now, which says from where. */
const TIMES = [
  { label: "Right now", href: "/search?now=1" },
  { label: "Tonight", href: "/events" },
  { label: "Tomorrow", href: "/events?when=tomorrow" },
  { label: "This weekend", href: "/events?when=weekend" },
];

export default async function HomePage() {
  const now = new Date();
  const api = serverApi(300);
  const [tiles, tonight, week, places] = await Promise.all([
    homeTiles(api),
    orUnavailable(api.call("listEvents", { query: { ...browseRange("tonight", now), limit: 8 } }), { events: [] }),
    orUnavailable(api.call("listEvents", { query: { ...weekRange(now), limit: 8 } }), { events: [] }),
    orUnavailable(api.call("searchPlaces", { query: { category: "drinks", near: `${DEFAULT_CITY.centre.lat},${DEFAULT_CITY.centre.lng}`, radiusM: 8000, limit: 8 } }), { places: [] }),
  ]);
  const live = (e: { status: string }) => e.status !== "cancelled";
  const tonightEvents = tonight.value.events.filter(live);
  const showWeek = tonightEvents.length < 4;
  const events = showWeek ? week.value.events.filter(live).slice(0, 8) : tonightEvents;
  const failed = tonight.failed && week.failed && places.failed;
  const wheres = await eventWheres(api, events);

  return (
    <>
      <section className="c-hero" aria-labelledby="hero-h">
        <span className="c-hero-moon" aria-hidden><Mark size={360} dark label={null} /></span>
        <div className="c-wrap c-hero-in">
          <p className="c-hero-over" style={{ margin: 0 }}>{dayLabel(now)} · {DEFAULT_CITY.name}</p>
          <h1 id="hero-h">What&apos;s on tonight?</h1>
          <p className="c-hero-sub" style={{ marginBottom: 0 }}>Places and events across Nairobi, each with its source. Decide with your crew, no app needed.</p>
          <nav className="c-hero-chips" aria-label="When">
            {TIMES.map((t) => <ChipLink key={t.href} href={t.href} size="sm" prefetch={false}>{t.label}</ChipLink>)}
          </nav>
          <AskForm large id="hero-ask" placeholder={'Try "dinner in Karen"'} />
          <nav className="c-hero-chips" aria-label="Try asking">
            {ASK_EXAMPLES.map((q) => (
              <ChipLink key={q} href={`/ask?q=${encodeURIComponent(q)}`} size="sm" prefetch={false}>{q}</ChipLink>
            ))}
          </nav>
        </div>
      </section>

      <div className="c-wrap">
        {failed ? (
          <div style={{ marginTop: "2rem" }}>
            <Notice tone="warning">We can&apos;t reach our listings right now. Try again in a moment.</Notice>
          </div>
        ) : null}

        <MyPlansStrip />

        <Section id="events" title={showWeek ? "Events this week" : "Events tonight"} icon="ticket" more={{ href: showWeek ? "/events?when=week" : "/events", label: "See all events" }}>
          {events.length ? (
            <div className="c-scroller">
              {events.map((e) => <EventTile key={e.id} event={e} now={now} where={wheres.get(e.id)} />)}
            </div>
          ) : (
            <p className="c-muted">Nothing listed yet for this week. <Link href="/explore">Explore places instead</Link>.</p>
          )}
        </Section>

        {tiles.length ? (
          <Section id="collections" title="Collections for every occasion">
            <div className="c-collections">
              {tiles.map((c) => (
                <Link key={c.key} href={c.href} className="c-collection" prefetch={false}>
                  <Illustration kind={c.art} variant={c.variant} />
                  <span className="c-collection-label">{c.title}</span>
                </Link>
              ))}
            </div>
          </Section>
        ) : null}

        {places.value.places.length ? (
          <Section id="drinks" title="Drinks around town" icon="moon-stars" more={{ href: "/explore?category=drinks", label: "See more" }}>
            <div className="c-scroller">
              {places.value.places.slice(0, 8).map((p) => <PlaceTile key={p.id} place={p} area={areaNameAt(p.location)} />)}
            </div>
          </Section>
        ) : null}
      </div>
    </>
  );
}
