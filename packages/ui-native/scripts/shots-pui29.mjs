// Screenshots of the kit controls and states (UI plan row pui29) from the phone kit's web preview: two boards per
// theme at 390 by 844 (controls: chips, segmented, field, switch, stepper; states: notice, error, offline, toast,
// step bar, tags), into .shots/pui29 as native-<controls|states>-<light|dark>.png. Same way as shots-pui04.mjs:
// an esbuild bundle through react-native-web, a local server on a preview port (5180 to 5189), the machine's
// Chromium. The server runs inside this process and stops with it.
//   node packages/ui-native/scripts/shots-pui29.mjs        (PORT=5186 by default)
import { build } from "esbuild";
import { mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(pkg, "../../.shots/pui29");
const port = Number(process.env.PORT ?? 5186);
if (!(port >= 5180 && port <= 5189)) throw new Error("Preview ports are 5180 to 5189");

const entry = `
import { createRoot } from "react-dom/client";
import { View } from "react-native";
import { controlsStories } from "./src/v2/controlsStories";
import { StoryFrame } from "./src/v2/stories";
import { themeColors } from "./src/v2/theme";

const CONTROLS = ["Chip", "ChipRow", "Segmented", "Field", "Switch", "Stepper"];
const q = new URLSearchParams(location.search);
const theme = q.get("theme") === "dark" ? "dark" : "light";
const controls = q.get("board") === "controls";
document.body.style.background = themeColors[theme].bg;
const list = controlsStories.filter((s) => CONTROLS.includes(s.component) === controls);
createRoot(document.getElementById("root")).render(
  <View>{list.map((s) => <View key={s.id} testID={"story-" + s.id}><StoryFrame story={s} theme={theme} /></View>)}</View>,
);
`;

const bundle = await build({
  stdin: { contents: entry, resolveDir: pkg, sourcefile: "shots-pui29-entry.tsx", loader: "tsx" },
  bundle: true,
  write: false,
  format: "esm",
  jsx: "automatic",
  minify: true,
  alias: { "react-native": resolve(pkg, "gallery/rn-web-shim.js"), "@react-native/assets-registry/registry": resolve(pkg, "test/stubs/assets-registry.js") },
  resolveExtensions: [".web.tsx", ".web.ts", ".web.js", ".tsx", ".ts", ".js", ".jsx", ".json"],
  mainFields: ["module", "main"],
  define: { "process.env.NODE_ENV": '"production"', __DEV__: "false", global: "globalThis" },
  loader: { ".js": "jsx" },
  logLevel: "warning",
});
const js = bundle.outputFiles[0].text;
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>pui29: kit controls and states (phone kit preview)</title><style>html, body { margin: 0; }</style></head>
<body><div id="root"></div><script type="module" src="./board.js"></script></body></html>`;

const server = createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://x").pathname;
  if (path === "/") return res.writeHead(200, { "content-type": "text/html" }).end(html);
  if (path === "/board.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(js);
  res.writeHead(404).end("Not found");
});
await new Promise((ok, fail) => server.once("error", fail).listen(port, "127.0.0.1", ok));

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? "playwright");
mkdirSync(out, { recursive: true });
const errors = [];
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("request", (r) => { if (!r.url().startsWith(`http://127.0.0.1:${port}/`)) errors.push(`network call: ${r.url()}`); });
  for (const board of ["controls", "states"]) {
    for (const theme of ["light", "dark"]) {
      await page.goto(`http://127.0.0.1:${port}/?board=${board}&theme=${theme}`, { waitUntil: "networkidle" });
      await page.waitForSelector('[data-testid^="story-"]');
      await page.evaluate(() => document.fonts?.ready);
      await page.screenshot({ path: resolve(out, `native-${board}-${theme}.png`), fullPage: true, animations: "disabled" });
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
console.log("Wrote 4 shots to .shots/pui29");
