/**
 * Writes style/light.json and style/dark.json, with placeholder hosts.
 * Run: npm run build:style. At deploy, replace TILES_HOST with the tile host.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { test } from "vitest";
import { buildMapStyle } from "../src/style.js";

export const STATIC_OPTIONS = {
  tiles: { url: "pmtiles://https://TILES_HOST/kenya.pmtiles" },
  glyphs: "https://TILES_HOST/fonts/{fontstack}/{range}.pbf",
  areasData: "https://TILES_HOST/areas.geojson",
};

test("write static styles", () => {
  mkdirSync(new URL("../style/", import.meta.url), { recursive: true });
  for (const theme of ["light", "dark"] as const) {
    const style = buildMapStyle({ theme, ...STATIC_OPTIONS });
    writeFileSync(new URL(`../style/${theme}.json`, import.meta.url), JSON.stringify(style, null, 2) + "\n");
  }
});
