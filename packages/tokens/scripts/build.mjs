import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCss, buildTs } from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, "../../../brand/tokens.json");
const tree = JSON.parse(readFileSync(source, "utf8"));

writeFileSync(resolve(here, "../src/generated.ts"), buildTs(tree));
writeFileSync(resolve(here, "../src/tokens.css"), buildCss(tree));
console.log("tokens: wrote src/generated.ts and src/tokens.css");
