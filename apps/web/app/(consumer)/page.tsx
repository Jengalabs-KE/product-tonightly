// Home: the Ask bar, events tonight, collections, and your live plans (docs/product/11 screen 8, F-2).
import type { Metadata } from "next";
import { Illustration, Mark, Notice } from "@tonightly/ui-web";
import { AskForm } from "@/src/consumer/components/AskForm";
import { EventTile, PlaceTile } from "@/src/consumer/components/cards";
import { ChipLink } from "@/src/consumer/components/links";
import { Section } from "@/src/consumer/components/Section";
import { MyPlansStrip } from "@/src/consumer/plan/MyPlansStrip";
import { areaNameAt } from "@/src/consumer/lib/areas";
import { ASK_EXAMPLES } from "@/src/consumer/lib/ask";
import { DEFAULT_CITY } from "@/src/consumer/lib/config";
import { dayLabel } from "@/src/consumer/lib/format";
import { orUnavailable, serverApi } from "@/src/consumer/lib/server-api";
import { weekRange } from "@/src/consumer/lib/time";
import { windowRange } from "@/src/consumer/lib/windows";
import { eventWheres } from "@/src/consumer/lib/venues";
import Link from "next/link";

// Rendered per visit so "tonight" and the date are never yesterday's; the API reads underneath are
// cached for 5 minutes (the time ranges are rounded so they share a cache entry).
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Tonightly: what's on in Nairobi tonight" },
  description: "Events tonight, places worth going and a plan your crew agrees on. Ask for anything, vote together, go.",
  alternates: { canonical: "/" },
};

const COLLECTIONS: Array<{ title: string; href: string; art: Parameters<typeof Illustration>[0]["kind"]; v: number }> = [
  { title: "Date nights", href: "/ask?q=dinner%20for%202", art: "dinner", v: 0 },
  { title: "Big groups", href: "/ask?q=dinner%20for%2010", art: "grill", v: 0 },
  { title: "Sunday brunch", href: "/ask?q=brunch", art: "brunch", v: 0 },
  { title: "Live music", href: "/ask?q=live%20music%20tonight", art: "music", v: 1 },
  { title: "Rooftops", href: "/ask?q=rooftop", art: "rooftop", v: 0 },
  { title: "Business this month", href: "/explore?category=business", art: "expo", v: 0 },
];

export default async function HomePage() {
  const now = new Date();
  const api = serverApi(300);
  const [tonight, week, places] = await Promise.all([
    orUnavailable(api.call("listEvents", { query: { ...windowRange("tonight", now, { includeStarted: true }), limit: 8 } }), { events: [] }),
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
        <span className="c-hero-moon" aria-hidden><Mark size={360} disc="#C7B4FF" discOpacity={0.18} label={null} /></span>
        <div className="c-wrap c-hero-in">
          <p className="c-hero-over" style={{ margin: 0 }}>{dayLabel(now)} · {DEFAULT_CITY.name}</p>
          <h1 id="hero-h">What&apos;s on tonight?</h1>
          <p className="c-hero-sub" style={{ marginBottom: 0 }}>Places and events across Nairobi, each with its source. Decide with your crew, no app needed.</p>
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

        <Section id="collections" title="Collections for every occasion">
          <div className="c-collections">
            {COLLECTIONS.map((c) => (
              <Link key={c.title} href={c.href} className="c-collection" prefetch={false}>
                <Illustration kind={c.art} variant={c.v} />
                <span className="c-collection-label">{c.title}</span>
              </Link>
            ))}
          </div>
        </Section>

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
