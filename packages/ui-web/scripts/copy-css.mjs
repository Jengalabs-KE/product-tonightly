// Copies the stylesheets into dist: tokens.css alone, styles.css = tokens + kit, v2.css = v2 tokens + v2 kit.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tokens = readFileSync(resolve(pkg, "src/styles/tokens.css"), "utf8");
const kit = readFileSync(resolve(pkg, "src/styles/kit.css"), "utf8");
mkdirSync(resolve(pkg, "dist"), { recursive: true });
writeFileSync(resolve(pkg, "dist/tokens.css"), tokens);
writeFileSync(resolve(pkg, "dist/styles.css"), `${tokens}\n${kit}`);
// v2 kit (prototype v2): its tokens scoped to .p2, then its components.
const v2 = readFileSync(resolve(pkg, "src/v2/tokens.css"), "utf8") + "\n" + readFileSync(resolve(pkg, "src/v2/v2.css"), "utf8");
writeFileSync(resolve(pkg, "dist/v2.css"), v2);
console.log("Wrote dist/tokens.css, dist/styles.css and dist/v2.css");
