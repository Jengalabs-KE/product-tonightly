// PF21 (U1 `trending`, `trending-why` and their states) on the phone. Every rule comes from
// buildTrendFeed and buildTrendWhy in @tonightly/contracts; this file only draws them. Counts carry
// their source and time; never who posted.
import { buildTrendFeed, buildTrendWhy, roundDownCount } from "@tonightly/contracts";
import type { U1Data } from "@tonightly/contracts/u1-fixture";
import { View } from "react-native";
import { Art, Chip, ChipRow, ListGroup, ListRow, Notice, Segmented, Surface, Tag, Text, radius, space, useTheme } from "@/src/ui";
import { Gutter, Say, artFor } from "./parts";
import { u1Fixture } from "./fixture";

const ART = 48;
const BAR = 80;
const HOW = "We count public posts that name a place. We keep the count, never who posted.";

export type TrendingViewProps = {
  data: U1Data;
  area: string | null;
  now: Date;
  onArea: (area: string | null) => void;
  onOpen: (placeId: string) => void;
  onEvents: () => void;
  onExplore: () => void;
  onSources: () => void;
  onReload: () => void;
};

export function TrendingView({ data, area, now, onArea, onOpen, onEvents, onExplore, onSources, onReload }: TrendingViewProps) {
  return (
    <View style={{ gap: space[4] }}>
      <Gutter>
        <Segmented label="Places or events" value="places" onChange={(v) => v === "events" && onEvents()} options={[{ value: "places", label: "Places" }, { value: "events", label: "Events" }]} />
      </Gutter>
      <ChipRow scroll label="Area">
        <Chip selected={area === null} onPress={() => onArea(null)}>All Nairobi</Chip>
        {(u1Fixture()?.U1_AREAS ?? []).map((a) => <Chip key={a} selected={area === a} onPress={() => onArea(a)}>{a}</Chip>)}
      </ChipRow>
      <Feed data={data} area={area} now={now} onArea={onArea} onOpen={onOpen} onExplore={onExplore} onReload={onReload} />
      <Gutter>
        <Text variant="footnote" color="text-muted">{HOW}</Text>
        <Chip onPress={onSources}>How we count</Chip>
      </Gutter>
    </View>
  );
}

function Feed({ data, area, now, onArea, onOpen, onExplore, onReload }: Pick<TrendingViewProps, "data" | "area" | "now" | "onArea" | "onOpen" | "onExplore" | "onReload">) {
  if (data.status !== "ready") {
    return <Say alert testID="trending-error" title="Trending didn't load." body="Something went wrong on our side. Places and events still work." action="Try again" onAction={onReload} second="Explore by area" onSecond={onExplore} />;
  }
  const feed = buildTrendFeed({ trends: data.trends, registry: data.registry, lastRunAt: data.lastRunAt, area, now, savedAt: data.savedAt });
  if (feed.state === "paused") {
    return <Say testID="trending-paused" title="Trends are paused." body="Trend counts are switched off for now. Places and events still show." action="See places instead" onAction={onExplore} />;
  }
  if (feed.state === "none") {
    return <Say testID="trending-none" title={feed.title} body={feed.body} action="Show all of Nairobi" onAction={() => onArea(null)} />;
  }
  return (
    <View testID={data.savedAt ? "trending-offline" : feed.stale ? "trending-stale" : feed.pausedNote ? "trending-empty" : "trending"} style={{ gap: space[3] }}>
      {feed.staleLine ? (
        <Gutter>
          <Notice tone="warning" icon="clock">{feed.staleLine}</Notice>
          <Chip onPress={onReload}>Refresh</Chip>
        </Gutter>
      ) : null}
      {feed.pausedNote ? <Gutter><Notice tone="info">{feed.pausedNote}</Notice></Gutter> : null}
      <Gutter><Text variant="footnote" color={feed.stale ? "warning" : "text-muted"}>{feed.headLine}</Text></Gutter>
      {feed.rows.length ? (
        <ListGroup lead>
          {feed.rows.map((r) => (
            <ListRow key={r.placeId} testID={`trend-${r.placeId}`} title={r.name} subtitle={`${r.kind} · ${r.area}\n${r.countLine} · ${r.sourcesLine}`}
              lead={<View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}><Text variant="headline" color="text-muted">{String(r.rank)}</Text><Art name={artFor(r.kind)} width={ART} height={ART} radius={radius.md} /></View>}
              accessory={r.badge ? <Tag kind={r.badge === "New" ? "new" : "pri"}>{r.badge}</Tag> : "chevron"} onPress={() => onOpen(r.placeId)} />
          ))}
        </ListGroup>
      ) : null}
      {feed.fewerLine ? (
        <Gutter>
          <Text variant="footnote" color="text-muted">{feed.fewerLine}</Text>
          <Chip onPress={onExplore}>Explore by area</Chip>
        </Gutter>
      ) : null}
    </View>
  );
}

