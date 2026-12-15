// Copies the brand v2 tokens (packages/tokens/src/v2/generated.ts, built from brand/v2/tokens.json) into src/v2/tokens.ts,
// and the kit v3 roles and art set (packages/tokens/src/v3, from prototype v3, approved 13 Dec 2026) into
// src/v2/kitV3.ts and src/v2/art.ts, so the kit has no build-time dependency. --check fails when a copy is stale.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const copies = [
  ["v2/generated.ts", "src/v2/tokens.ts"],
  ["v3/generated.ts", "src/v2/kitV3.ts"],
  ["v3/art.ts", "src/v2/art.ts"],
].map(([from, to]) => [resolve(pkg, to), `// Copy of packages/tokens/src/${from} (run \`pnpm tokens:v2\`). Do not edit.\n${readFileSync(resolve(pkg, "../tokens/src", from), "utf8")}`]);
if (process.argv.includes("--check")) {
  const stale = copies.filter(([to, want]) => { try { return readFileSync(to, "utf8") !== want; } catch { return true; } });
  if (stale.length) {
    console.error(`Out of date: ${stale.map(([p]) => p).join(", ")}. Run pnpm tokens:v2`);
    process.exit(1);
  }
} else {
  for (const [to, want] of copies) writeFileSync(to, want);
  console.log("Wrote src/v2/tokens.ts, src/v2/kitV3.ts and src/v2/art.ts");
}
