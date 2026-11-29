// Copies the stylesheets into dist: tokens.css alone, and styles.css = tokens + kit.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tokens = readFileSync(resolve(pkg, "src/styles/tokens.css"), "utf8");
const kit = readFileSync(resolve(pkg, "src/styles/kit.css"), "utf8");
mkdirSync(resolve(pkg, "dist"), { recursive: true });
writeFileSync(resolve(pkg, "dist/tokens.css"), tokens);
writeFileSync(resolve(pkg, "dist/styles.css"), `${tokens}\n${kit}`);
console.log("Wrote dist/tokens.css and dist/styles.css");
