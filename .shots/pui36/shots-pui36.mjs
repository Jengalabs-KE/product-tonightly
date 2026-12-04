// Screenshots of the day picker and the area picker (UI plan row pui36), one image per story per theme at 390 wide,
// from the phone kit's web preview (react-native-web) and from the web kit, into .shots/pui36 as
// <native|web>-<Component>-<state>-<light|dark>.png. Made the way packages/*/scripts/shots-pui29.mjs does it:
// an esbuild bundle, a local server on a preview port (5180 to 5189), the machine's Chromium. No network call.
//   node .shots/pui36/shots-pui36.mjs native      (PORT=5186 by default)
//   node .shots/pui36/shots-pui36.mjs web         (PORT=5187 by default)
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const kit = process.argv[2];
if (kit !== "native" && kit !== "web") throw new Error("Say which kit: native or web");
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const pkg = resolve(root, kit === "native" ? "packages/ui-native" : "packages/ui-web");
const out = resolve(root, ".shots/pui36");
const port = Number(process.env.PORT ?? (kit === "native" ? 5186 : 5187));
if (!(port >= 5180 && port <= 5189)) throw new Error("Preview ports are 5180 to 5189");

const { build } = createRequire(resolve(pkg, "package.json"))("esbuild");

const entry = kit === "native" ? `
import { createRoot } from "react-dom/client";
import { View } from "react-native";
import { pickerStories, StoryFrame } from "./src/v2/stories";
import { themeColors } from "./src/v2/theme";
const q = new URLSearchParams(location.search);
const theme = q.get("theme") === "dark" ? "dark" : "light";
document.body.style.background = themeColors[theme].bg;
const story = pickerStories.find((s) => s.id === q.get("story"));
createRoot(document.getElementById("root")).render(story ? <View testID="story"><StoryFrame story={story} theme={theme} /></View> : null);
` : `
import { createRoot } from "react-dom/client";
import { pickerStories, StoryFrame } from "./src/v2/stories";
import { tokens } from "./src/v2/tokens";
const q = new URLSearchParams(location.search);
const theme = q.get("theme") === "dark" ? "dark" : "light";
document.body.style.background = tokens.theme[theme].bg;
const story = pickerStories.find((s) => s.id === q.get("story"));
createRoot(document.getElementById("root")).render(story ? <div data-testid="story"><StoryFrame story={story} theme={theme} /></div> : null);
`;

const bundle = await build({
  stdin: { contents: entry, resolveDir: pkg, sourcefile: "shots-pui36-entry.tsx", loader: "tsx" },
  bundle: true,
  write: false,
  format: "esm",
  jsx: "automatic",
  minify: true,
  ...(kit === "native" ? {
    alias: { "react-native": resolve(pkg, "gallery/rn-web-shim.js"), "@react-native/assets-registry/registry": resolve(pkg, "test/stubs/assets-registry.js") },
    resolveExtensions: [".web.tsx", ".web.ts", ".web.js", ".tsx", ".ts", ".js", ".jsx", ".json"],
    mainFields: ["module", "main"],
    define: { "process.env.NODE_ENV": '"production"', __DEV__: "false", global: "globalThis" },
    loader: { ".js": "jsx" },
  } : { define: { "process.env.NODE_ENV": '"production"' } }),
  logLevel: "warning",
});
const js = bundle.outputFiles[0].text;
const css = kit === "web" ? readFileSync(resolve(pkg, "src/v2/tokens.css"), "utf8") + "\n" + readFileSync(resolve(pkg, "src/v2/v2.css"), "utf8") : "";
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>pui36: day and area pickers (${kit} kit)</title>${kit === "web" ? '<link rel="stylesheet" href="./v2.css" />' : ""}<style>html, body { margin: 0; }</style></head>
<body><div id="root"></div><script type="module" src="./board.js"></script></body></html>`;

const server = createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://x").pathname;
  if (path === "/") return res.writeHead(200, { "content-type": "text/html" }).end(html);
  if (path === "/v2.css") return res.writeHead(200, { "content-type": "text/css" }).end(css);
  if (path === "/board.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(js);
  res.writeHead(404).end("Not found");
});
await new Promise((ok, fail) => server.once("error", fail).listen(port, "127.0.0.1", ok));

const ids = [
  "DayPicker-today", "DayPicker-picked", "DayPicker-past-refused", "DayPicker-empty",
  "AreaPicker-near-me", "AreaPicker-area", "AreaPicker-all-of-the-city", "AreaPicker-location-off", "AreaPicker-location-ask", "AreaPicker-search", "AreaPicker-few-areas",
];
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? "playwright");
mkdirSync(out, { recursive: true });
const errors = [];
let browser;
let count = 0;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("request", (r) => { if (!r.url().startsWith(`http://127.0.0.1:${port}/`)) errors.push(`network call: ${r.url()}`); });
  for (const id of ids) {
    for (const theme of ["light", "dark"]) {
      await page.goto(`http://127.0.0.1:${port}/?story=${id}&theme=${theme}`, { waitUntil: "networkidle" });
      await page.waitForSelector('[data-testid="story"]');
      await page.evaluate(() => document.fonts?.ready);
      await page.screenshot({ path: resolve(out, `${kit}-${id}-${theme}.png`), fullPage: true, animations: "disabled" });
      count += 1;
    }
  }
} finally {
  await browser?.close();
  server.close();
}
if (errors.length) {
  console.error("Page errors:\n" + errors.join("\n"));
  process.exitCode = 1;
}
console.log(`Wrote ${count} shots to .shots/pui36`);
