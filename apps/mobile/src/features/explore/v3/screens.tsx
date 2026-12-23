// The Explore screens of pb3b on the v3 kit (phone). Presentational: data and the clock come in as props, every tap is a plain callback.
import { QUICK_CHIPS, VIBE_CHIPS, countLabel, eventWhen, liveEvents, rowLines, type AreaCount, type ExploreArea as AreaInfo, type ExplorePlace, type SavedPlace, searchExplore } from "@tonightly/contracts";
import {
  ArtCard, Button, Callout, Chip, ChipRow, GlassButton, IconTile, LargeTitleHeader, ListGroup, ListRow, NavBar, Pressable, SearchField, Skeleton, Text, tokens, typeStyle, useTheme,
  Art, MatchScore,
} from "@tonightly/ui-native/v2";
import { useState } from "react";
import { C_LOC } from "@/src/shell/consents";
import { ScrollView, TextInput, View, useWindowDimensions } from "react-native";
import { CardPhoto, useCardPhoto } from "../components/CardPhoto";
import { AreaChips, Foot, MapCanvas, Page, PlaceRow, PlaceStatus, RemovableChip, SavedRow, artFor, pointerFor } from "./parts";

const { space } = tokens;
const pad = tokens.space.gutter;
type SearchData = ReturnType<typeof searchExplore>;

const MAP_CHIPS = ["Open now", "Tonight", "Live music", "Rooftop"] as const;
const mapButton = (onMap?: () => void) => <GlassButton size={36} icon="map-trifold" label="Map" onPress={onMap} />;

/* 1. the home */
type Shelf = { id: string; title: string; items: ReadonlyArray<{ placeId: string; tag?: string; reason: string }> };
export function ExploreHome({ areas, chosenArea, shelves = [], places = [], now, onMap, onSearch, onChip, onArea, onPlace, onEvent }: {
  areas: readonly AreaInfo[]; chosenArea: string; shelves?: readonly Shelf[]; places?: readonly ExplorePlace[]; now?: Date;
  onMap?: () => void; onSearch?: () => void; onChip?: (c: string) => void; onArea?: (a: string) => void; onPlace?: (id: string) => void; onEvent?: (id: string) => void;
}) {
  const w = useWindowDimensions().width - 2 * pad;
  const chosen = areas.find((a) => a.name === chosenArea);
  return (
    <Page testID="explore-home">
      <LargeTitleHeader title="Explore" right={mapButton(onMap)} />
      <View style={{ paddingHorizontal: pad }}><SearchField placeholder="Places, food, events, areas" onPress={onSearch} /></View>
      <ChipRow scroll label="Quick filters">{QUICK_CHIPS.map((q) => <Chip key={q} size="sm" onPress={() => onChip?.(q)}>{q}</Chip>)}</ChipRow>
      <ChipRow scroll label="Vibes">{VIBE_CHIPS.map((v) => <Chip key={v} size="sm" onPress={() => onChip?.(v)}>{v}</Chip>)}</ChipRow>
      <View style={{ paddingHorizontal: pad }}>
        <ArtCard title="Open map" meta="Westlands, Kilimani, Karen and more" art="matatu-art" width={w} artHeight={120} onPress={onMap}
          tag={chosen ? `${countLabel(chosen.openNow)} open in ${chosen.name}` : undefined} />
      </View>
      <Text variant="title-3" style={{ paddingHorizontal: pad }}>By area</Text>
      <View style={{ paddingHorizontal: pad, gap: space[4] }}>
        {areas.map((a) => (
          <ArtCard key={a.id} title={a.name} meta={`${countLabel(a.places)} places · ${countLabel(a.openNow)} open now`} reason={{ rest: a.goodFor }}
            art={artFor(a.art)} width={w} artHeight={96} onPress={() => onArea?.(a.name)} />
        ))}
      </View>
      {shelves.map((sh) => (
        <View key={sh.id} testID={`shelf-${sh.id}`} accessibilityLabel={sh.title} style={{ gap: space[2] }}>
          <Text variant="title-3" style={{ paddingHorizontal: pad }}>{sh.title}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space[3], paddingHorizontal: pad }}>
            {sh.items.flatMap((it) => {
              const p = places.find((x) => x.id === it.placeId);
              if (!p) return [];
              const r = rowLines(p, now ?? new Date(), false);
              return [<ArtCard key={p.id} title={p.name} meta={`${r.meta} · ${r.checked}`} art={artFor(p.kind)} match={p.match} reason={{ lead: it.reason }} tag={it.tag} onPress={() => onPlace?.(p.id)} />];
            })}
            {/* T25: events that have not started yet, after the places */}
            {sh.id === "trending" || sh.id === "weekend" ? liveEvents(now ?? new Date(), sh.id).map((e) => {
              const p = places.find((x) => x.id === e.placeId);
              return <ArtCard key={e.id} title={e.title} meta={`${eventWhen(e, now ?? new Date())}${p ? ` · ${p.name}` : ""}`} art={artFor(p?.kind ?? "")} tag="Event" onPress={() => onEvent?.(e.id)} />;
            }) : null}
          </ScrollView>
        </View>
      ))}
      <Foot>Counts are rounded down. Places refresh every week.</Foot>
    </Page>
  );
}

