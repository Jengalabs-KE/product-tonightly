// pu1 (U1 `trending` and its states): the trending feed on the full data. Counts are rounded down and
// name their sources; never who posted. Every rule comes from @tonightly/contracts (data-rules), so this
// file keeps no limit of its own.
import Link from "next/link";
import { Badge, EmptyState, Notice, Text } from "@tonightly/ui-web";
import { buildTrendFeed } from "@tonightly/contracts";
import { ButtonLink, ChipLink } from "@/src/consumer/components/links";
import { LinkWait } from "@/src/consumer/lib/LinkWait";
import "../explore/motion.css";
import { U1_AREAS } from "../_lib/u1/fixture";
import type { U1Data } from "../_lib/u1/load";
import { CardGrow } from "../explore/CardGrow";

const LIST = { listStyle: "none", padding: 0, margin: 0 } as const;

/** The address for an area; null is all of Nairobi. */
export const trendingHref = (area: string | null) => (area ? `/trending?area=${encodeURIComponent(area)}` : "/trending");
/** "Why it's trending" for one place. */
export const trendingWhyHref = (placeId: string) => `/trending/${encodeURIComponent(placeId)}`;

export function TrendingView({ data, area, now }: { data: U1Data; area: string | null; now: Date }) {
  const here = trendingHref(area);
  return (
    <div className="c-wrap" data-testid="trending-page">
      <div className="c-toolbar">
        <Link href="/">Back to Today</Link>
        <Text variant="title-1" as="h1">Trending in Nairobi</Text>
        <nav className="tn-chips" aria-label="Places or events">
          <ChipLink href="/trending" selected size="sm">Places</ChipLink>
          <ChipLink href="/u1/events" size="sm">Events</ChipLink>
        </nav>
        <nav className="tn-chips" aria-label="Area">
          <ChipLink href={trendingHref(null)} selected={area === null} size="sm">All Nairobi</ChipLink>
          {U1_AREAS.map((a) => <ChipLink key={a} href={trendingHref(a)} selected={area === a} size="sm">{a}</ChipLink>)}
        </nav>
      </div>
      <div style={{ marginTop: "1rem" }}>
        <Body data={data} area={area} now={now} here={here} />
      </div>
      <Text variant="caption" color="muted" as="p" style={{ marginTop: "1rem" }}>
        We count public posts that name a place. We keep the count, never who posted. <Link href="/sources">How we count</Link>
      </Text>
      <CardGrow />
    </div>
  );
}

function Body({ data, area, now, here }: { data: U1Data; area: string | null; now: Date; here: string }) {
  if (data.status !== "ready") {
    return (
      <section role="alert" data-state="trending-error">
        <Text variant="title-3" as="h2">Trending didn&apos;t load.</Text>
        <Text variant="body" color="text-2" as="p">Something went wrong on our side. Places and events still work.</Text>
        <div className="c-row" style={{ gap: "0.5rem", marginTop: "0.75rem" }}>
          <ButtonLink href={here} size="sm">Try again</ButtonLink>
          <ButtonLink href="/explore" size="sm" variant="secondary">Explore by area</ButtonLink>
        </div>
      </section>
    );
  }
  const feed = buildTrendFeed({ trends: data.trends, registry: data.registry, lastRunAt: data.lastRunAt, area, now, savedAt: data.savedAt });
  if (feed.state === "paused") {
    return (
      <section data-state="trending-paused">
        <Text variant="title-3" as="h2">Trends are paused.</Text>
        <Text variant="body" color="text-2" as="p">Trend counts are switched off for now. Places and events still show.</Text>
        <div style={{ marginTop: "0.75rem" }}><ButtonLink href="/explore" size="sm">See places instead</ButtonLink></div>
      </section>
    );
  }
  if (feed.state === "none") {
    return (
      <section data-state="trending-none">
        <EmptyState kind="no-results" title={feed.title} body={feed.body} />
        <div style={{ marginTop: "0.75rem" }}><ButtonLink href={trendingHref(null)} size="sm">Show all of Nairobi</ButtonLink></div>
      </section>
    );
  }
  return (
    <section data-state={feed.stale ? "trending-stale" : feed.pausedNote ? "trending-empty" : "trending"} aria-label="Trending places">
      {feed.staleLine ? (
        <Notice tone="warning" icon="clock">{feed.staleLine} <Link href={here}>Refresh</Link></Notice>
      ) : null}
      {feed.pausedNote ? <Notice tone="dusk">{feed.pausedNote}</Notice> : null}
      <Text variant="caption" color={feed.stale ? "warning" : "muted"} as="p" style={{ margin: "0.5rem 0" }}>{feed.headLine}</Text>
      {feed.rows.length ? (
        <ol style={LIST} className="tn-card">
          {feed.rows.map((r) => (
            <li key={r.placeId}>
              <Link href={trendingWhyHref(r.placeId)} className="c-rowlink">
                <Text variant="title-3" as="span" color="muted">{r.rank}</Text>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="label" as="span">{r.name}</Text>
                  <Text variant="caption" color="muted" as="p">{r.kind} · {r.area}</Text>
                  <Text variant="caption" as="p">{r.countLine} · {r.sourcesLine}</Text>
                </div>
                {r.badge ? <Badge tone={r.badge === "Rising" ? "success" : "new"}>{r.badge}</Badge> : null}
                <LinkWait />
              </Link>
            </li>
          ))}
        </ol>
      ) : null}
      {feed.fewerLine ? (
        <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.75rem" }}>
          {feed.fewerLine} <Link href="/explore">Explore by area</Link>
        </Text>
      ) : null}
    </section>
  );
}
