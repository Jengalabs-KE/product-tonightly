// Trending now on the web Explore page: loading (Suspense fallback), error, empty and the list.
import Link from "next/link";
import { trendingHead } from "@tonightly/contracts";
import { EmptyState, Notice, Text } from "@tonightly/ui-web";
import { EventTile, PlaceTile } from "@/src/consumer/components/cards";
import { areaNameAt } from "@/src/consumer/lib/areas";
import { trendLine, type TrendingState } from "./trending";

export function TrendingLoading() {
  return (
    <section aria-label="Trending now" aria-busy="true" data-testid="trending-loading" style={{ marginTop: "1rem" }}>
      <Text variant="title-2" as="h2">Trending now</Text>
      <Text variant="caption" color="muted" as="p">Loading Trending now…</Text>
    </section>
  );
}

export function TrendingSection({ data, hrefFor, now = new Date() }: { data: TrendingState; hrefFor: (kind: "event" | "place") => string; now?: Date }) {
  if (data.state === "off") return null;
  const kind = data.kind;
  const head = trendingHead(data.state === "ready" ? data.countedAt : null, now);
  return (
    <section aria-label="Trending now" data-testid="trending-now" style={{ marginTop: "1rem" }}>
      <div className="c-row-between">
        <Text variant="title-2" as="h2">{head.title}</Text>
        <nav className="c-view" aria-label="Trending">
          <Link href={hrefFor("event")} aria-current={kind === "event" ? "page" : undefined}>Events</Link>
          <Link href={hrefFor("place")} aria-current={kind === "place" ? "page" : undefined}>Places</Link>
        </nav>
      </div>
      <Text variant="caption" color="muted" as="p">From real saves, plans and buzz in Nairobi, checked by our team.</Text>
      {head.line ? <Text variant="caption" color="muted" as="p" data-testid="trending-counted">{head.line}</Text> : null}
      <div style={{ marginTop: "0.75rem" }}>
        {data.state === "error" ? (
          <Notice tone="warning">We can&apos;t load what&apos;s trending right now. Try again in a moment.</Notice>
        ) : data.items.length === 0 ? (
          <EmptyState kind="quiet-feed" title={kind === "event" ? "No events are trending yet." : "No places are trending yet."}
            body="When people here start saving, planning and talking about somewhere, it shows up here. We never fill this with made-up picks." />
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