/* 2. filtered */
export function ExploreFiltered({ chips, rows, total, now, located, lowData, onBack, onReset, onMap, onPlace }: {
  chips: readonly string[]; rows: readonly ExplorePlace[]; total?: number; now: Date; located: boolean; lowData?: boolean;
  onBack?: () => void; onReset?: () => void; onMap?: () => void; onPlace?: (id: string) => void;
}) {
  return (
    <Page testID="explore-filtered">
      <NavBar title={chips.join(" · ")} onBack={onBack} right={<Button kind="plain" size="sm" onPress={onReset}>Reset</Button>} />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: pad }}>
        <Text variant="footnote" color="text-muted">{`${countLabel(total ?? rows.length)} places · best match first`}</Text>
        <Button kind="plain" size="sm" icon="map-trifold" onPress={onMap}>Map</Button>
      </View>
      {rows.map((p) => <PlaceRow key={p.id} place={p} now={now} located={located} noPhoto={lowData} onPress={onPlace} />)}
    </Page>
  );
}

/* 3. one area (also the stale-row and located variants: they are data, not layout) */
export function ExploreArea({ area, areaChips, rows, openNow, now, located, lowData, onBack, onMap, onArea, onPlace, onSources }: {
  area: string; areaChips: readonly string[]; rows: readonly ExplorePlace[]; openNow: number; now: Date; located: boolean; lowData?: boolean;
  onBack?: () => void; onMap?: () => void; onArea?: (a: string) => void; onPlace?: (id: string) => void; onSources?: () => void;
}) {
  return (
    <Page testID="explore-area">
      <NavBar title={area} onBack={onBack} right={mapButton(onMap)} />
      <AreaChips areas={areaChips} chosen={area} onArea={onArea} />
      <ChipRow scroll label="Quick filters"><Chip size="sm" selected>Open now</Chip></ChipRow>
      <View style={{ paddingHorizontal: pad }}>
        <Text variant="title-3">{`${countLabel(openNow)} open now`}</Text>
        <Text variant="footnote" color="text-muted">Best match first</Text>
      </View>
      {rows.map((p) => <PlaceRow key={p.id} place={p} now={now} located={located} noPhoto={lowData} onPress={onPlace} />)}
      <Foot>Checked this week: most places on 8 Dec.</Foot>
      {onSources ? <View style={{ paddingHorizontal: space[2] }}><Button kind="plain" size="sm" onPress={onSources}>Sources</Button></View> : null}
    </Page>
  );
}

/* the bottom sheet that the map screens share */
function Sheet({ children }: { children: React.ReactNode }) {
  const c = useTheme().colors;
  return (
    <View style={{ backgroundColor: c["card-raised"], borderTopLeftRadius: tokens.radius.lg, borderTopRightRadius: tokens.radius.lg, paddingBottom: space[4], gap: space[2] }}>
      <View aria-hidden style={{ alignSelf: "center", width: 36, height: 5, borderRadius: tokens.radius.pill, marginTop: space[2], backgroundColor: c["control-edge"] }} />
      {children}
    </View>
  );
}

