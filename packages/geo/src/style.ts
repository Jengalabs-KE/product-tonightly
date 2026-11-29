/**
 * MapLibre style in Tonightly's brand colours, light and dark.
 *
 * Data: vector tiles in the OpenMapTiles schema (built from OpenStreetMap with
 * Planetiler into one Kenya PMTiles file, see docs/tile-plan.md), plus our area
 * shapes as a GeoJSON source. Venue pins are not in the style: the app draws them.
 */
import { BRAND_COLOURS as C } from "./generated/brand.js";
import { AREAS_GEOJSON, AREA_ATTRIBUTION } from "./areas.js";

export type MapTheme = "light" | "dark";

/** Mix two #RRGGBB colours. t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Every colour the map uses, each traced to a brand token (or a mix of two). */
export interface MapPalette {
  land: string;
  landuse: string;
  park: string;
  wood: string;
  water: string;
  waterLine: string;
  building: string;
  buildingLine: string;
  roadMinor: string;
  roadMajor: string;
  roadMotorway: string;
  roadCasing: string;
  rail: string;
  path: string;
  boundary: string;
  aeroway: string;
  labelPlace: string;
  labelRoad: string;
  labelWater: string;
  labelHalo: string;
  areaFill: string;
  areaLine: string;
  areaLabel: string;
}

export const PALETTES: Record<MapTheme, MapPalette> = {
  light: {
    land: C.paper,
    landuse: mix(C.paper, C.cloud, 0.6),
    park: mix(C["success-100"], C.paper, 0.35),
    wood: mix(C["success-100"], C.success, 0.12),
    water: mix(C["dusk-100"], C.white, 0.15),
    waterLine: mix(C["dusk-100"], C["dusk-300"], 0.35),
    building: C.cloud,
    buildingLine: C.line,
    roadMinor: C.white,
    roadMajor: C.white,
    roadMotorway: mix(C["glow-200"], C.white, 0.55),
    roadCasing: mix(C.line, C.muted, 0.35),
    rail: mix(C.line, C.muted, 0.4),
    path: mix(C.line, C.muted, 0.25),
    boundary: mix(C.muted, C.paper, 0.4),
    aeroway: mix(C.cloud, C.line, 0.5),
    labelPlace: C.ink,
    labelRoad: C["ink-2"],
    labelWater: mix(C["dusk-700"], C.muted, 0.4),
    labelHalo: C.paper,
    areaFill: C.dusk,
    areaLine: C.dusk,
    areaLabel: C["dusk-700"],
  },
  dark: {
    land: C["grey-950"],
    landuse: mix(C["grey-950"], C["grey-900"], 0.6),
    park: mix(C["grey-950"], C["success-300"], 0.1),
    wood: mix(C["grey-950"], C["success-300"], 0.14),
    water: mix(C["grey-950"], C.night, 0.85),
    waterLine: mix(C.night, C["dusk-300"], 0.2),
    building: C["grey-900"],
    buildingLine: C["grey-800"],
    roadMinor: C["grey-800"],
    roadMajor: C["grey-700"],
    roadMotorway: mix(C["grey-700"], C["glow-300"], 0.3),
    roadCasing: C["grey-950"],
    rail: C["grey-700"],
    path: C["grey-800"],
    boundary: mix(C["grey-300"], C["grey-950"], 0.5),
    aeroway: C["grey-800"],
    labelPlace: C["grey-50"],
    labelRoad: C["grey-300"],
    labelWater: mix(C["dusk-300"], C["grey-300"], 0.5),
    labelHalo: C["grey-950"],
    areaFill: C["dusk-300"],
    areaLine: C["dusk-300"],
    areaLabel: C["dusk-300"],
  },
};

export interface MapStyleOptions {
  theme: MapTheme;
  /**
   * Vector tiles in the OpenMapTiles schema. Either a TileJSON / PMTiles URL
   * ("pmtiles://https://…/kenya.pmtiles" needs the pmtiles protocol registered in MapLibre)
   * or a list of tile URL templates.
   */
  tiles: { url: string } | { tiles: string[]; maxzoom?: number };
  /** Glyph PBFs, e.g. "https://…/fonts/{fontstack}/{range}.pbf". */
  glyphs: string;
  /** Font stack names as built into the glyph set. Defaults to the brand body font. */
  fonts?: { regular: string[]; bold: string[] };
  /** Show the area shapes (launch areas filled, wards outlined). Default true. */
  areas?: boolean;
  /** Where the area shapes come from: a URL to areas.geojson, or inline (default, about 50 KB). */
  areasData?: string;
}

export const DEFAULT_FONTS = {
  regular: ["Plus Jakarta Sans Regular"],
  bold: ["Plus Jakarta Sans SemiBold"],
};

