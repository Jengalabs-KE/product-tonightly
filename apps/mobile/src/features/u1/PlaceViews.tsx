// PF21 (U1 `place`, `place-sources`, `place-photos`, `place-bare`, `place-stale`, `place-error`) on the
// phone. Every rule (checked, stale, usually open, credits, paused sources, missing facts) comes from
// buildPlaceView in @tonightly/contracts. No review text: the place record has no room for it.
import { buildEventView, buildPlaceView, type PlaceRecord } from "@tonightly/contracts";
import type { U1Data } from "@tonightly/contracts/u1-fixture";
import type { ReactNode } from "react";
import { View } from "react-native";
import { LowDataBanner, LowDataPhoto } from "@/src/features/settings/LowDataParts";
import { Art, Button, ListGroup, ListRow, Notice, Photo, Stars, Surface, Tag, Text, radius, space } from "@/src/ui";
import { Gutter, Say, artFor } from "./parts";

const HERO = 340;
type Ready = Extract<U1Data, { status: "ready" }>;

/** The page is not saved on the phone, so with no internet (saved lists only) it is the error state too. */
function find(data: U1Data, placeId: string): { data: Ready; place: PlaceRecord } | null {
  if (data.status !== "ready" || data.savedAt) return null;
  const place = data.places.find((p) => p.id === placeId);
  return place ? { data, place } : null;
}

export function PlaceError({ name, onReload, onBack }: { name: string | null; onReload: () => void; onBack: () => void }) {
  return (
    <Say alert testID="place-error" title={name ? `${name} didn't load.` : "This place didn't load."}
      body="You may be offline, or something went wrong on our side. The page isn't saved on this phone yet."
      action="Try again" onAction={onReload} second="Back to the list" onSecond={onBack} />
  );
}

export type PlaceViewProps = {
  data: U1Data;
  placeId: string;
  now: Date;
  lowData: boolean;
  onReload: () => void;
  onBack: () => void;
  onPhotos: () => void;
  onSources: () => void;
  onEvent: (eventId: string) => void;
  onPlan: () => void;
  onAsk: () => void;
  onDirections: (place: PlaceRecord) => void;
  onLowData: () => void;
  /** The decision 50 "Tell me if a table frees up" row (needs the session). */
  alert: ReactNode;
  /** The name the list already showed, for the error state. */
  knownName?: string | null;
};