/** Low data: the map does not draw until a tap. Lists and dates still show. */
function MapGate({ lowData, children }: { lowData?: boolean; children: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  if (!lowData || shown) return <>{children}</>;
  return (
    <View testID="map-wait" style={{ paddingHorizontal: pad, paddingTop: 120 }}>
      <Callout tone="info" icon="info" action="Show map" onAction={() => setShown(true)}>Low data is on. The map loads when you tap it.</Callout>
    </View>
  );
}

/* 4. the map */
export function ExploreMap({ pins, openNow, firstRow, now, located, lowData, chips = [], onChip, onBack, onList, onPin, onLocate }: {
  pins: Array<{ id: string; label: string; kind?: "place" | "event" }>; openNow: number; firstRow: ExplorePlace; now: Date; located: boolean; lowData?: boolean; chips?: readonly string[];
  onChip?: (chip: string) => void; onBack?: () => void; onList?: () => void; onPin?: (id: string) => void; onLocate?: () => void;
}) {
  const c = useTheme().colors;
  return (
    <View testID="explore-map" style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ position: "absolute", zIndex: 1, left: 0, right: 0, top: 0, gap: space[2], paddingTop: space[2] }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], paddingHorizontal: space[2] }}>
          <GlassButton size={36} icon="caret-left" label="Back" onPress={onBack} />
          <View style={{ flex: 1 }}><SearchField placeholder="Search the map" /></View>
        </View>
        <ChipRow scroll label="Map filters">{MAP_CHIPS.map((m) => <Chip key={m} size="sm" selected={chips.includes(m)} onPress={() => onChip?.(m)}>{m}</Chip>)}</ChipRow>
      </View>
      <MapGate lowData={lowData}><MapCanvas pins={pins} height={420} onPin={onPin} /></MapGate>
      <View style={{ position: "absolute", right: space[2], top: 120, gap: space[2], zIndex: 1 }}>
        <GlassButton size={36} icon="navigation-arrow" label="Locate me" onPress={onLocate} />
      </View>
      <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: space[2], paddingVertical: space[1] }}>© OpenStreetMap contributors</Text>
      <Sheet>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: pad }}>
          <Text variant="headline">{`${countLabel(openNow)} places open now`}</Text>
          <Button kind="plain" size="sm" onPress={onList}>List</Button>
        </View>
        <PlaceRow place={firstRow} now={now} located={located} onPress={onPin} />
      </Sheet>
    </View>
  );
}

/* 5. a tapped pin: the card rises */
export function ExploreMapPin({ place, now, located, lowData, onBack, onOpen }: { place: ExplorePlace; now: Date; located: boolean; lowData?: boolean; onBack?: () => void; onOpen?: (id: string) => void }) {
  const l = rowLines(place, now, located);
  const photo = useCardPhoto("place", place.id);
  return (
    <View testID="explore-map-pin" style={{ flex: 1 }}>
      <NavBar onBack={onBack} />
      <MapGate lowData={lowData}><MapCanvas pins={[{ id: place.id, label: place.name }]} selected={place.id} height={360} decorative /></MapGate>
      <Pressable role="button" feedback="dim" aria-label={[place.name, l.meta, l.status.text, l.checked].join(", ")} onPress={() => onOpen?.(place.id)} onPressIn={photo.claim} style={{ padding: pad, gap: space[2] }}>
        <CardPhoto photo={photo}><Art name={artFor(place.kind)} height={120} topRight={<MatchScore value={place.match} />} /></CardPhoto>
        <Text variant="headline" lines={1}>{place.name}</Text>
        <Text variant="footnote" color="text-muted" lines={1}>{l.meta}</Text>
        <PlaceStatus place={place} now={now} />
      </Pressable>
    </View>
  );
}

/* 6. empty */
export function ExploreEmpty({ area, chips, areas, words, onBack, onDropChip, onShowArea, onOpenMap }: {
  area: string; chips: readonly string[]; areas: readonly AreaCount[]; words?: string | null;
  onBack?: () => void; onDropChip?: (chip: string) => void; onShowArea?: (a: string) => void; onOpenMap?: () => void;
}) {
  const open = chips.includes("Open now");
  const others = chips.filter((x) => x !== "Open now").map((x) => x.toLowerCase());
  const title = `Nothing ${open ? "open " : ""}${others.length ? `with ${others.join(" and ")} ` : ""}in ${area}${open ? " now" : ""}`;
  const pointer = pointerFor(areas, area, words);
  const drop = open ? "Open now" : chips[0];
  return (
    <Page testID="explore-empty">
      <NavBar title={area} onBack={onBack} />
      <ChipRow scroll label="Filters">{chips.map((x) => <Chip key={x} size="sm" selected>{x}</Chip>)}</ChipRow>
      <View style={{ alignItems: "center", paddingHorizontal: space[6], gap: space[2] }}>
        <Art name="empty-search" width={200} height={160} label={null} />
        <Text variant="title-3" style={{ textAlign: "center" }}>{title}</Text>
        {pointer ? <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{pointer.text}</Text> : null}
        {drop ? <Button kind="tinted" onPress={() => onDropChip?.(drop)}>{`Drop "${drop}"`}</Button> : null}
        {pointer ? <Button kind="plain" onPress={() => onShowArea?.(pointer.area)}>{`Show ${pointer.area}`}</Button> : null}
        <Button kind="plain" onPress={onOpenMap}>See it on the map</Button>
      </View>
    </Page>
  );
}

