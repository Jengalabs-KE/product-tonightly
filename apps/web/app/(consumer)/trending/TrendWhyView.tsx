// PF21 (U1 `trending-why`): why one place is trending. Its counts by source, the time they were checked
// and the last seven days. Every rule comes from buildTrendWhy in @tonightly/contracts; no count shows
// without a live source and a check time, and never who posted.
import Link from "next/link";
import { Notice, Text } from "@tonightly/ui-web";
import { buildTrendWhy, roundDownCount } from "@tonightly/contracts";
import { ButtonLink } from "@/src/consumer/components/links";
import { LinkWait } from "@/src/consumer/lib/LinkWait";
import "../explore/motion.css";
import type { U1Data } from "../_lib/u1/load";
import { placeHref } from "../u1/PlaceDataView";
import { trendingWhyHref } from "./TrendingView";
import { CardGrow } from "../explore/CardGrow";

const LIST = { listStyle: "none", padding: 0, margin: 0 } as const;
const ROW = { padding: "0.6rem 1rem", gap: "1rem", flexWrap: "nowrap" } as const;
const BAR_PX = 80;

export function TrendWhyView({ data, placeId, now }: { data: U1Data; placeId: string; now: Date }) {
  return (
    <div className="c-wrap" data-testid="trending-why-page">
      <div className="c-toolbar">
        <Link href="/trending">Back to Trending</Link>
        <Text variant="title-1" as="h1">Why it&apos;s trending</Text>
      </div>
      <div style={{ marginTop: "1rem" }}><Body data={data} placeId={placeId} now={now} /></div>
      <CardGrow />
    </div>
  );
}

function Body({ data, placeId, now }: { data: U1Data; placeId: string; now: Date }) {
  if (data.status !== "ready") {
    return (
      <section role="alert" data-state="why-error">
        <Text variant="title-3" as="h2">These counts didn&apos;t load.</Text>
        <Text variant="body" color="text-2" as="p">Something went wrong on our side. Places and events still work.</Text>
        <div style={{ marginTop: "0.75rem" }}><ButtonLink href={trendingWhyHref(placeId)} size="sm">Try again</ButtonLink></div>
      </section>
    );
  }
  const v = buildTrendWhy({ trends: data.trends, registry: data.registry, lastRunAt: data.lastRunAt, placeId, now, savedAt: data.savedAt });
  if (v.state === "paused") {
    return (
      <section data-state="why-paused">
        <Text variant="title-3" as="h2">Trends are paused.</Text>
        <Text variant="body" color="text-2" as="p">Trend counts are switched off for now. Places and events still show.</Text>
        <div style={{ marginTop: "0.75rem" }}><ButtonLink href="/explore" size="sm">See places instead</ButtonLink></div>
      </section>
    );
  }
  if (v.state === "missing") {
    return (
      <section data-state="why-missing">
        {v.name ? <Text variant="title-3" as="h2">{v.name}</Text> : null}
        <Text variant="title-3" as={v.name ? "h3" : "h2"}>{v.title}</Text>
        <Text variant="body" color="text-2" as="p">{v.body}</Text>
        <div style={{ marginTop: "0.75rem" }}><ButtonLink href="/trending" size="sm">See what is trending</ButtonLink></div>
      </section>
    );
  }
  const top = Math.max(1, ...v.daily.map((d) => d.count));
  return (
    <section data-state={v.stale ? "why-stale" : "trending-why"} aria-label={v.name}>
      {v.staleLine ? <Notice tone="warning" icon="clock">{v.staleLine} <Link href={trendingWhyHref(placeId)}>Refresh</Link></Notice> : null}
      {v.pausedNote ? <Notice tone="dusk">{v.pausedNote}</Notice> : null}
      <Link href={placeHref(v.placeId)} className="tn-card c-rowlink c-grow-to" style={{ marginTop: "0.75rem" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text variant="label" as="span">{v.name}</Text>
          <Text variant="caption" color="muted" as="p">{v.kindLine}</Text>
        </div>
        <LinkWait />
      </Link>
      <Text variant="title-3" as="h2" style={{ marginTop: "1.25rem" }}>Posts this week</Text>
      <ul style={{ ...LIST, marginTop: "0.5rem" }} className="tn-card">
        {v.rows.map((r) => (
          <li key={r.source} className="c-row-between" style={ROW}>
            <Text as="span">{r.label}</Text>
            <Text variant="label" as="span">{r.count}</Text>
          </li>
        ))}
      </ul>
      <Text variant="caption" color={v.stale ? "warning" : "muted"} as="p" style={{ marginTop: "0.4rem" }}>{v.checkedLine}</Text>
      <div className="tn-card" style={{ padding: "0.75rem 1rem", marginTop: "1rem" }}>
        <Text variant="label" as="h2">Public posts by day</Text>
        <div role="img" aria-label={v.chartLabel} style={{ display: "flex", alignItems: "flex-end", gap: "0.5rem", marginTop: "0.5rem" }}>
          {v.daily.map((d, i) => (
            <div key={i} title={`${d.label}: ${roundDownCount(d.count)}`} style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: "0.25rem" }}>
              <div style={{ width: "100%", height: Math.round((d.count / top) * BAR_PX), borderRadius: 6, background: "var(--primary-fill, var(--primary))" }} />
              <Text variant="caption" color="muted" as="span">{d.label}</Text>
            </div>
          ))}
        </div>
      </div>
      <Text variant="caption" color="muted" as="p" style={{ marginTop: "1rem" }}>
        We count public posts that name a place. We keep the count, never who posted. <Link href="/sources">How we count</Link>
      </Text>
    </section>
  );
}
