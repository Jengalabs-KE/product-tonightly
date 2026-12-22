// Builds a browser preview of the native gallery into gallery/dist, through react-native-web
// (react-native is aliased to react-native-web and .web.* files win, as in Expo's web build).
import { build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";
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
  alias: { "react-native": resolve(pkg, "gallery/rn-web-shim.js"), "@react-native/assets-registry/registry": resolve(pkg, "test/stubs/assets-registry.js") },
  resolveExtensions: [".web.tsx", ".web.ts", ".web.js", ".tsx", ".ts", ".js", ".jsx", ".json"],
  mainFields: ["module", "main"],
  define: { "process.env.NODE_ENV": '"production"', "process.env": "{}", __DEV__: "false", global: "globalThis" },
  loader: { ".js": "jsx" },
  logLevel: "warning",
});
copyFileSync(resolve(pkg, "gallery/index.html"), resolve(out, "index.html"));
console.log("Gallery built in gallery/dist");
