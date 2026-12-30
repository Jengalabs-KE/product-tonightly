/**
 * The Explore map (screen 13) without a tile server: the launch areas drawn from B11's open ward
 * shapes (CC BY 4.0, credited on the map), the places and events as pins, and you (when location
 * is on). When the Kenya tile file is hosted (packages/geo docs/tile-plan.md), this swaps for
 * MapLibre with B11's style; the props stay the same.
 */
import { AREA_ATTRIBUTION, AREAS_GEOJSON } from "@tonightly/geo";
import { memo, useMemo, useState } from "react";
import { Platform, View } from "react-native";
import Svg, { Circle, Path, Text as SvgText } from "react-native-svg";
import { Button, Icon, Pressable, TAP, Text, radius, space, tokens, useTheme } from "@/src/ui";
import type { HubItem } from "../hub/cards";
import { brandWords } from "../hub/words";
import { PinSize } from "./PinSize";

export type Pin = { item: HubItem; lat: number; lng: number; label: string };

type Ring = number[][];
type Feature = { id?: string | number; properties: { id: string; name: string; kind: string; label?: [number, number] }; geometry: { type: "Polygon" | "MultiPolygon"; coordinates: Ring[] | Ring[][] } };

const LAUNCH = (AREAS_GEOJSON as unknown as { features: Feature[] }).features.filter((f) => f.properties.kind === "launch" && f.properties.name !== "Karen");

export function pinsFor(items: HubItem[]): Pin[] {
  const out: Pin[] = [];
  for (const i of items) {
    if ((i.kind === "place" || i.kind === "event") && i.lat !== null && i.lng !== null) {
      const label = i.kind === "place" ? (i.priceShort ?? i.name) : i.when.split(" · ")[1] ?? i.title;
      out.push({ item: i, lat: i.lat, lng: i.lng, label });
    }
  }
  return out;
}

/** A single place's dot, the chosen one, and a circle that stands for several. */
const DOT = 28;
const CHOSEN = 36;

export type PinGroup = { keys: string[]; x: number; y: number };

/** The phone's own letters, as in the rest of the app. The browser draws SVG text in a serif unless it is told. */
const MAP_FONT = Platform.OS === "web" ? 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' : undefined;

/**
 * Pins closer than a finger's width join into one group at their middle, so no two tap areas overlap. The nearest two
 * join first, and again until every group is clear of the next.
 */
export function groupPins(points: ReadonlyArray<{ key: string; x: number; y: number }>, gap: number = TAP): PinGroup[] {
  const groups: PinGroup[] = points.map((p) => ({ keys: [p.key], x: p.x, y: p.y }));
  for (;;) {
    let best: [number, number, number] | null = null;
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const a = groups[i]!, b = groups[j]!;
        const far = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
        if (far < gap && (!best || far < best[2])) best = [i, j, far];
      }
    }
    if (!best) return groups;
    const [i, j] = best;
    const a = groups[i]!, b = groups[j]!;
    const n = a.keys.length + b.keys.length;
    groups[i] = { keys: [...a.keys, ...b.keys], x: (a.x * a.keys.length + b.x * b.keys.length) / n, y: (a.y * a.keys.length + b.y * b.keys.length) / n };
    groups.splice(j, 1);
  }
}

/** About 25 metres: pins this close stay together however far in the map goes. */
const SAME_SPOT = 0.00025;

/** Fits the pins (and you) with a margin; falls back to central Nairobi. `least`: the smallest margin, in degrees. */
function frame(points: Array<{ lat: number; lng: number }>, least = 0.006) {
  let minLat = -1.31, maxLat = -1.24, minLng = 36.76, maxLng = 36.84;
  if (points.length) {
    minLat = Math.min(...points.map((p) => p.lat));
    maxLat = Math.max(...points.map((p) => p.lat));
    minLng = Math.min(...points.map((p) => p.lng));
    maxLng = Math.max(...points.map((p) => p.lng));
  }
  const padLat = Math.max(least, (maxLat - minLat) * 0.18);
  const padLng = Math.max(least, (maxLng - minLng) * 0.18);
  return { minLat: minLat - padLat, maxLat: maxLat + padLat, minLng: minLng - padLng, maxLng: maxLng + padLng };
}

const nameOf = (p: Pin): string => (p.item.kind === "place" ? p.item.name : p.item.kind === "event" ? p.item.title : "");