export const MAP_ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · © <a href="https://openmaptiles.org/">OpenMapTiles</a>';

/** Nairobi, for the first view. [lng, lat]. */
export const NAIROBI_CENTER: [number, number] = [36.8, -1.282];

type Layer = Record<string, unknown> & { id: string; type: string };

/** Build the style object. Pass it to `new maplibregl.Map({ style })`. */
export function buildMapStyle(opts: MapStyleOptions): Record<string, unknown> & { layers: Layer[] } {
  const c = PALETTES[opts.theme];
  const f = opts.fonts ?? DEFAULT_FONTS;
  const omt = "openmaptiles";
  const ramp = (pairs: [number, number][]) => ["interpolate", ["exponential", 1.4], ["zoom"], ...pairs.flat()];
  const road = (classes: string[]) => ["all", ["match", ["get", "class"], classes, true, false], ["!=", ["get", "brunnel"], "tunnel"]];

  const MOTORWAY = ["motorway", "trunk"];
  const MAJOR = ["primary", "secondary"];
  const MINOR = ["tertiary", "minor", "service"];

  const layers: Layer[] = [
    { id: "background", type: "background", paint: { "background-color": c.land } },
    {
      id: "landuse",
      type: "fill",
      source: omt,
      "source-layer": "landuse",
      filter: ["match", ["get", "class"], ["residential", "commercial", "retail", "industrial", "hospital", "school", "university"], true, false],
      paint: { "fill-color": c.landuse, "fill-opacity": 0.7 },
    },
    {
      id: "landcover-wood",
      type: "fill",
      source: omt,
      "source-layer": "landcover",
      filter: ["==", ["get", "class"], "wood"],
      paint: { "fill-color": c.wood },
    },
    {
      id: "landcover-grass",
      type: "fill",
      source: omt,
      "source-layer": "landcover",
      filter: ["match", ["get", "class"], ["grass", "farmland", "wetland"], true, false],
      paint: { "fill-color": c.park, "fill-opacity": 0.8 },
    },
    { id: "park", type: "fill", source: omt, "source-layer": "park", paint: { "fill-color": c.park } },
    { id: "water", type: "fill", source: omt, "source-layer": "water", paint: { "fill-color": c.water } },
    {
      id: "waterway",
      type: "line",
      source: omt,
      "source-layer": "waterway",
      paint: { "line-color": c.waterLine, "line-width": ramp([[10, 0.5], [16, 3]]) },
    },
    {
      id: "aeroway",
      type: "fill",
      source: omt,
      "source-layer": "aeroway",
      filter: ["==", ["geometry-type"], "Polygon"],
      paint: { "fill-color": c.aeroway },
    },
    {
      id: "building",
      type: "fill",
      source: omt,
      "source-layer": "building",
      minzoom: 14,
      paint: { "fill-color": c.building, "fill-outline-color": c.buildingLine },
    },
    {
      id: "path",
      type: "line",
      source: omt,
      "source-layer": "transportation",
      minzoom: 14,
      filter: ["match", ["get", "class"], ["path", "track"], true, false],
      paint: { "line-color": c.path, "line-width": 1, "line-dasharray": [2, 1.5] },
    },
    {
      id: "rail",
      type: "line",
      source: omt,
      "source-layer": "transportation",
      filter: ["==", ["get", "class"], "rail"],
      paint: { "line-color": c.rail, "line-width": ramp([[10, 0.6], [16, 2]]) },
    },
    // Casings first, then fills, so junctions join cleanly.
    {
      id: "road-major-casing",
      type: "line",
      source: omt,
      "source-layer": "transportation",
      minzoom: 11,
      filter: road([...MOTORWAY, ...MAJOR]),
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": c.roadCasing, "line-width": ramp([[11, 2], [18, 24]]) },
    },
    {
      id: "road-minor",
      type: "line",
      source: omt,
      "source-layer": "transportation",
      minzoom: 12,
      filter: road(MINOR),
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": c.roadMinor, "line-width": ramp([[12, 0.75], [18, 14]]) },
    },
    {
      id: "road-major",
      type: "line",
      source: omt,
      "source-layer": "transportation",
      minzoom: 8,
      filter: road(MAJOR),
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": c.roadMajor, "line-width": ramp([[8, 0.75], [18, 20]]) },
    },
    {
      id: "road-motorway",
      type: "line",
      source: omt,
      "source-layer": "transportation",
      minzoom: 5,
      filter: road(MOTORWAY),
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": c.roadMotorway, "line-width": ramp([[5, 0.75], [18, 22]]) },
    },
    {
      id: "boundary",
      type: "line",
      source: omt,
      "source-layer": "boundary",
      filter: ["<=", ["get", "admin_level"], 4],
      paint: { "line-color": c.boundary, "line-width": 1, "line-dasharray": [3, 2] },
    },
  ];

  if (opts.areas !== false) {
    layers.push(
      {
        id: "areas-launch-fill",
        type: "fill",
        source: "areas",
        filter: ["==", ["get", "kind"], "launch"],
        paint: { "fill-color": c.areaFill, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 10, 0.1, 15, 0.03] },
      },
      {
        id: "areas-launch-line",
        type: "line",
        source: "areas",
        filter: ["==", ["get", "kind"], "launch"],
        paint: { "line-color": c.areaLine, "line-opacity": 0.6, "line-width": ramp([[10, 1], [16, 2.5]]) },
      },
      {
        id: "areas-ward-line",
        type: "line",
        source: "areas",
        minzoom: 11,
        filter: ["==", ["get", "kind"], "ward"],
        paint: { "line-color": c.boundary, "line-opacity": 0.5, "line-width": 0.75, "line-dasharray": [2, 2] },
      },
    );
  }

  layers.push(
    {
      id: "label-water",
      type: "symbol",
      source: omt,
      "source-layer": "water_name",
      layout: { "text-field": ["get", "name"], "text-font": f.regular, "text-size": 12 },
      paint: { "text-color": c.labelWater, "text-halo-color": c.labelHalo, "text-halo-width": 1 },
    },
    {
      id: "label-road",
      type: "symbol",
      source: omt,
      "source-layer": "transportation_name",
      minzoom: 13,
      layout: {
        "symbol-placement": "line",
        "text-field": ["get", "name"],
        "text-font": f.regular,
        "text-size": ramp([[13, 10], [18, 14]]),
      },
      paint: { "text-color": c.labelRoad, "text-halo-color": c.labelHalo, "text-halo-width": 1.5 },
    },
    {
      id: "label-place-minor",
      type: "symbol",
      source: omt,
      "source-layer": "place",
      minzoom: 12,
      filter: ["match", ["get", "class"], ["suburb", "neighbourhood", "quarter"], true, false],
      layout: { "text-field": ["get", "name"], "text-font": f.regular, "text-size": 12, "text-max-width": 8 },
      paint: { "text-color": c.labelRoad, "text-halo-color": c.labelHalo, "text-halo-width": 1.5 },
    },
  );

  if (opts.areas !== false) {
    layers.push({
      id: "label-area",
      type: "symbol",
      source: "area-labels",
      maxzoom: 15,
      filter: ["==", ["get", "kind"], "launch"],
      layout: {
        "text-field": ["get", "name"],
        "text-font": f.bold,
        "text-size": ["interpolate", ["linear"], ["zoom"], 10, 12, 14, 16],
        "text-letter-spacing": 0.02,
      },
      paint: { "text-color": c.areaLabel, "text-halo-color": c.labelHalo, "text-halo-width": 2 },
    });
  }

  layers.push({
    id: "label-place-major",
    type: "symbol",
    source: omt,
    "source-layer": "place",
    filter: ["match", ["get", "class"], ["city", "town"], true, false],
    layout: { "text-field": ["get", "name"], "text-font": f.bold, "text-size": ["interpolate", ["linear"], ["zoom"], 6, 12, 12, 18] },
    paint: { "text-color": c.labelPlace, "text-halo-color": c.labelHalo, "text-halo-width": 2 },
  });

  const vector: Record<string, unknown> =
    "url" in opts.tiles
      ? { type: "vector", url: opts.tiles.url, attribution: MAP_ATTRIBUTION }
      : { type: "vector", tiles: opts.tiles.tiles, maxzoom: opts.tiles.maxzoom ?? 14, attribution: MAP_ATTRIBUTION };

  const sources: Record<string, unknown> = { [omt]: vector };
  if (opts.areas !== false) {
    sources.areas = { type: "geojson", data: opts.areasData ?? AREAS_GEOJSON, attribution: AREA_ATTRIBUTION };
    sources["area-labels"] = {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: AREAS_GEOJSON.features.map((a) => ({
          type: "Feature",
          properties: { id: a.properties.id, name: a.properties.name, kind: a.properties.kind },
          geometry: { type: "Point", coordinates: a.properties.label },
        })),
      },
    };
  }

  return {
    version: 8,
    name: `Tonightly ${opts.theme}`,
    metadata: { "tonightly:theme": opts.theme, "tonightly:schema": "openmaptiles-3" },
    center: NAIROBI_CENTER,
    zoom: 12,
    glyphs: opts.glyphs,
    sources,
    layers,
  };
}