/* 7. map empty */
export function ExploreMapEmpty({ area, areas, words, onBack, onShowArea }: { area: string; areas: readonly AreaCount[]; words?: string | null; onBack?: () => void; onShowArea?: (a: string) => void }) {
  const pointer = pointerFor(areas, area, words);
  return (
    <View testID="explore-map-empty" style={{ flex: 1 }}>
      <NavBar title="Map" onBack={onBack} />
      <MapCanvas pins={[]} height={420} />
      <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: space[2], paddingVertical: space[1] }}>© OpenStreetMap contributors</Text>
      <Sheet>
        <View style={{ paddingHorizontal: pad, gap: space[1] }}>
          <Text variant="headline">{`No pins in ${area}`}</Text>
          <Text variant="body" color="text-2">Nothing here matches your filters right now.</Text>
          {pointer ? <Button kind="tinted" onPress={() => onShowArea?.(pointer.area)}>{`Show ${pointer.area} on the map`}</Button> : null}
        </View>
      </Sheet>
    </View>
  );
}

/* 8. offline */
export function ExploreOffline({ saved, onMap, onPlace }: { saved: { area: string; savedAt: string; rows: readonly SavedPlace[] }; onMap?: () => void; onPlace?: (id: string) => void }) {
  return (
    <Page testID="explore-offline">
      <LargeTitleHeader title="Explore" right={mapButton(onMap)} />
      <View style={{ alignItems: "center", paddingHorizontal: space[6], gap: space[2] }}>
        <Art name="offline" width={200} height={160} label={null} />
        <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{`You're offline. This is the ${saved.area} list from ${saved.savedAt}. Hours and open status may have changed.`}</Text>
      </View>
      {saved.rows.map((r) => <SavedRow key={r.id} place={r} savedAt={saved.savedAt} onPress={onPlace} />)}
    </Page>
  );
}

/* 9. map offline */
export function ExploreMapOffline({ saved, onBack, onTryAgain, onPlace }: { saved: { area: string; savedAt: string; rows: readonly SavedPlace[] }; onBack?: () => void; onTryAgain?: () => void; onPlace?: (id: string) => void }) {
  return (
    <Page testID="explore-map-offline">
      <NavBar title="Map" onBack={onBack} />
      <View style={{ paddingHorizontal: pad }}>
        <Callout tone="warning" icon="wifi-slash" action="Try again" onAction={onTryAgain}>{`The map can't load without a connection. Here is the list saved at ${saved.savedAt}.`}</Callout>
      </View>
      {saved.rows.map((r) => <SavedRow key={r.id} place={r} savedAt={saved.savedAt} onPress={onPlace} />)}
      <Foot>{`Hours and open status may have changed since ${saved.savedAt}.`}</Foot>
    </Page>
  );
}

/* 10. error */
export function ExploreError({ area, areaChips, kind = "server", onBack, onArea, onTryAgain, onAllAreas }: {
  area: string; areaChips: readonly string[]; kind?: "server" | "offline"; onBack?: () => void; onArea?: (a: string) => void; onTryAgain?: () => void; onAllAreas?: () => void;
}) {
  return (
    <Page testID="explore-error">
      <NavBar title={area} onBack={onBack} />
      <AreaChips areas={areaChips} chosen={area} onArea={onArea} />
      <View style={{ alignItems: "center", paddingHorizontal: space[6], gap: space[2] }}>
        <Art name="offline" width={200} height={160} label={null} />
        <Text variant="title-3" style={{ textAlign: "center" }}>{kind === "offline" ? "Check your connection" : `${area} didn't load`}</Text>
        <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{kind === "offline" ? "You're offline. Try again when you're back online." : "Something went wrong on our side. Your connection is fine."}</Text>
        <Button kind="tinted" onPress={onTryAgain}>Try again</Button>
        <Button kind="plain" onPress={onAllAreas}>Back to all areas</Button>
      </View>
    </Page>
  );
}

