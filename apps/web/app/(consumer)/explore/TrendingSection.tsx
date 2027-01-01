// Trending now on the web Explore page: the list, or nothing. A block with nothing in it is not drawn (spec rule 5).
import Link from "next/link";
import { trendingHead } from "@tonightly/contracts";
import { Text } from "@tonightly/ui-web";
import { EventTile, PlaceTile } from "@/src/consumer/components/cards";
import { areaNameAt } from "@/src/consumer/lib/areas";
import { trendLine, type TrendingState } from "./trending";

export function TrendingSection({ data, only, hrefFor, now = new Date() }: { data: TrendingState; /** The other kind has nothing trending: no switch to it. */ only?: boolean; hrefFor: (kind: "event" | "place") => string; now?: Date }) {
  if (data.state === "off") return null;
  // An extra row on a page that has its places: one quiet line, not a box (spec rule 8).
  if (data.state === "error") return <p className="tn-text tn-t-caption tn-c-muted" role="status" data-testid="trending-failed" style={{ marginTop: "0.75rem" }}>We couldn&apos;t load what&apos;s trending. The places below are not touched by it. <Link className="c-inline-tap" href={hrefFor(data.kind)}>Try again</Link></p>;
  // Places are drawn only when somebody picked them on the switch.
  if (!data.items.length && data.kind === "event") return null;
  const kind = data.kind;
  const head = trendingHead(data.state === "ready" ? data.countedAt : null, now);
  return (
    <section aria-label="Trending now" data-testid="trending-now" style={{ marginTop: "1rem" }}>
      <div className="c-row-between">
        <Text variant="title-2" as="h2">{head.title}</Text>
        {only ? null : <nav className="c-view" aria-label="Trending">
          <Link href={hrefFor("event")} aria-current={kind === "event" ? "page" : undefined}>Events</Link>
          <Link href={hrefFor("place")} aria-current={kind === "place" ? "page" : undefined}>Places</Link>
        </nav>}
      </div>
      <Text variant="caption" color="muted" as="p">From real saves, plans and buzz in Nairobi, checked by our team.</Text>
      {head.line ? <Text variant="caption" color="muted" as="p" data-testid="trending-counted">{head.line}</Text> : null}
      <div style={{ marginTop: "0.75rem" }}>
        {data.items.length === 0 ? (
          <Text variant="body" color="text-2" as="p">No places are trending yet.</Text>
        ) : (
          <ol className="c-grid" style={{ listStyle: "none", padding: 0, margin: 0 }} data-testid={`trending-${kind}`}>
            {data.items.map((it) => (
              <li key={it.place?.id ?? it.event?.id} data-testid="trending-item">
                {it.place ? (
                  <PlaceTile place={it.place} area={areaNameAt(it.place.location)} why={trendLine(it)} />
                ) : it.event ? (
                  <>
                    <EventTile event={it.event} now={now} />
                    <Text variant="caption" color="muted" as="p">{trendLine(it)}</Text>
                  </>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
