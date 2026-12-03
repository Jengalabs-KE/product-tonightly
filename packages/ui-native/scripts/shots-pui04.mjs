// Screenshots of the good-for chip row and the buzz parts (UI plan row pui04) from the phone kit's web preview:
// one board of the buzz states and one of the chip states per theme, at 390 by 844, into .shots/pui04 as
// native-<buzz|goodfor>-<light|dark>.png, plus native-measures.json (the sizes a browser gives the tap areas).
// Same way as build-gallery.mjs and shots.mjs: an esbuild bundle through react-native-web, a local server on a
// preview port (5180 to 5189), the machine's Chromium. Nothing is written but the files in .shots/pui04;
// the server runs inside this process and stops with it.
//   node packages/ui-native/scripts/shots-pui04.mjs        (PORT=5186 by default)
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(pkg, "../../.shots/pui04");
const port = Number(process.env.PORT ?? 5186);
if (!(port >= 5180 && port <= 5189)) throw new Error("Preview ports are 5180 to 5189");

const entry = `
import { createRoot } from "react-dom/client";
import { View } from "react-native";
import { goodForBuzzStories } from "./src/v2/goodForBuzzStories";
import { StoryFrame } from "./src/v2/stories";
import { themeColors } from "./src/v2/theme";

const q = new URLSearchParams(location.search);
const theme = q.get("theme") === "dark" ? "dark" : "light";
const part = q.get("board") === "goodfor" ? "GoodFor" : "Buzz";
document.body.style.background = themeColors[theme].bg;
const list = goodForBuzzStories.filter((s) => s.component.startsWith(part));
createRoot(document.getElementById("root")).render(
  <View>{list.map((s) => <View key={s.id} testID={"story-" + s.id}><StoryFrame story={s} theme={theme} /></View>)}</View>,
);
`;

const bundle = await build({
  stdin: { contents: entry, resolveDir: pkg, sourcefile: "shots-pui04-entry.tsx", loader: "tsx" },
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
<title>pui04: good-for chips and buzz (phone kit preview)</title><style>html, body { margin: 0; }</style></head>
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
const measures = {};
let browser;
try {
  browser = await chromium.launch();
  // 390 by 844 points, drawn at 2x so the picture is sharp on a phone.
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("request", (r) => { if (!r.url().startsWith(`http://127.0.0.1:${port}/`)) errors.push(`network call: ${r.url()}`); });
  for (const board of ["buzz", "goodfor"]) {
    for (const theme of ["light", "dark"]) {
      await page.goto(`http://127.0.0.1:${port}/?board=${board}&theme=${theme}`, { waitUntil: "networkidle" });
      await page.waitForSelector('[data-testid^="story-"]');
      await page.evaluate(() => document.fonts?.ready);
      await page.screenshot({ path: resolve(out, `native-${board}-${theme}.png`), fullPage: true, animations: "disabled" });
      if (theme === "light") {
        measures[board] = await page.evaluate(() => {
          const size = (el) => { const r = el.getBoundingClientRect(); return { width: Math.round(r.width * 10) / 10, height: Math.round(r.height * 10) / 10 }; };
          const all = (sel) => [...document.querySelectorAll(sel)];
          const smallest = (els) => els.map(size).reduce((a, b) => ({ width: Math.min(a.width, b.width), height: Math.min(a.height, b.height) }), { width: Infinity, height: Infinity });
          const named = (role, name) => all(`[role="${role}"]`).filter((e) => (e.getAttribute("aria-label") ?? "").startsWith(name));
          const found = {
            chips: all('[data-testid^="good-for-"]'),
            chipPills: all('[data-testid^="good-for-"] > div'),
            stepperButtons: [...named("button", "One fewer"), ...named("button", "One more")],
            buzzLines: all('[role="button"]').filter((e) => (e.getAttribute("aria-label") ?? "").endsWith("Where this buzz comes from")),
            sourceLinks: named("link", "Open source"),
            doneButtons: named("button", "Done"),
            ticketButtons: named("button", "Get tickets"),
          };
          return Object.fromEntries(Object.entries(found).filter(([, els]) => els.length).map(([k, els]) => [k, { count: els.length, smallest: smallest(els) }]));
        });
      }
    }
  }
} finally {
  await browser?.close();
  server.close();
}
writeFileSync(resolve(out, "native-measures.json"), JSON.stringify({ viewport: "390x844", theme: "light", ...measures }, null, 2) + "\n");
if (errors.length) {
  console.error("Page errors:\n" + errors.join("\n"));
  process.exitCode = 1;
}
console.log("Wrote 4 shots and native-measures.json to .shots/pui04");
