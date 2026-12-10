// Builds the gallery page into gallery/dist (open gallery/dist/index.html, or npm run gallery:serve).
import { build } from "esbuild";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(pkg, "gallery/dist");
mkdirSync(out, { recursive: true });
await build({
  entryPoints: [resolve(pkg, "src/gallery/main.tsx")],
  bundle: true,
  format: "esm",
  jsx: "automatic",
  minify: true,
  outfile: resolve(out, "gallery.js"),
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "warning",
});
// v1 kit CSS, then the v2 kit (its rules are all scoped under .p2, so the two live side by side).
const css = ["src/styles/tokens.css", "src/styles/kit.css", "src/v2/tokens.css", "src/v2/v2.css"].map((f) => readFileSync(resolve(pkg, f), "utf8")).join("\n");
writeFileSync(resolve(out, "styles.css"), css);
copyFileSync(resolve(pkg, "gallery/index.html"), resolve(out, "index.html"));
console.log("Gallery built in gallery/dist");
