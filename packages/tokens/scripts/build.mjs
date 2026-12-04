import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCss, buildTs } from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => JSON.parse(readFileSync(resolve(here, "../../..", p), "utf8"));

// Brand v1 (the current apps still read this), bridged to v2 colours and motion
// (design fix spec 4 Dec, decision 3): v1 names, type and spacing; Cobalt colours.
const v2src = read("brand/v2/tokens.json");
const v1 = { ...read("brand/tokens.json"), color: v2src.color, theme: v2src.theme, motion: v2src.motion };
writeFileSync(resolve(here, "../src/generated.ts"), buildTs(v1));
writeFileSync(resolve(here, "../src/tokens.css"), buildCss(v1));

// Brand v2, Cobalt (decision 34), the tokens of prototype v2 (decision 41). Used by the v2 kits.
const V2 = "brand/v2/tokens.json";
const v2 = read(V2);
mkdirSync(resolve(here, "../src/v2"), { recursive: true });
writeFileSync(resolve(here, "../src/v2/generated.ts"), buildTs(v2, { source: V2, systemFont: true }));
writeFileSync(resolve(here, "../src/v2/tokens.css"), buildCss(v2, V2));
console.log("tokens: wrote src/generated.ts, src/tokens.css, src/v2/generated.ts and src/v2/tokens.css");
