// Synthetic vector tiles in the OpenMapTiles schema, for checking how the style
// draws each layer. Shapes are a made-up test pattern, NOT real geography.
import geojsonvt from "geojson-vt";
import vtpbf from "vt-pbf";

const [lng0, lat0] = [36.79, -1.285];
const d = 0.004;
const line = (cls, coords, extra = {}) => ({ type: "Feature", properties: { class: cls, ...extra }, geometry: { type: "LineString", coordinates: coords } });
const poly = (cls, x0, y0, x1, y1, extra = {}) => ({
  type: "Feature",
  properties: { class: cls, ...extra },
  geometry: { type: "Polygon", coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] },
});

const classes = ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service", "path", "rail"];
const layers = {
  transportation: classes.map((cls, i) => line(cls, [[lng0 - 0.05, lat0 + 0.02 - i * d], [lng0 + 0.05, lat0 + 0.02 - i * d]])),
  water: [poly("lake", lng0 - 0.045, lat0 - 0.035, lng0 - 0.02, lat0 - 0.02)],
  waterway: [line("river", [[lng0 - 0.05, lat0 - 0.04], [lng0 + 0.05, lat0 - 0.03]])],
  park: [poly("park", lng0 - 0.015, lat0 - 0.035, lng0 + 0.01, lat0 - 0.02)],
  landcover: [poly("wood", lng0 + 0.015, lat0 - 0.035, lng0 + 0.04, lat0 - 0.02)],
  landuse: [poly("residential", lng0 - 0.05, lat0 + 0.025, lng0 + 0.05, lat0 + 0.045)],
  building: Array.from({ length: 12 }, (_, i) => poly("building", lng0 - 0.04 + i * 0.006, lat0 + 0.03, lng0 - 0.036 + i * 0.006, lat0 + 0.034)),
  aeroway: [poly("aerodrome", lng0 + 0.045, lat0 - 0.035, lng0 + 0.07, lat0 - 0.02)],
};

const indexes = Object.fromEntries(
  Object.entries(layers).map(([name, features]) => [name, geojsonvt({ type: "FeatureCollection", features }, { maxZoom: 14, indexMaxZoom: 14, tolerance: 1 })]),
);

export function syntheticTile(z, x, y) {
  const out = {};
  for (const [name, idx] of Object.entries(indexes)) {
    const t = idx.getTile(z, x, y);
    if (t) out[name] = t;
  }
  return Buffer.from(vtpbf.fromGeojsonVt(out, { version: 2 }));
}
