// PF21 (U1 `events`, `events-empty`, `events-stale`, `events-source-off`, `events-error`, `event` and the
// offline list) on the phone. The rules are buildEventsList's and buildEventView's.
import { EVENT_CHIPS, buildEventView, buildEventsList, type EventChip } from "@tonightly/contracts";
import type { U1Data } from "@tonightly/contracts/u1-fixture";
import { View } from "react-native";
import { Art, Button, Chip, ChipRow, ListGroup, ListRow, Notice, Segmented, Tag, Text, space } from "@/src/ui";
import { Gutter, Say } from "./parts";

export const eventChipOf = (v: unknown): EventChip => (typeof v === "string" && Object.hasOwn(EVENT_CHIPS, v) ? (v as EventChip) : "next14");

export type EventsViewProps = {
  data: U1Data;
  chip: EventChip;
  now: Date;
  onChip: (chip: EventChip) => void;
  onOpen: (eventId: string) => void;
  onPlaces: () => void;
  onSources: () => void;
  onReload: () => void;
};

export function EventsView({ data, chip, now, onChip, onOpen, onPlaces, onSources, onReload }: EventsViewProps) {
  return (
    <View style={{ gap: space[4] }}>
      <Gutter>
        <Segmented label="Places or events" value="events" onChange={(v) => v === "places" && onPlaces()} options={[{ value: "places", label: "Places" }, { value: "events", label: "Events" }]} />
      </Gutter>
      <ChipRow scroll label="Which events">
        {(Object.keys(EVENT_CHIPS) as EventChip[]).map((c) => <Chip key={c} selected={c === chip} onPress={() => onChip(c)}>{EVENT_CHIPS[c]}</Chip>)}
      </ChipRow>
      <List data={data} chip={chip} now={now} onChip={onChip} onOpen={onOpen} onSources={onSources} onReload={onReload} />
    </View>
  );
}

function List({ data, chip, now, onChip, onOpen, onSources, onReload }: Pick<EventsViewProps, "data" | "chip" | "now" | "onChip" | "onOpen" | "onSources" | "onReload">) {
  if (data.status !== "ready") {
    return <Say alert testID="events-error" title="Events didn't load. Check your connection, then try again." action="Try again" onAction={onReload} />;
  }
  const l = buildEventsList({ events: data.events, registry: data.registry, runFinishedAt: data.runFinishedAt, now, chip, savedAt: data.savedAt });
  if (l.state === "empty") {
    const next = l.action;
    return <Say testID="events-empty" title={l.title} body={l.body} action={next ? "See the next 14 days" : undefined} onAction={next ? () => onChip(next) : undefined} />;
  }
  const paused = l.state === "source-off" ? l.body : l.pausedNote;
  return (
    <View testID={l.state === "source-off" ? "events-source-off" : data.savedAt ? "events-offline" : l.staleLine ? "events-stale" : "events"} style={{ gap: space[3] }}>
      {paused ? (
        <Gutter>
          <Notice tone="info">{paused}</Notice>
          <Chip onPress={onSources}>Sources</Chip>
        </Gutter>
      ) : null}
      {l.staleLine ? <Gutter><Notice tone="warning" icon="clock">{l.staleLine}</Notice></Gutter> : null}
      <Gutter><Text variant="footnote" color={l.staleLine ? "warning" : "text-muted"}>{l.headLine}</Text></Gutter>
      {l.days.map((d) => (
        <ListGroup key={d.key} header={d.label}>
          {d.rows.map((r) => (
            <ListRow key={r.id} testID={`event-${r.id}`} title={r.name} subtitle={`${r.time} · ${r.venueName} · ${r.price} · ${r.source}`}
              accessory={r.tag ? <Tag kind="warning">{r.tag}</Tag> : "chevron"} onPress={() => onOpen(r.id)} />
          ))}
        </ListGroup>
      ))}
    </View>
  );
}

export function EventView({ data, eventId, now, onBack, onPlace, onPlan, onReload }: { data: U1Data; eventId: string; now: Date; onBack: () => void; onPlace: (placeId: string) => void; onPlan: () => void; onReload: () => void }) {
  if (data.status !== "ready") {
    return <Say alert testID="event-missing" title="This event didn't load." body="Check your connection, then try again." action="Try again" onAction={onReload} />;
  }
  const e = data.events.find((x) => x.id === eventId);
  const v = e ? buildEventView(e, data.registry, now, "start", data.savedAt ? undefined : data.runFinishedAt) : null;
  if (!v) return <Say testID="event-missing" title="This event isn't listed now." body="It may have started, or its source is paused." action="See what's on" onAction={onBack} />;
  const placeId = v.placeId;
  return (
    <View testID="event-u1" style={{ gap: space[4] }}>
      <Art name="live-music" height={200} radius={space[0]} />
      <Gutter>
        <Text variant="title-1" heading>{v.name}</Text>
        <Text variant="body" color="text-2">{v.when}</Text>
        {v.staleLine ? <Notice tone="warning" icon="clock">{v.staleLine}</Notice> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
          {v.tag ? <Tag kind="warning">{v.tag}</Tag> : null}
          <Tag>{v.checked}</Tag>
        </View>
        {/* Tickets links to the seller's page once the live route carries that link (PF22). */}
        <Button size="sm" onPress={onPlan}>Add to plan</Button>
      </Gutter>
      <ListGroup>
        <ListRow title="Price" value={v.price} />
        <ListRow title="Venue" value={v.venueName} accessory={placeId ? "chevron" : undefined} onPress={placeId ? () => onPlace(placeId) : undefined} />
        <ListRow title="Source" subtitle={v.source} />
      </ListGroup>
    </View>
  );
}
