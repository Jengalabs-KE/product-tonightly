/**
 * The Explore map (screen 13) without a tile server: the launch areas drawn from B11's open ward
 * shapes (CC BY 4.0, credited on the map), the places and events as pins, and you (when location
 * is on). When the Kenya tile file is hosted (packages/geo docs/tile-plan.md), this swaps for
 * MapLibre with B11's style; the props stay the same.
 */
import { AREA_ATTRIBUTION, AREAS_GEOJSON } from "@tonightly/geo";
import { memo, useMemo } from "react";
import { View } from "react-native";
import Svg, { Circle, Path, Text as SvgText } from "react-native-svg";
import { Icon, Pressable, Text, radius, space, tokens, useTheme } from "@/src/ui";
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

/** Fits the pins (and you) with a margin; falls back to central Nairobi. */
function frame(points: Array<{ lat: number; lng: number }>) {
  let minLat = -1.31, maxLat = -1.24, minLng = 36.76, maxLng = 36.84;
  if (points.length) {
    minLat = Math.min(...points.map((p) => p.lat));
    maxLat = Math.max(...points.map((p) => p.lat));
    minLng = Math.min(...points.map((p) => p.lng));
    maxLng = Math.max(...points.map((p) => p.lng));
  }
  const padLat = Math.max(0.006, (maxLat - minLat) * 0.18);
  const padLng = Math.max(0.006, (maxLng - minLng) * 0.18);
  return { minLat: minLat - padLat, maxLat: maxLat + padLat, minLng: minLng - padLng, maxLng: maxLng + padLng };
}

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
  const f = useMemo(() => frame([...pins, ...(me ? [me] : [])]), [pins, me]);
  // Equirectangular is fine at this scale (a few km on the equator); keep the aspect ratio square.
  const scale = Math.min(width / (f.maxLng - f.minLng), height / (f.maxLat - f.minLat));
  const ox = (width - (f.maxLng - f.minLng) * scale) / 2;
  const oy = (height - (f.maxLat - f.minLat) * scale) / 2;
  const x = (lng: number) => ox + (lng - f.minLng) * scale;
  const y = (lat: number) => oy + (f.maxLat - lat) * scale;
  const paths = useMemo(() => LAUNCH.map((feat) => {
    const polys = (feat.geometry.type === "Polygon" ? [feat.geometry.coordinates] : feat.geometry.coordinates) as Ring[][];
    const d = polys.map((poly) => poly.map((ring) => ring.map(([lng, lat], i) => `${i ? "L" : "M"}${x(lng!).toFixed(1)} ${y(lat!).toFixed(1)}`).join(" ") + "Z").join(" ")).join(" ");
    const [lx, ly] = feat.properties.label ?? [0, 0];
    return { id: feat.properties.id, name: feat.properties.name, d, lx: x(lx), ly: y(ly) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [f, width, height]);
  // Labels that would overlap an earlier one show as dots (still tappable); the selected pin first.
  const placed = useMemo(() => {
    const order = [...pins].sort((a, b) => Number(b.item.key === selected) - Number(a.item.key === selected));
    const boxes: Array<[number, number, number, number]> = [];
    const labelled = new Set<string>();
    for (const p of order) {
      const px = x(p.lng), py = y(p.lat);
      const w = 34 + p.label.length * 7.4;
      const box: [number, number, number, number] = [px - 4, py - 36, px - 4 + w, py - 4];
      // A label that would run off the map shows as a dot.
      if (box[0] < 2 || box[2] > width - 2 || box[1] < 18) continue;
      if (boxes.every((b) => box[0] > b[2] + 2 || box[2] < b[0] - 2 || box[1] > b[3] + 2 || box[3] < b[1] - 2)) {
        boxes.push(box);
        labelled.add(p.item.key);
      }
    }
    return labelled;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pins, selected, f, width, height]);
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
          <SvgText key={`t-${p.id}`} x={p.lx} y={p.ly} fontSize={tokens.typography.caption.fontSize} fontWeight="600" fill={c["text-muted"]} textAnchor="middle">{p.name}</SvgText>
        ) : null))}
        {me ? <Circle cx={x(me.lng)} cy={y(me.lat)} r={16} fill={c.primary} opacity={0.2} /> : null}
        {me ? <Circle cx={x(me.lng)} cy={y(me.lat)} r={8} fill={c.primary} stroke={edge} strokeWidth={3} /> : null}
      </Svg>
      {pins.map((p) => {
        const on = p.item.key === selected;
        const ev = p.item.kind === "event";
        const bg = on ? c.primary : ev ? c.accent : c.card;
        const fg = on ? c["on-primary"] : ev ? c["on-accent"] : c.text;
        const name = p.item.kind === "place" ? p.item.name : p.item.kind === "event" ? p.item.title : "";
        if (still) {
          return (
            <View key={p.item.key} aria-label={`${name} on the map`} style={{ position: "absolute", left: x(p.lng) - 9, top: y(p.lat) - 9, width: 18, height: 18, borderRadius: radius.pill, backgroundColor: c.primary, borderWidth: 3, borderColor: edge }} />
          );
        }
        const a11y = { role: "button" as const, "aria-label": `${name}, ${p.label}${on ? ", selected" : ""}`, "aria-selected": on, onPress: () => onSelect(p) };
        if (!placed.has(p.item.key)) {
          return (
            <Pressable key={p.item.key} {...a11y} hitSlop={15} style={{ position: "absolute", left: x(p.lng) - 7, top: y(p.lat) - 7 }}>
              <PinSize size={14}>
                <View style={{ width: 14, height: 14, borderRadius: ev ? radius.xs / 2 : radius.pill, backgroundColor: ev ? c.accent : c.primary, borderWidth: 2, borderColor: edge }} />
              </PinSize>
            </Pressable>
          );
        }
        return (
          <Pressable key={p.item.key} {...a11y} hitSlop={8}
            style={{ position: "absolute", left: x(p.lng) - 4, top: y(p.lat) - 36, zIndex: on ? 3 : 1, alignItems: "flex-start" }}>
            <PinSize size={28}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[1], minHeight: 28, paddingHorizontal: 9, borderRadius: radius.pill, backgroundColor: bg, borderWidth: 1, borderColor: on ? bg : c.line }}>
              <Icon name={ev ? "ticket" : "fork-knife"} size={13} fill color={fg} />
              <Text variant="caption" weight={600} color="inherit" style={{ color: fg }}>{p.label}</Text>
            </View>
            <View style={{ width: 8, height: 8, borderRadius: radius.pill, backgroundColor: on ? c.primary : ev ? c.accent : c["text-muted"], borderWidth: 2, borderColor: edge, marginTop: 2 }} />
            </PinSize>
          </Pressable>
        );
      })}
      <Text variant="caption" color="text-muted" style={{ position: "absolute", left: space[2], top: space[1], maxWidth: width - space[4] }}>{brandWords(AREA_ATTRIBUTION).replace(/;.*$/, "")}</Text>
    </View>
  );
});
