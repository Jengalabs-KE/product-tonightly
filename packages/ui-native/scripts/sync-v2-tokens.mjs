// Copies the brand v2 tokens (packages/tokens/src/v2/generated.ts, built from brand/v2/tokens.json)
// into src/v2/tokens.ts, so the kit has no build-time dependency. --check fails when the copy is stale.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const from = resolve(pkg, "../tokens/src/v2/generated.ts");
const to = resolve(pkg, "src/v2/tokens.ts");
const want = `// Copy of packages/tokens/src/v2/generated.ts (run \`pnpm tokens:v2\`). Do not edit.\n${readFileSync(from, "utf8")}`;
if (process.argv.includes("--check")) {
  if (readFileSync(to, "utf8") !== want) {
    console.error("src/v2/tokens.ts is out of date: run pnpm tokens:v2");
    process.exit(1);
  }
} else {
  writeFileSync(to, want);
  console.log("Wrote src/v2/tokens.ts");
}
