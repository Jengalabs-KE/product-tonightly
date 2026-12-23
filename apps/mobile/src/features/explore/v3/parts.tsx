// Small parts shared by the pb3b Explore screens (phone). Kit parts and tokens only; the rules come from @tonightly/contracts.
import { areaPointer, offlineRow, rowLines, type AreaCount, type ExplorePlace, type OpenTone, type SavedPlace } from "@tonightly/contracts";
import { Art, ChipRow, Chip, GlassButton, Icon, IconTile, MatchScore, Pressable, Text, tokens, useTheme, type ArtName } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { CardPhoto, useCardPhoto } from "../components/CardPhoto";
import { PinSize } from "../components/PinSize";

const { space } = tokens;

/** The drawn art that stands in for a venue photo, by kind of place. */
export function artFor(kind: string): ArtName {
  const k = kind.toLowerCase();
  if (k.includes("rooftop")) return "rooftop";
  if (k.includes("choma") || k.includes("grill")) return "nyama-choma";
  if (k.includes("music") || k.includes("jazz")) return "live-music";
  if (k.includes("garden")) return "garden";
  if (k.includes("cafe") || k.includes("brunch")) return "brunch";
  if (k.includes("club") || k.includes("cocktail")) return "dj-night";
  return "matatu-art";
}

/** The screen's own frame: scrolls, sits on the kit background. */
export function Page({ children, testID }: { children: ReactNode; testID?: string }) {
  const c = useTheme().colors;
  return (
    <ScrollView testID={testID} style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: space[6], gap: space[3] }}>
      {children}
    </ScrollView>
  );
}

export function Foot({ children }: { children: string }) {
  return <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: tokens.space.gutter }}>{children}</Text>;
}

const TONE: Record<OpenTone, "success-text" | "warning-text" | "text-muted"> = { open: "success-text", stale: "warning-text", unknown: "text-muted" };

/** The open line and the checked date of one place; amber when stale. */
export function PlaceStatus({ place, now }: { place: ExplorePlace; now: Date }) {
  const l = rowLines(place, now, false);
  return (
    <>
      <Text variant="footnote-em" color={TONE[l.status.tone]} lines={1}>{l.status.text}</Text>
      <Text variant="footnote" color={l.checkedStale ? "warning-text" : "text-muted"} lines={1}>{l.checked}</Text>
    </>
  );
}

/** One place in a list: art (or an icon tile when low data), name, meta, status, checked date, match. At least 72 pt tall. */
export function PlaceRow({ place, now, located, onPress, noPhoto }: { place: ExplorePlace; now: Date; located: boolean; onPress?: (id: string) => void; noPhoto?: boolean }) {
  const c = useTheme().colors;
  const l = rowLines(place, now, located);
  const photo = useCardPhoto("place", place.id);
  return (
    <Pressable role="button" feedback="dim" aria-label={[place.name, l.meta, l.status.text, l.checked].join(", ")} onPress={() => onPress?.(place.id)} onPressIn={photo.claim}
      style={{ flexDirection: "row", alignItems: "center", gap: space[3], minHeight: 72, paddingVertical: space[2], paddingHorizontal: tokens.space.gutter }}>
      {noPhoto ? <IconTile icon="map-pin" /> : <CardPhoto photo={photo}><Art name={artFor(place.kind)} width={64} height={64} radius={tokens.radius.md} /></CardPhoto>}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="headline" lines={1}>{place.name}</Text>
        <Text variant="footnote" color="text-muted" lines={1}>{l.meta}</Text>
        <PlaceStatus place={place} now={now} />
      </View>
      <MatchScore value={place.match} flat />
      <View aria-hidden style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 0.5, backgroundColor: c.hair }} />
    </Pressable>
  );
}

/** A saved place, offline: where and when it was saved, and no open status. */
export function SavedRow({ place, savedAt, onPress }: { place: SavedPlace; savedAt: string; onPress?: (id: string) => void }) {
  const r = offlineRow(place, savedAt);
  return (
    <Pressable role="button" feedback="dim" aria-label={`${r.name}, ${r.meta}, ${r.status}`} onPress={() => onPress?.(r.id)}
      style={{ minHeight: 64, justifyContent: "center", paddingVertical: space[2], paddingHorizontal: tokens.space.gutter }}>
      <Text variant="headline" lines={1}>{r.name}</Text>
      <Text variant="footnote" color="text-muted" lines={1}>{r.meta}</Text>
      <Text variant="footnote" color="text-muted" lines={2}>{r.status}</Text>
    </Pressable>
  );
}

/** The area chips, the chosen one filled. */
export function AreaChips({ areas, chosen, onArea }: { areas: readonly string[]; chosen: string; onArea?: (a: string) => void }) {
  return (
    <ChipRow scroll label="Areas">
      {areas.map((a) => <Chip key={a} selected={a === chosen} onPress={() => onArea?.(a)}>{a}</Chip>)}
    </ChipRow>
  );
}

export { GlassButton };

/** The pointer line and its area for an empty result; null when no other area has a match. */
export const pointerFor = (areas: readonly AreaCount[], current: string, words?: string | null) => areaPointer(areas, current, words);

/** A drawn stand-in for the map: pins sit on a quiet surface, placed by their order (no real positions in fixtures). */
export function MapCanvas({ pins, selected, height, onPin, decorative }: { pins: Array<{ id: string; label: string; kind?: "place" | "event" }>; selected?: string; height: number; onPin?: (id: string) => void; decorative?: boolean }) {
  const c = useTheme().colors;
  return (
    <View style={{ height, backgroundColor: c["surface-2"], overflow: "hidden" }}>
      {pins.map((p, i) => {
        const on = p.id === selected;
        const size = on ? 22 : 14;
        const dot = <PinSize size={size}><View testID={p.kind === "event" ? "pin-event" : "pin-place"} style={{ width: size, height: size, borderRadius: p.kind === "event" ? tokens.radius.sm : tokens.radius.pill, backgroundColor: on ? c["primary-fill"] : c.text, borderWidth: 2, borderColor: c.bg }} /></PinSize>;
        const pos = { position: "absolute", left: `${12 + ((i * 29) % 60)}%`, top: `${30 + ((i * 17) % 40)}%`, minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" } as const;
        if (decorative) return <View key={p.id} aria-hidden style={pos}>{dot}{on ? <Text variant="footnote-em" lines={1}>{p.label}</Text> : null}</View>;
        return (
          <Pressable key={p.id} role="button" aria-label={p.label} aria-pressed={on} onPress={() => onPin?.(p.id)}
            style={pos}>
            {dot}
            {on ? <Text variant="footnote-em" lines={1}>{p.label}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** A chip you can take off: the whole chip is the tap, and it says "Remove" aloud. */
export function RemovableChip({ children, onRemove }: { children: string; onRemove?: () => void }) {
  const c = useTheme().colors;
  return (
    <Pressable role="button" aria-label={`Remove ${children}`} onPress={onRemove} style={{ minHeight: 44, minWidth: 44, justifyContent: "center", alignSelf: "flex-start" }}>
      <View style={{ height: 30, borderRadius: tokens.radius.pill, paddingHorizontal: space[3], flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c.text }}>
        <Text variant="footnote" color="inherit" weight={600} style={{ color: c.bg }}>{children}</Text>
        <Icon name="x" size={14} color={c.bg} />
      </View>
    </Pressable>
  );
}
