/**
 * Writes the sample posters and pages to `assets/`. Run after changing
 * `src/media.ts` and commit the result. A test fails if they drift.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildWorld } from "../world.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../assets");
const world = buildWorld();
for (const [path, content] of Object.entries(world.files)) {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}
writeFileSync(join(root, "posters.json"), JSON.stringify(world.posters, null, 2) + "\n");
writeFileSync(join(root, "pages.json"), JSON.stringify(world.pages, null, 2) + "\n");
console.log(`Wrote ${Object.keys(world.files).length} files to ${root}`);