/* 11. low data */
export function ExploreLowData({ rows, now, located, onChange, onMap, onPlace }: {
  rows: readonly ExplorePlace[]; now: Date; located: boolean; onChange?: () => void; onMap?: () => void; onPlace?: (id: string) => void;
}) {
  return (
    <Page testID="explore-low-data">
      <LargeTitleHeader title="Explore" right={mapButton(onMap)} />
      <View style={{ paddingHorizontal: pad }}>
        <Callout tone="info" icon="info" action="Change" onAction={onChange}>Low data is on. Photos load when you tap them.</Callout>
      </View>
      <ListGroup lead>
        {rows.map((p) => {
          const l = rowLines(p, now, located);
          return <ListRow key={p.id} lead={<IconTile icon="fork-knife" />} title={p.name} subtitle={`${p.kind} · ${l.status.text} · ${l.checked.replace("Checked", "checked")}`} accessory="chevron" onPress={() => onPlace?.(p.id)} />;
        })}
      </ListGroup>
    </Page>
  );
}

/* 12. loading */
export function ExploreLoading() {
  return (
    <Page testID="explore-loading">
      <LargeTitleHeader title="Explore" />
      <View role="progressbar" aria-label="Loading places" aria-busy style={{ paddingHorizontal: pad, gap: space[4] }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ gap: space[2] }}>
            <Skeleton height={120} radius={tokens.radius.lg} />
            <Skeleton width="60%" height={16} />
            <Skeleton width="40%" height={12} />
          </View>
        ))}
      </View>
    </Page>
  );
}

/* 13. location consent: asked in context, with a plain Not now. The words are the exact C-LOC words (docs/legal/07),
   because a yes here is recorded against that version (pb3d). */
export function LocationConsent({ onAllow, onNotNow, note }: { onAllow?: () => void; onNotNow?: () => void; note?: string | null }) {
  return (
    <Page testID="location-consent">
      <View style={{ alignItems: "center", paddingHorizontal: space[6], paddingTop: space[8], gap: space[3] }}>
        <Text variant="title-2" style={{ textAlign: "center" }}>{C_LOC.title}</Text>
        <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{C_LOC.body}</Text>
        {note ? <Text variant="footnote" color="text-muted" style={{ textAlign: "center" }}>{note}</Text> : null}
        <Button kind="filled" full onPress={onAllow}>{C_LOC.yes}</Button>
        <Button kind="plain" onPress={onNotNow}>{C_LOC.no}</Button>
        <Text variant="footnote" color="text-muted" style={{ textAlign: "center" }}>{C_LOC.ifNo}</Text>
      </View>
    </Page>
  );
}

/* the search field with Cancel, shared by 14 and 15 */
function SearchBar({ q, onSubmit, onCancel }: { q: string; onSubmit?: (q: string) => void; onCancel?: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  const [draft, setDraft] = useState(q);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], paddingHorizontal: pad }}>
      <View style={{ flex: 1, height: 44, borderRadius: tokens.radius.pill, backgroundColor: c.fill, justifyContent: "center", paddingHorizontal: space[3] }}>
        <TextInput role="searchbox" aria-label="Search places, food, events, areas" value={draft} onChangeText={setDraft} onSubmitEditing={() => onSubmit?.(draft)}
          returnKeyType="search" autoCorrect={false} placeholder="Places, food, events, areas" placeholderTextColor={c["text-muted"]} style={[typeStyle(theme, "body-lg"), { color: c.text, minHeight: 44 }]} />
      </View>
      <Button kind="plain" size="sm" onPress={onCancel}>Cancel</Button>
    </View>
  );
}

function Looking({ result, onRemove }: { result: SearchData; onRemove?: (chip: string) => void }) {
  if (!result.looking.length) return null;
  return (
    <View style={{ gap: space[1] }}>
      <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: pad }}>Looking for</Text>
      <ChipRow scroll label="Looking for">{result.looking.map((l) => <RemovableChip key={l} onRemove={() => onRemove?.(l)}>{l}</RemovableChip>)}</ChipRow>
    </View>
  );
}