export function PlaceView(p: PlaceViewProps) {
  const hit = find(p.data, p.placeId);
  if (!hit) return <PlaceError name={p.knownName ?? null} onReload={p.onReload} onBack={p.onBack} />;
  const { place, data } = hit;
  const v = buildPlaceView(place, data.registry, p.now, { offline: false, events: data.events });
  const events = v.eventIds.flatMap((id) => {
    const e = data.events.find((x) => x.id === id);
    const view = e ? buildEventView(e, data.registry, p.now) : null;
    return e && view ? [{ id: e.id, view }] : [];
  });
  return (
    <View testID={v.checked.stale ? "place-stale" : v.bareNote ? "place-bare" : "place"} style={{ gap: space[4] }}>
      {v.hero.kind === "photo" ? (
        <View>
          <LowDataPhoto lowData={p.lowData} height={HERO} radius={space[0]} uri={v.hero.url} credit={v.hero.credit} alt={v.hero.alt} />
          <Gutter><Button kind="plain" size="sm" label={`See all photos, ${v.hero.count}`} onPress={p.onPhotos}>{v.hero.count}</Button></Gutter>
        </View>
      ) : (
        <Art name={artFor(v.kindLine)} height={HERO} radius={space[0]} label={v.hero.tag} topLeft={<Tag kind="glass">{v.hero.tag}</Tag>} />
      )}
      <Gutter>
        {p.lowData ? <LowDataBanner onChange={p.onLowData} /> : null}
        <Text variant="title-1" heading>{v.name}</Text>
        <Text variant="body" color="text-2">{v.kindLine}</Text>
        {v.openLine ? <Text variant="headline">{v.openLine}</Text> : null}
        <View style={{ alignSelf: "flex-start" }}><Tag kind={v.checked.stale ? "warning" : "neutral"}>{v.checked.text}</Tag></View>
        {v.staleBanner ? <Notice tone="warning" icon="clock">{v.staleBanner}</Notice> : null}
        {v.bareNote ? <Notice tone="info">{v.bareNote}</Notice> : null}
        {v.rating ? (
          <Surface style={{ padding: space[4], gap: space[1] }} testID="place-rating">
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
              <Stars value={Number(v.rating.value)} />
              <Text variant="title-3">{v.rating.value}</Text>
              <Text variant="footnote" color="text-muted">{v.rating.count}</Text>
            </View>
            <Text variant="caption" color="text-muted">{v.rating.credit}</Text>
          </Surface>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
          {v.actions.map((a) =>
            a === "Add to plan" ? <Button key={a} size="sm" onPress={p.onPlan}>{a}</Button>
            : <Button key={a} size="sm" kind="tinted" onPress={a === "Directions" ? () => p.onDirections(place) : p.onAsk}>{a}</Button>,
          )}
        </View>
        {v.tableAlert ? p.alert : null}
      </Gutter>

      {v.hours ? (
        <ListGroup header="Hours" footer={v.hours.foot}>
          {v.hours.rows.map((r) => <ListRow key={r.day} title={r.today ? `${r.day} (today)` : r.day} value={r.range} />)}
        </ListGroup>
      ) : null}
      {v.menu ? (
        <ListGroup header="Menu and prices" footer={`${v.menu.foot}. ${v.menu.note}.`}>
          {[...v.menu.items.map((i) => <ListRow key={i.item} title={i.item} value={i.price} />), ...(v.menu.avg ? [<ListRow key="avg" title={v.menu.avg} />] : [])]}
        </ListGroup>
      ) : null}
      {events.length ? (
        <ListGroup header="What's on here">
          {events.map((e) => <ListRow key={e.id} title={e.view.name} subtitle={`${e.view.when} · ${e.view.price}`} accessory="chevron" onPress={() => p.onEvent(e.id)} />)}
        </ListGroup>
      ) : null}
      <ListGroup header="About this page">
        <ListRow title="Where this comes from" accessory="chevron" onPress={p.onSources} />
        <ListRow title="Something wrong?" accessory="chevron" onPress={p.onSources} />
      </ListGroup>
    </View>
  );
}

export function PlaceSourcesView({ data, placeId, now, onReload, onBack, onAllSources }: { data: U1Data; placeId: string; now: Date; onReload: () => void; onBack: () => void; onAllSources: () => void }) {
  const hit = find(data, placeId);
  if (!hit) return <PlaceError name={null} onReload={onReload} onBack={onBack} />;
  const v = buildPlaceView(hit.place, hit.data.registry, now, { offline: false });
  return (
    <View testID="place-sources" style={{ gap: space[4] }}>
      <ListGroup header={v.name} footer="A venue can ask us to fix or remove its data; we act within 24 hours.">
        {v.facts.map((f) => <ListRow key={f.field} title={f.label} subtitle={f.missing ? `— ${f.line}` : f.line} />)}
      </ListGroup>
      <ListGroup>
        <ListRow title="All our sources" accessory="chevron" onPress={onAllSources} />
      </ListGroup>
    </View>
  );
}

export function PlacePhotosView({ data, placeId, now, lowData, onReload, onBack }: { data: U1Data; placeId: string; now: Date; lowData: boolean; onReload: () => void; onBack: () => void }) {
  const hit = find(data, placeId);
  if (!hit) return <PlaceError name={null} onReload={onReload} onBack={onBack} />;
  const v = buildPlaceView(hit.place, hit.data.registry, now, { offline: false });
  return (
    <View testID="place-photos" style={{ gap: space[4] }}>
      <Gutter><Text variant="title-2" heading>{`Photos of ${v.name}`}</Text></Gutter>
      {v.photos.length ? v.photos.map((ph) => (lowData ? (
        <LowDataPhoto key={ph.url} lowData height={HERO / 2} uri={ph.url} credit={ph.credit} alt={ph.alt} />
      ) : (
        <Gutter key={ph.url}>
          <Photo height={HERO / 2} radius={radius.lg} uri={ph.url} alt={ph.alt} />
          <Text variant="caption" color="text-muted">{ph.credit}</Text>
        </Gutter>
      ))) : <Gutter><Text variant="body" color="text-2">No photos yet.</Text></Gutter>}
    </View>
  );
}
