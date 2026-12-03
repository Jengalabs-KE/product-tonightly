// Screenshots of the Explore card (row pui03) in the web kit: one board per kind and theme, each showing that
// kind's six states, at 390 and at 1440 wide (full page), into .shots/pui03 at the repo root.
// Run: node scripts/shots-pui03.mjs   (from packages/ui-web)
// Works the way build-gallery.mjs and shots.mjs do: an esbuild bundle, a local server for the run (port 5187,
// or PORT, kept inside 5180-5189) and the machine's Playwright Chromium.
// The bundle goes to a temp folder, never to gallery/. The sample photos are hotlinked, so the run needs the internet.
import { build } from "esbuild";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(pkg, "../../.shots/pui03");
const port = Number(process.env.PORT ?? 5187);
if (!(port >= 5180 && port <= 5189)) throw new Error("Preview ports are 5180-5189 only.");
const KINDS = ["place", "event", "thing"];
const THEMES = ["light", "dark"];
const WIDTHS = [[390, 844], [1440, 900]];

const entry = `
import { createRoot } from "react-dom/client";
import { Text, ThemeProvider, exploreCardStories } from "./index";

const q = new URLSearchParams(location.search);
const kind = q.get("kind") ?? "place";
const theme = q.get("theme") === "dark" ? "dark" : "light";
const STATES = ["normal", "warning", "unconfirmed", "buzz", "no-photo", "hidden"];

createRoot(document.getElementById("root")).render(
  <ThemeProvider theme={theme}>
    <div className="board">
      {STATES.map((state) => {
        const story = exploreCardStories.find((s) => s.id === "ExploreCard-" + kind + "-" + state);
        return (
          <div key={state}>
            <Text variant="footnote" color="muted" as="p">{kind} · {state}</Text>
            {story ? story.render() : null}
          </div>
        );
      })}
    </div>
  </ThemeProvider>,
);
`;
// One column on a phone; a grid of cards on a wide screen, as an Explore page would lay them out.
const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Explore card (web kit)</title>
  <link rel="stylesheet" href="./v2.css" />
  <style>
    html, body { margin: 0; }
    .board { min-height: 100vh; box-sizing: border-box; padding: 16px; background: var(--bg); display: grid; gap: 24px; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); align-items: start; }
    .board p { margin: 0 0 8px; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="./board.js"></script>
</body>
</html>`;

const dir = mkdtempSync(join(tmpdir(), "pui03-web-"));
await build({
  stdin: { contents: entry, resolveDir: resolve(pkg, "src/v2"), sourcefile: "shots-pui03-entry.tsx", loader: "tsx" },
  bundle: true,
  format: "esm",
  jsx: "automatic",
  minify: true,
  outfile: join(dir, "board.js"),
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "warning",
});
// The same two files, in the same order, that copy-css.mjs ships as v2.css.
const css = readFileSync(resolve(pkg, "src/v2/tokens.css"), "utf8") + "\n" + readFileSync(resolve(pkg, "src/v2/v2.css"), "utf8");

const server = createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://x").pathname;
  if (path === "/board.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(readFileSync(join(dir, "board.js")));
  if (path === "/v2.css") return res.writeHead(200, { "content-type": "text/css" }).end(css);
  if (path === "/") return res.writeHead(200, { "content-type": "text/html" }).end(html);
  res.writeHead(404).end("Not found");
});
await new Promise((ok, fail) => server.once("error", fail).listen(port, "127.0.0.1", ok));

/** Where a proxy is set for the machine (cloud sessions), Chromium uses it for the photos. */
function proxy() {
  const raw = process.env.HTTPS_PROXY ?? process.env.https_proxy;
  if (!raw) return undefined;
  const u = new URL(raw);
  return { server: `${u.protocol}//${u.host}`, username: decodeURIComponent(u.username) || undefined, password: decodeURIComponent(u.password) || undefined, bypass: "127.0.0.1,localhost" };
}

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? "playwright");
mkdirSync(out, { recursive: true });
let bad = 0;
try {
  const browser = await chromium.launch({ proxy: proxy() });
  for (const kind of KINDS) {
    for (const theme of THEMES) {
      for (const [width, height] of WIDTHS) {
        const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
        const errors = [];
        page.on("pageerror", (e) => errors.push(String(e)));
        await page.goto(`http://127.0.0.1:${port}/?kind=${kind}&theme=${theme}`, { waitUntil: "networkidle" }).catch(() => undefined);
        await page.waitForSelector(".board .xc-card");
        await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode().catch(() => undefined))));
        await page.waitForTimeout(300);
        // Only the no-photo state may show the "No photo yet" tile; one more means a sample photo did not load.
        const tiles = await page.getByText("No photo yet").count();
        const cards = await page.locator(".xc-card").count();
        const name = `web-${kind}-${theme}-${width}.png`;
        await page.screenshot({ path: resolve(out, name), fullPage: true, animations: "disabled" });
        const ok = errors.length === 0 && tiles === 1 && cards === 6;
        if (!ok) bad += 1;
        console.log(`${ok ? "ok " : "BAD"} ${name}  cards ${cards}, no-photo tiles ${tiles}${errors.length ? ", page errors: " + errors.join(" | ") : ""}`);
        await page.close();
      }
    }
  }
  await browser.close();
} finally {
  server.close();
  rmSync(dir, { recursive: true, force: true });
}
if (bad) {
  console.error(`${bad} board(s) are not right (a photo did not load, or the page had an error). Do not use these shots.`);
  process.exitCode = 1;
} else {
  console.log(`Wrote ${KINDS.length * THEMES.length * WIDTHS.length} shots to .shots/pui03`);
}