export type TrendWhyViewProps = {
  data: U1Data;
  placeId: string;
  now: Date;
  onPlace: (placeId: string) => void;
  onTrending: () => void;
  onExplore: () => void;
  onReload: () => void;
};

export function TrendWhyView({ data, placeId, now, onPlace, onTrending, onExplore, onReload }: TrendWhyViewProps) {
  const c = useTheme().colors;
  if (data.status !== "ready") {
    return <Say alert testID="why-error" title="These counts didn't load." body="Something went wrong on our side. Places and events still work." action="Try again" onAction={onReload} />;
  }
  const v = buildTrendWhy({ trends: data.trends, registry: data.registry, lastRunAt: data.lastRunAt, placeId, now, savedAt: data.savedAt });
  if (v.state === "paused") {
    return <Say testID="why-paused" title="Trends are paused." body="Trend counts are switched off for now. Places and events still show." action="See places instead" onAction={onExplore} />;
  }
  if (v.state === "missing") {
    return <Say testID="why-missing" title={v.title} body={v.name ? `${v.name}. ${v.body}` : v.body} action="See what is trending" onAction={onTrending} />;
  }
  const top = Math.max(1, ...v.daily.map((d) => d.count));
  return (
    <View testID={v.stale ? "why-stale" : "trending-why"} style={{ gap: space[4] }}>
      {v.staleLine ? (
        <Gutter>
          <Notice tone="warning" icon="clock">{v.staleLine}</Notice>
          <Chip onPress={onReload}>Refresh</Chip>
        </Gutter>
      ) : null}
      {v.pausedNote ? <Gutter><Notice tone="info">{v.pausedNote}</Notice></Gutter> : null}
      <ListGroup lead>
        <ListRow testID="why-place" title={v.name} subtitle={v.kindLine} accessory="chevron" onPress={() => onPlace(v.placeId)} />
      </ListGroup>
      <ListGroup header="Posts this week" footer={v.checkedLine}>
        {v.rows.map((r) => <ListRow key={r.source} title={r.label} value={r.count} />)}
      </ListGroup>
      <Gutter>
        <Surface style={{ padding: space[4], gap: space[2] }}>
          <Text variant="headline" heading>Public posts by day</Text>
          <View accessible role="img" aria-label={v.chartLabel} testID="why-chart" style={{ flexDirection: "row", alignItems: "flex-end", gap: space[2] }}>
            {v.daily.map((d, i) => (
              <View key={i} style={{ flex: 1, alignItems: "center", justifyContent: "flex-end", gap: space[1] }}>
                <View testID={`why-bar-${roundDownCount(d.count)}`} style={{ alignSelf: "stretch", height: Math.round((d.count / top) * BAR), borderRadius: radius.md, backgroundColor: c.primary }} />
                <Text variant="caption" color="text-muted">{d.label}</Text>
              </View>
            ))}
          </View>
        </Surface>
        <Text variant="footnote" color="text-muted">{HOW}</Text>
      </Gutter>
    </View>
  );
}
