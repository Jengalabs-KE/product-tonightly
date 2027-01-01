// Events: tonight, tomorrow, this weekend or the next seven days (screen 14 feeds), with category chips.
// Tonight, Tomorrow and This weekend mean what they mean everywhere: the shared windows in src/consumer/lib/windows.ts.
import type { Metadata } from "next";
import { EmptyState, Text } from "@tonightly/ui-web";
import { EventTile } from "@/src/consumer/components/cards";
import { ChipLink } from "@/src/consumer/components/links";
import { LoadError } from "@/src/consumer/components/LoadError";
import { categoryName } from "@/src/consumer/lib/format";
import { orUnavailable, serverApi, sharedServerApi } from "@/src/consumer/lib/server-api";
import { weekRange } from "@/src/consumer/lib/time";
import { browseRange, cityDay } from "@/src/consumer/lib/windows";
import { eventWheres } from "@/src/consumer/lib/venues";

// Read on every visit: a hidden listing is gone at once.
export const dynamic = "force-dynamic";

const WHEN = { tonight: "Tonight", tomorrow: "Tomorrow", weekend: "This weekend", week: "Next 7 days" } as const;
type When = keyof typeof WHEN;
const CATS = ["events", "food", "family", "culture", "wellness", "business", "drinks", "nightlife"];
/** Shown when asked for, not by default (founder, 23 Dec 2026). */
const BAR_NIGHTS = ["drinks", "nightlife"];
type SP = Record<string, string | string[] | undefined>;
const whenOf = (v: unknown): When => (typeof v === "string" && Object.hasOwn(WHEN, v) ? (v as When) : "tonight");

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const sp = await searchParams;
  const when = whenOf(sp.when);
  return { title: `Events in Nairobi ${WHEN[when].toLowerCase()}`, description: "Shows, markets, family days, gigs, talks and more in Nairobi, each with its source and when we last checked it.", alternates: { canonical: when === "tonight" ? "/events" : `/events?when=${when}` } };
}

export default async function EventsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const when = whenOf(sp.when);
  const category = typeof sp.category === "string" && CATS.includes(sp.category) ? sp.category : undefined;
  const now = new Date();
  // Tonight, Tomorrow and This weekend are the shared windows; "Next 7 days" is a plain span of listings, not a window.
  // A browse list sends no `from` at or before now: an event leaves it when it starts (ps25).
  const range = when === "week" ? weekRange(now) : when === "tomorrow" ? browseRange("day", now, { date: cityDay(now, 1) }) : browseRange(when, now);
  const { value, failed } = await orUnavailable(serverApi().call("listEvents", { query: { ...range, limit: 100 } }), { events: [] });
  const events = value.events.filter((e) => (category ? e.category === category : !BAR_NIGHTS.includes(e.category)));
  const wheres = await eventWheres(sharedServerApi(), events.slice(0, 24));
  const link = (w: When | undefined, c: string | undefined) => {
    const qs = new URLSearchParams();
    if (w && w !== "tonight") qs.set("when", w);
    if (c) qs.set("category", c);
    const s = qs.toString();
    return s ? `/events?${s}` : "/events";
  };
  return (
    <div className="c-wrap">
      <div className="c-toolbar">
        <Text variant="title-1" as="h1">Events {WHEN[when].toLowerCase()}</Text>
        <nav className="tn-chips tn-chips-scroll" aria-label="When">
          {(Object.keys(WHEN) as When[]).map((w) => <ChipLink key={w} href={link(w, category)} selected={w === when} size="sm">{WHEN[w]}</ChipLink>)}
        </nav>
        <nav className="tn-chips tn-chips-scroll" aria-label="Kind of event">
          <ChipLink href={link(when, undefined)} selected={!category} size="sm">All</ChipLink>
          {CATS.map((c) => <ChipLink key={c} href={link(when, c)} selected={category === c} size="sm">{categoryName(c)}</ChipLink>)}
        </nav>
      </div>
      <div style={{ marginTop: "1rem" }}>
        <h2 className="tn-sr">Events</h2>
        {failed ? (
          <LoadError what="the events" retry={link(when, category)} />
        ) : events.length ? (
          <div className="c-grid">{events.map((e) => <EventTile key={e.id} event={e} now={now} where={wheres.get(e.id)} />)}</div>
        ) : (
          <EmptyState kind="no-results" title="Nothing listed yet." body={when === "tonight" ? "Try this weekend, or explore places instead." : "Try another day or kind of event."} />
        )}
      </div>
    </div>
  );
}
