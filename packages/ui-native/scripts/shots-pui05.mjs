// Screenshots for UI plan row pui05 (the Tilly button and the Tilly sheet): every story, light and dark,
// at 390 by 844, into .shots/pui05/ at the repo root.
//
//   node packages/ui-native/scripts/shots-pui05.mjs
//
// It works the same way as build-gallery.mjs and shots.mjs: an esbuild bundle of the v2 StoryFrame through
// react-native-web, a local server for the run, and the machine's Playwright Chromium. It builds into a
// temp folder (never gallery/dist), serves on a preview port (5180 to 5189, default 5185, PORT to change)
// and stops its own server when it is done.
import { build } from "esbuild";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(pkg, "../../.shots/pui05");
const port = Number(process.env.PORT ?? 5185);
if (!(port >= 5180 && port <= 5189)) throw new Error(`Preview ports are 5180 to 5189; got ${port}`);

const STORIES = [
  "TillyButton-default",
  "TillySheet-closed",
  "TillySheet-context",
  "TillySheet-tray",
  "TillySheet-typing",
  "TillySheet-listening",
  "TillySheet-no-voice",
];
const THEMES = ["light", "dark"];

// One story in one theme, picked by the query string: /?story=TillySheet-tray&theme=dark
const ENTRY = `
import { createRoot } from "react-dom/client";
import { StoryFrame, stories } from "./stories";
import { themeColors } from "./theme";
const q = new URLSearchParams(location.search);
const theme = q.get("theme") === "dark" ? "dark" : "light";
const story = stories.find((s) => s.id === q.get("story"));
document.body.style.background = themeColors[theme].bg;
if (story) createRoot(document.getElementById("root")).render(<StoryFrame story={story} theme={theme} />);
document.documentElement.dataset.story = story ? "ready" : "missing";
`;
const HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>pui05 stories</title><style>html, body { margin: 0; }</style></head><body><div id="root"></div><script type="module" src="/bundle.js"></script></body></html>`;

const dist = mkdtempSync(join(tmpdir(), "pui05-shots-"));
let server;
let browser;
try {
  await build({
    stdin: { contents: ENTRY, resolveDir: resolve(pkg, "src/v2"), sourcefile: "pui05-entry.tsx", loader: "tsx" },
    bundle: true,
    format: "esm",
    jsx: "automatic",
    minify: true,
    outfile: join(dist, "bundle.js"),
    alias: { "react-native": resolve(pkg, "gallery/rn-web-shim.js"), "@react-native/assets-registry/registry": resolve(pkg, "test/stubs/assets-registry.js") },
    resolveExtensions: [".web.tsx", ".web.ts", ".web.js", ".tsx", ".ts", ".js", ".jsx", ".json"],
    mainFields: ["module", "main"],
    define: { "process.env.NODE_ENV": '"production"', __DEV__: "false", global: "globalThis" },
    loader: { ".js": "jsx" },
    logLevel: "warning",
  });
  const bundle = readFileSync(join(dist, "bundle.js"));

  server = createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://x").pathname;
    if (path === "/bundle.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(bundle);
    if (path === "/") return res.writeHead(200, { "content-type": "text/html" }).end(HTML);
    res.writeHead(404).end("Not found");
  });
  await new Promise((ok, fail) => server.once("error", fail).listen(port, "127.0.0.1", ok));

  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? "playwright");
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  mkdirSync(out, { recursive: true });
  const errors = [];
  let count = 0;
  for (const theme of THEMES) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, colorScheme: theme });
    page.on("pageerror", (e) => errors.push(`${theme}: ${e}`));
    for (const id of STORIES) {
      await page.goto(`http://127.0.0.1:${port}/?story=${id}&theme=${theme}`, { waitUntil: "load" });
      await page.waitForFunction(() => document.documentElement.dataset.story);
      const state = await page.evaluate(() => document.documentElement.dataset.story);
      if (state !== "ready") throw new Error(`No story ${id}`);
      await page.evaluate(() => document.fonts?.ready);
      await page.waitForTimeout(150);
      await page.screenshot({ path: resolve(out, `${id}-${theme}.png`), animations: "disabled" });
      count++;
    }
    await page.close();
  }
  if (errors.length) throw new Error("Page errors:\n" + errors.join("\n"));
  console.log(`Wrote ${count} shots to .shots/pui05 (390 by 844)`);
} finally {
  await browser?.close();
  await new Promise((done) => (server ? server.close(done) : done()));
  rmSync(dist, { recursive: true, force: true });
}