/* 14. search with results */
export function ExploreSearch({ q, result, now, located, everyday, onSubmit, onCancel, onRemove, onPlace, onToggleEveryday }: {
  q: string; result: SearchData; now: Date; located: boolean; everyday?: boolean;
  onSubmit?: (q: string) => void; onCancel?: () => void; onRemove?: (chip: string) => void; onPlace?: (id: string) => void; onToggleEveryday?: () => void;
}) {
  return (
    <Page testID="explore-search">
      <SearchBar q={q} onSubmit={onSubmit} onCancel={onCancel} />
      <Looking result={result} onRemove={onRemove} />
      {result.places.map((p) => <PlaceRow key={p.id} place={p} now={now} located={located} onPress={onPlace} />)}
      {result.also.length ? (
        <View style={{ gap: space[1] }}>
          <Text variant="title-3" style={{ paddingHorizontal: pad }}>Also</Text>
          <ListGroup lead>{result.also.map((a) => <ListRow key={a.title} title={a.title} subtitle={a.kind} />)}</ListGroup>
        </View>
      ) : null}
      <Foot>{everyday ? "Showing going-out and everyday places." : "Showing going-out places only."}</Foot>
      <View style={{ alignItems: "center" }}><Button kind="plain" size="sm" onPress={onToggleEveryday}>{everyday ? "Hide everyday places" : "Show everyday places too"}</Button></View>
    </Page>
  );
}

/* 15. search with nothing */
export function ExploreSearchEmpty({ q, result, area, everyday, onSubmit, onCancel, onRemove, onSearchArea, onToggleEveryday }: {
  q: string; result: SearchData; area: string; everyday?: boolean;
  onSubmit?: (q: string) => void; onCancel?: () => void; onRemove?: (chip: string) => void; onSearchArea?: (area: string) => void; onToggleEveryday?: () => void;
}) {
  return (
    <Page testID="explore-search-empty">
      <SearchBar q={q} onSubmit={onSubmit} onCancel={onCancel} />
      <Looking result={result} onRemove={onRemove} />
      <View style={{ alignItems: "center", paddingHorizontal: space[6], gap: space[2] }}>
        <Art name="empty-search" width={200} height={160} label={null} />
        <Text variant="title-3" style={{ textAlign: "center" }}>{everyday ? "No places match" : "No going-out places match"}</Text>
        {result.unmatched.length ? <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{`We did not find: ${result.unmatched.join(", ")}`}</Text> : null}
        <Button kind="tinted" onPress={() => onSearchArea?.(area)}>{`Search ${area} instead`}</Button>
      </View>
      <ListGroup lead><ListRow title="Show everyday places" subtitle="Pharmacies, supermarkets and the like" toggle={{ checked: !!everyday, onChange: () => onToggleEveryday?.() }} /></ListGroup>
      <Foot>{everyday ? "Showing going-out and everyday places." : "Showing going-out places only."}</Foot>
    </Page>
  );
}

/* 16. the filters sheet */
const WHEN = ["Open now", "Tonight"] as const;
const MORE = QUICK_CHIPS.filter((c) => c !== "Filters" && c !== "Open now");
export function ExploreFilters({ chips, onToggle, onApply, onClear, onBack }: {
  chips: readonly string[]; onToggle?: (chip: string) => void; onApply?: () => void; onClear?: () => void; onBack?: () => void;
}) {
  return (
    <Page testID="explore-filters">
      <NavBar title="Filters" onBack={onBack} />
      <ListGroup lead>
        {WHEN.map((w) => <ListRow key={w} title={w} accessory={chips.includes(w) ? "tick" : undefined} selected={chips.includes(w)} onPress={() => onToggle?.(w)} />)}
      </ListGroup>
      <Text variant="title-3" style={{ paddingHorizontal: pad }}>Good to know</Text>
      <ChipRow label="Good to know">{MORE.map((m) => <Chip key={m} size="sm" selected={chips.includes(m)} onPress={() => onToggle?.(m)}>{m}</Chip>)}</ChipRow>
      <Text variant="title-3" style={{ paddingHorizontal: pad }}>Vibe</Text>
      <ChipRow label="Vibe">{VIBE_CHIPS.map((v) => <Chip key={v} size="sm" selected={chips.includes(v)} onPress={() => onToggle?.(v)}>{v}</Chip>)}</ChipRow>
      <View style={{ paddingHorizontal: pad, gap: space[1] }}>
        <Button kind="filled" full onPress={onApply}>Show results</Button>
        <Button kind="plain" onPress={onClear}>Clear all</Button>
      </View>
    </Page>
  );
}