export const AreaMap = memo(function AreaMap({ pins, me, selected, onSelect, width, height, still }: {
  pins: Pin[];
  me?: { lat: number; lng: number } | null;
  selected: string | null;
  onSelect: (pin: Pin) => void;
  width: number;
  height: number;
  /** A picture only (the place page's own pin): nothing to tap. */
  still?: boolean;
}) {
  const c = useTheme().colors;
  // The group the map went in to. A pin chosen outside it (from the cards) brings the whole map back.
  const [within, setWithin] = useState<readonly string[] | null>(null);
  const inside = useMemo(() => {
    if (!within) return null;
    const some = pins.filter((p) => within.includes(p.item.key));
    return some.length && (selected === null || within.includes(selected)) ? some : null;
  }, [within, pins, selected]);
  const f = useMemo(() => (inside ? frame(inside, 0.0006) : frame([...pins, ...(me ? [me] : [])])), [inside, pins, me]);
  // Equirectangular is fine at this scale (a few km on the equator); keep the aspect ratio square.
  // Gone in to a group, the top strip is kept for "Show all", so no dot is under it.
  const top = inside ? TAP : 0;
  const scale = Math.min(width / (f.maxLng - f.minLng), (height - top) / (f.maxLat - f.minLat));
  const ox = (width - (f.maxLng - f.minLng) * scale) / 2;
  const oy = top + (height - top - (f.maxLat - f.minLat) * scale) / 2;
  const x = (lng: number) => ox + (lng - f.minLng) * scale;
  const y = (lat: number) => oy + (f.maxLat - lat) * scale;
  const paths = useMemo(() => LAUNCH.map((feat) => {
    const polys = (feat.geometry.type === "Polygon" ? [feat.geometry.coordinates] : feat.geometry.coordinates) as Ring[][];
    const d = polys.map((poly) => poly.map((ring) => ring.map(([lng, lat], i) => `${i ? "L" : "M"}${x(lng!).toFixed(1)} ${y(lat!).toFixed(1)}`).join(" ") + "Z").join(" ")).join(" ");
    const [lx, ly] = feat.properties.label ?? [0, 0];
    return { id: feat.properties.id, name: feat.properties.name, d, lx: x(lx), ly: y(ly) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [f, width, height]);
  const byKey = useMemo(() => new Map(pins.map((p) => [p.item.key, p])), [pins]);
  const groups = useMemo(() => (still ? [] : groupPins((inside ?? pins).map((p) => ({ key: p.item.key, x: x(p.lng), y: y(p.lat) })))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [still, inside, pins, f, width, height]);
  /** A group opens: the map goes in to it. One that going in cannot part shows its places one after the other. */
  const open = (keys: readonly string[]) => {
    const some = keys.map((k) => byKey.get(k)!);
    const spread = Math.max(...(["lat", "lng"] as const).map((k) => Math.max(...some.map((p) => p[k])) - Math.min(...some.map((p) => p[k]))));
    const stuck = spread < SAME_SPOT || (inside !== null && inside.length === keys.length);
    if (!stuck) setWithin(keys);
    const at = selected === null ? -1 : keys.indexOf(selected);
    onSelect(some[stuck ? (at + 1) % some.length : Math.max(at, 0)]!);
  };
  // Land is the page's second surface, the areas the first, the edges the theme's line colour.
  const land = c["surface-2"];
  const area = c.surface;
  const edge = c["on-photo"];
  return (
    <View style={{ width, height, backgroundColor: land, overflow: "hidden" }} accessible={false}>
      <Svg width={width} height={height} aria-hidden>
        {paths.map((p) => (
          <Path key={p.id} d={p.d} fill={area} stroke={c.line} strokeWidth={1.2} />
        ))}
        {paths.map((p) => (p.lx > 8 && p.lx < width - 8 && p.ly > 8 && p.ly < height - 8 ? (
          <SvgText key={`t-${p.id}`} x={p.lx} y={p.ly} fontSize={tokens.typography.caption.fontSize} fontFamily={MAP_FONT} fontWeight="600" fill={c["text-muted"]} textAnchor="middle">{p.name}</SvgText>
        ) : null))}
        {me ? <Circle cx={x(me.lng)} cy={y(me.lat)} r={16} fill={c.primary} opacity={0.2} /> : null}
        {me ? <Circle cx={x(me.lng)} cy={y(me.lat)} r={8} fill={c.primary} stroke={edge} strokeWidth={3} /> : null}
      </Svg>
      {still ? pins.map((p) => (
        <View key={p.item.key} aria-label={`${nameOf(p)} on the map`} style={{ position: "absolute", left: x(p.lng) - 9, top: y(p.lat) - 9, width: 18, height: 18, borderRadius: radius.pill, backgroundColor: c.primary, borderWidth: 3, borderColor: edge }} />
      )) : groups.map((g) => {
        const on = selected !== null && g.keys.includes(selected);
        const one = g.keys.length === 1 ? byKey.get(g.keys[0]!)! : null;
        const chosen = on ? byKey.get(selected)! : null;
        const ev = one?.item.kind === "event";
        const size = one && !on ? DOT : CHOSEN;
        const bg = on ? c.text : !one ? c.card : ev ? c.accent : c.primary;
        const fg = on ? c.bg : !one ? c.text : ev ? c["on-accent"] : c["on-primary"];
        const label = one ? `${nameOf(one)}, ${one.label}${on ? ", selected" : ""}` : `${g.keys.length} close together${chosen ? `, ${nameOf(chosen)} selected` : ""}. Show them`;
        return (
          <Pressable key={one ? one.item.key : `group:${g.keys.join("|")}`} role="button" aria-label={label} aria-selected={on} testID={one ? "map-pin" : "map-group"}
            onPress={() => (one ? onSelect(one) : open(g.keys))}
            style={{ position: "absolute", left: g.x - TAP / 2, top: g.y - TAP / 2, width: TAP, height: TAP, alignItems: "center", justifyContent: "center", zIndex: on ? 2 : 1 }}>
            <PinSize size={size}>
              <View style={{ minWidth: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: bg, borderWidth: 2, borderColor: one || on ? edge : c.primary }}>
                {one ? <Icon name={ev ? "ticket" : "map-pin"} size={on ? 18 : 14} fill color={fg} /> : <Text variant="footnote" maxScale={1.2} weight={600} color="inherit" style={{ color: fg }}>{String(g.keys.length)}</Text>}
              </View>
            </PinSize>
          </Pressable>
        );
      })}
      {inside ? <View style={{ position: "absolute", right: space[3], top: space[2], zIndex: 3, backgroundColor: c.surface, borderRadius: radius.pill }}><Button size="sm" kind="tinted" onPress={() => setWithin(null)} testID="map-all">Show all</Button></View> : null}
      <Text variant="caption" maxScale={1.2} color="text-muted" style={{ position: "absolute", left: space[2], bottom: space[1], maxWidth: width - space[4] }}>{brandWords(AREA_ATTRIBUTION).replace(/;.*$/, "")}</Text>
    </View>
  );
});
