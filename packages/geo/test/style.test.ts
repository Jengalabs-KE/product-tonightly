import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { BRAND_COLOURS } from "../src/generated/brand.js";
import { PALETTES, buildMapStyle, mix, type MapTheme } from "../src/style.js";

const THEMES: MapTheme[] = ["light", "dark"];
const opts = { tiles: { url: "pmtiles://https://tiles.test/kenya.pmtiles" }, glyphs: "https://tiles.test/fonts/{fontstack}/{range}.pbf" };

/** WCAG relative-luminance contrast ratio. */
function contrast(a: string, b: string): number {
  const lum = (h: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

describe("map style", () => {
  it.each(THEMES)("%s passes the MapLibre style spec", (theme) => {
    const errors = validateStyleMin(buildMapStyle({ theme, ...opts }) as never);
    expect(errors.map((e) => e.message)).toEqual([]);
  });

  it("also validates with tile templates and without areas", () => {
    const style = buildMapStyle({ theme: "dark", tiles: { tiles: ["https://t.test/{z}/{x}/{y}.pbf"] }, glyphs: opts.glyphs, areas: false });
    expect(validateStyleMin(style as never)).toEqual([]);
    expect(style.layers.some((l) => l.id.startsWith("areas"))).toBe(false);
  });

  it("uses only colours from the palette", () => {
    for (const theme of THEMES) {
      const allowed = new Set(Object.values(PALETTES[theme]));
      const found = JSON.stringify(buildMapStyle({ theme, ...opts }).layers).match(/#[0-9A-Fa-f]{6}/g) ?? [];
      for (const c of found) expect(allowed.has(c), `${theme}: ${c}`).toBe(true);
    }
  });

  it("light and dark differ, and dark never uses pure black", () => {
    expect(PALETTES.dark.land).not.toBe(PALETTES.light.land);
    expect(Object.values(PALETTES.dark)).not.toContain("#000000");
  });

  it.each(THEMES)("%s labels meet 4.5:1 contrast on land and on their halo", (theme) => {
    const p = PALETTES[theme];
    for (const key of ["labelPlace", "labelRoad", "areaLabel"] as const) {
      expect(contrast(p[key], p.land), key).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p[key], p.labelHalo), key).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("mixes colours", () => {
    expect(mix("#000000", "#FFFFFF", 0.5)).toBe("#808080");
    expect(mix("#5B2EDB", "#FFFFFF", 0)).toBe("#5B2EDB");
  });

  it("matches brand/tokens.json (fails if the brand changes and build:brand was not run)", () => {
    const url = new URL("../../../brand/tokens.json", import.meta.url);
    if (!existsSync(url)) return; // package copied out of the repo
    const tokens = JSON.parse(readFileSync(url, "utf8"));
    for (const group of ["brand", "neutral", "status"]) {
      for (const [k, v] of Object.entries(tokens.color[group] as Record<string, { $value: string }>)) {
        expect(BRAND_COLOURS[k as keyof typeof BRAND_COLOURS], k).toBe(v.$value);
      }
    }
  });

  it("static style files are up to date", () => {
    for (const theme of THEMES) {
      const url = new URL(`../style/${theme}.json`, import.meta.url);
      expect(existsSync(url), `${theme}.json missing: run npm run build:style`).toBe(true);
      const file = JSON.parse(readFileSync(url, "utf8"));
      expect(validateStyleMin(file)).toEqual([]);
      const fresh = buildMapStyle({
        theme,
        tiles: { url: "pmtiles://https://TILES_HOST/kenya.pmtiles" },
        glyphs: "https://TILES_HOST/fonts/{fontstack}/{range}.pbf",
        areasData: "https://TILES_HOST/areas.geojson",
      });
      expect(file).toEqual(JSON.parse(JSON.stringify(fresh)));
    }
  });
});
