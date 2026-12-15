import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildV3, resolveMix } from "../scripts/v3.mjs";
import { tokens as v2 } from "../src/v2";
import { ART_NAMES, ART_SVG, kitV3 } from "../src/v3";

const root = resolve(import.meta.dirname, "../../..");
const here = (p: string) => readFileSync(resolve(import.meta.dirname, "../src/v3", p), "utf8");

describe("kit v3 roles (prototype v3)", () => {
  it("generated files match design/prototype-v3 (run `pnpm generate` if this fails)", () => {
    const v3 = buildV3(root);
    expect(here("generated.ts")).toBe(v3.ts);
    expect(here("tokens.css")).toBe(v3.css);
    expect(here("art.ts")).toBe(v3.art);
  });

  it("reads color-mix with transparent as the colour at that alpha", () => {
    expect(resolveMix("color-mix(in srgb,#17181C 7%,transparent)")).toBe("#17181C12");
    expect(resolveMix("color-mix(in srgb,#FFFFFF 78%,transparent)")).toBe("#FFFFFFC7");
    expect(resolveMix("#2457F5")).toBe("#2457F5");
  });

  it("has a light and a dark value for every role", () => {
    expect(Object.keys(kitV3.theme.dark).sort()).toEqual(Object.keys(kitV3.theme.light).sort());
  });

  it("keeps brand v2's fixed roles where v3 repeats them", () => {
    for (const name of ["light", "dark"] as const) {
      const brand = v2.theme[name] as Record<string, string>;
      for (const [k, v] of Object.entries(kitV3.theme[name])) if (k in brand) expect([k, v]).toEqual([k, brand[k]]);
    }
  });

  it("dark is grey, never black", () => {
    for (const k of ["card", "card-raised", "sheet", "skel"] as const) expect(kitV3.theme.dark[k]).not.toMatch(/^#000000/);
  });

  it("art: all 13 files, each under 4 KB, no remote links, no script", () => {
    const files = readdirSync(resolve(root, "design/prototype-v3/art")).filter((f) => f.endsWith(".svg"));
    expect(ART_NAMES).toHaveLength(13);
    expect(ART_NAMES.sort()).toEqual(files.map((f) => f.replace(".svg", "")).sort());
    for (const n of ART_NAMES) {
      const svg = ART_SVG[n];
      expect(svg.length, n).toBeLessThan(4096);
      expect(svg.startsWith("<svg"), n).toBe(true);
      expect(svg, n).not.toMatch(/<script|https?:\/\/(?!www\.w3\.org)|href="http/);
    }
  });

  it("lamp amber is in the art palette only, never a UI role", () => {
    expect(kitV3.art.lamp).toBe("#FFB547");
    expect(Object.values(kitV3.theme.light)).not.toContain("#FFB547");
  });
});
