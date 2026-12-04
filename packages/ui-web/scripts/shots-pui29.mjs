// Screenshots of the kit controls and states (UI plan row pui29) from the web kit: two boards per
// theme at 390 by 844 and 1440 by 900 (controls: chips, segmented, field, switch, stepper; states: notice, error, offline, toast,
// step bar, tags), into .shots/pui29 as web-<width>-<controls|states>-<light|dark>.png. Same way as shots-pui04.mjs:
// an esbuild bundle, a local server on a preview port (5180 to 5189), the machine's
// Chromium. The server runs inside this process and stops with it.
//   node packages/ui-web/scripts/shots-pui29.mjs        (PORT=5187 by default)
import { build } from "esbuild";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(pkg, "../../.shots/pui29");
const port = Number(process.env.PORT ?? 5187);
if (!(port >= 5180 && port <= 5189)) throw new Error("Preview ports are 5180 to 5189");

const entry = `
import { createRoot } from "react-dom/client";
import { controlsStories } from "./src/v2/controlsStories";
import { StoryFrame } from "./src/v2/stories";
import { tokens } from "./src/v2/tokens";

const CONTROLS = ["Chip", "ChipRow", "Segmented", "Field", "Switch", "Stepper"];
const q = new URLSearchParams(location.search);
const theme = q.get("theme") === "dark" ? "dark" : "light";
const controls = q.get("board") === "controls";
document.body.style.background = tokens.theme[theme].bg;
const list = controlsStories.filter((s) => CONTROLS.includes(s.component) === controls);
createRoot(document.getElementById("root")).render(
  <div className="board">{list.map((s) => <div key={s.id} data-testid={"story-" + s.id}><StoryFrame story={s} theme={theme} /></div>)}</div>,
);
`;

const bundle = await build({
  stdin: { contents: entry, resolveDir: pkg, sourcefile: "shots-pui29-web-entry.tsx", loader: "tsx" },
  bundle: true,
  write: false,
  format: "esm",
  jsx: "automatic",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "warning",
});
const js = bundle.outputFiles[0].text;
const css = readFileSync(resolve(pkg, "src/v2/tokens.css"), "utf8") + "\n" + readFileSync(resolve(pkg, "src/v2/v2.css"), "utf8");
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>pui29: kit controls and states (web kit)</title><link rel="stylesheet" href="./v2.css" />
<style>html, body { margin: 0; } .board { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr)); align-items: start; } .board > * { min-width: 0; }</style></head>
<body><div id="root"></div><script type="module" src="./board.js"></script></body></html>`;

const server = createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://x").pathname;
  if (path === "/") return res.writeHead(200, { "content-type": "text/html" }).end(html);
  if (path === "/v2.css") return res.writeHead(200, { "content-type": "text/css" }).end(css);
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
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 }, deviceScaleFactor: width === 390 ? 2 : 1 });
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("request", (r) => { if (!r.url().startsWith(`http://127.0.0.1:${port}/`)) errors.push(`network call: ${r.url()}`); });
    for (const board of ["controls", "states"]) {
      for (const theme of ["light", "dark"]) {
        await page.goto(`http://127.0.0.1:${port}/?board=${board}&theme=${theme}`, { waitUntil: "networkidle" });
        await page.waitForSelector('[data-testid^="story-"]');
        await page.evaluate(() => document.fonts?.ready);
        await page.screenshot({ path: resolve(out, `web-${width}-${board}-${theme}.png`), fullPage: true, animations: "disabled" });
      }
    }
    await page.close();
  }
} finally {
  await browser?.close();
  server.close();
}
if (errors.length) {
  console.error("Page errors:\n" + errors.join("\n"));
  process.exitCode = 1;
}
console.log("Wrote 8 shots to .shots/pui29");
