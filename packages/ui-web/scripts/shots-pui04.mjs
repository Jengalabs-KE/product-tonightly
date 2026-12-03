// Screenshots of the good-for chip row and the buzz parts (UI plan row pui04) from the web kit: one board of
// the buzz states and one of the chip states per theme, at 390 and at 1440 wide, into .shots/pui04 as
// web-<buzz|goodfor>-<light|dark>-<390|1440>.png, plus web-measures.json (the sizes a browser gives the tap
// areas, and a check that the scrolling row does not cut a chip's tap area).
// Same way as build-gallery.mjs and shots.mjs: an esbuild bundle, a local server on a preview port (5180 to
// 5189), the machine's Chromium. Nothing is written but the files in .shots/pui04; the server runs inside this
// process and stops with it.
//   node packages/ui-web/scripts/shots-pui04.mjs        (PORT=5187 by default)
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(pkg, "../../.shots/pui04");
const port = Number(process.env.PORT ?? 5187);
if (!(port >= 5180 && port <= 5189)) throw new Error("Preview ports are 5180 to 5189");

const entry = `
import { createRoot } from "react-dom/client";
import { goodForBuzzStories } from "./src/v2/goodForBuzzStories";
import { StoryFrame } from "./src/v2/stories";
import { tokens } from "./src/v2/tokens";

const q = new URLSearchParams(location.search);
const theme = q.get("theme") === "dark" ? "dark" : "light";
const part = q.get("board") === "goodfor" ? "GoodFor" : "Buzz";
document.body.style.background = tokens.theme[theme].bg;
const list = goodForBuzzStories.filter((s) => s.component.startsWith(part));
createRoot(document.getElementById("root")).render(
  <div className="board">{list.map((s) => <div key={s.id} data-story={s.id}><StoryFrame story={s} theme={theme} /></div>)}</div>,
);
`;

const bundle = await build({
  stdin: { contents: entry, resolveDir: pkg, sourcefile: "shots-pui04-entry.tsx", loader: "tsx" },
  bundle: true,
  write: false,
  format: "esm",
  jsx: "automatic",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "warning",
});
const js = bundle.outputFiles[0].text;
// The kit's own styles, as dist/v2.css has them (tokens, then components).
const css = readFileSync(resolve(pkg, "src/v2/tokens.css"), "utf8") + "\n" + readFileSync(resolve(pkg, "src/v2/v2.css"), "utf8");
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>pui04: good-for chips and buzz (web kit)</title><link rel="stylesheet" href="./v2.css" />
<style>html, body { margin: 0; } .board { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr)); align-items: start; } .board > * { min-width: 0; }</style></head>
<body><div id="root"></div><script type="module" src="./board.js"></script></body></html>`;

const server = createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://x").pathname;
  if (path === "/") return res.writeHead(200, { "content-type": "text/html" }).end(html);
  if (path === "/board.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(js);
  if (path === "/v2.css") return res.writeHead(200, { "content-type": "text/css" }).end(css);
  res.writeHead(404).end("Not found");
});
await new Promise((ok, fail) => server.once("error", fail).listen(port, "127.0.0.1", ok));

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? "playwright");
mkdirSync(out, { recursive: true });
const errors = [];
const measures = {};
let browser;
try {
  browser = await chromium.launch();
  for (const width of [390, 1440]) {
    // 390 is a phone, drawn at 2x so the picture is sharp; 1440 is a desktop window.
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 }, deviceScaleFactor: width === 390 ? 2 : 1 });
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("request", (r) => { if (!r.url().startsWith(`http://127.0.0.1:${port}/`)) errors.push(`network call: ${r.url()}`); });
    for (const board of ["buzz", "goodfor"]) {
      for (const theme of ["light", "dark"]) {
        await page.goto(`http://127.0.0.1:${port}/?board=${board}&theme=${theme}`, { waitUntil: "networkidle" });
        await page.waitForSelector("[data-story]");
        await page.evaluate(() => document.fonts?.ready);
        await page.screenshot({ path: resolve(out, `web-${board}-${theme}-${width}.png`), fullPage: true, animations: "disabled" });
        if (theme !== "light") continue;
        measures[`${board}-${width}`] = await page.evaluate(() => {
          const size = (el) => { const r = el.getBoundingClientRect(); return { width: Math.round(r.width * 10) / 10, height: Math.round(r.height * 10) / 10 }; };
          const all = (sel) => [...document.querySelectorAll(sel)];
          const smallest = (els) => els.map(size).reduce((a, b) => ({ width: Math.min(a.width, b.width), height: Math.min(a.height, b.height) }), { width: Infinity, height: Infinity });
          const found = {
            chips: all(".gf-chip"),
            chipPills: all(".gf-pill"),
            stepperButtons: all(".gf-step"),
            buzzLines: all(".bz-line"),
            sourceLinks: all(".bz-link"),
            doneButtons: all(".bz-done > .btn, .gf-sheet > .btn"),
            ticketLinks: all(".bz-ticket"),
          };
          const result = Object.fromEntries(Object.entries(found).filter(([, els]) => els.length).map(([k, els]) => [k, { count: els.length, smallest: smallest(els) }]));
          // Is a chip's whole 44pt box tappable inside the scrolling row? Ask the browser what is under the
          // chip's top and bottom edge (1px inside), for every chip that is in view.
          const rows = all(".gf-row");
          if (rows.length) {
            let checked = 0, clipped = 0;
            for (const chip of all(".gf-chip")) {
              const r = chip.getBoundingClientRect();
              const row = chip.parentElement.getBoundingClientRect();
              const x = r.left + r.width / 2;
              if (x <= row.left || x >= row.right || x >= innerWidth || r.top < 0 || r.bottom > innerHeight) continue;
              checked++;
              const hit = (y) => document.elementFromPoint(x, y)?.closest(".gf-chip") === chip;
              if (!hit(r.top + 1) || !hit(r.bottom - 1)) clipped++;
            }
            result.chipTapArea = { chipsInView: checked, clippedByTheRow: clipped, rowHeight: smallest(rows).height, rowScrolls: rows.some((el) => el.scrollWidth > el.clientWidth) };
          }
          return result;
        });
      }
    }
    await page.close();
  }
} finally {
  await browser?.close();
  server.close();
}
writeFileSync(resolve(out, "web-measures.json"), JSON.stringify({ theme: "light", ...measures }, null, 2) + "\n");
if (errors.length) {
  console.error("Page errors:\n" + errors.join("\n"));
  process.exitCode = 1;
}
console.log("Wrote 8 shots and web-measures.json to .shots/pui04");
