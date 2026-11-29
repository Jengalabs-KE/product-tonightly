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
const css = readFileSync(resolve(pkg, "src/styles/tokens.css"), "utf8") + "\n" + readFileSync(resolve(pkg, "src/styles/kit.css"), "utf8");
writeFileSync(resolve(out, "styles.css"), css);
copyFileSync(resolve(pkg, "gallery/index.html"), resolve(out, "index.html"));
console.log("Gallery built in gallery/dist");
