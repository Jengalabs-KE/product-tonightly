// Screenshots of "Tilly's picks for tonight" (row pui13) on the phone kit's web preview, at 390 wide, light and dark:
// ready, personalisation off, loading, nothing to suggest, and the two other time-of-day titles.
// Run from apps/mobile:  node src/features/tonight/picks/dev/shots-pui13.mjs
// Same way as packages/ui-native/scripts/shots-pui03.mjs: an esbuild bundle through react-native-web, a local server
// on a port in 5180-5189 (PORT to change it) and the machine's Playwright Chromium. The bundle goes to a temp folder.
// The sample photos are hotlinked, so the run needs the internet. Output: .shots/pui13 at the repo root.
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../../../..");
const mobile = resolve(root, "apps/mobile");
const kit = resolve(root, "packages/ui-native");
const picks = resolve(here, "..");
const out = resolve(root, ".shots/pui13");
const port = Number(process.env.PORT ?? 5189);
if (!(port >= 5180 && port <= 5189)) throw new Error("Preview ports are 5180-5189 only.");
const THEMES = ["light", "dark"];
// state: what the screen draws. at: the city time of the shot (Nairobi, UTC+3).
const STATES = [
  { id: "ready", label: "Ready, personalisation on, 18:00", count: 3 },
  { id: "off", label: "Personalisation off, 18:00", count: 3 },
  { id: "loading", label: "Loading", count: 0 },
  { id: "empty", label: "Nothing to suggest", count: 0 },
  { id: "early", label: "Before 17:00 (10:00)", count: 3 },
  { id: "late", label: "After 23:00 (23:30)", count: 3 },
];

const entry = `
import { createRoot } from "react-dom/client";
import { View } from "react-native";
import { Text, ThemeProvider, useTheme } from "@tonightly/ui-native/v2";
import { TillyPicksView } from ${JSON.stringify(join(picks, "TillyPicksView.tsx"))};
import { FIXTURE_CARDS } from ${JSON.stringify(join(picks, "fixture.ts"))};

const q = new URLSearchParams(location.search);
const state = q.get("state") ?? "ready";
const theme = q.get("theme") === "dark" ? "dark" : "light";
const at = { early: "10:00", late: "23:30" }[state] ?? "18:00";
const now = new Date("2026-12-04T" + at + ":00+03:00");
const props = {
  ready: { state: "ready", personalised: true, locationOn: true },
  off: { state: "ready", personalised: false },
  loading: { state: "loading" },
  empty: { state: "empty", onPickArea: () => undefined },
  early: { state: "ready", personalised: true, locationOn: true },
  late: { state: "ready", personalised: true, locationOn: true },
}[state];

function Board() {
  const t = useTheme();
  return (
    <View testID="board" style={{ backgroundColor: t.colors.bg, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, minHeight: "100vh" }}>
      <Text variant="footnote" color="text-muted">{${JSON.stringify("")} + state}</Text>
      <TillyPicksView now={now} where={{ label: "Near you", near: true }} cards={FIXTURE_CARDS} onSeeMore={() => undefined} {...props} />
    </View>
  );
}
createRoot(document.getElementById("root")).render(<ThemeProvider theme={theme}><Board /></ThemeProvider>);
`;
const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Tilly's picks (phone kit, web preview)</title>
  <style>html, body { margin: 0; } #root { min-height: 100vh; display: flex; flex-direction: column; }</style>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="./board.js"></script>
</body>
</html>`;

const need = createRequire(resolve(kit, "package.json"));
const { build } = need("esbuild");
const dir = mkdtempSync(join(tmpdir(), "pui13-native-"));
await build({
  stdin: { contents: entry, resolveDir: mobile, sourcefile: "shots-pui13-entry.tsx", loader: "tsx" },
  bundle: true,
  format: "esm",
  jsx: "automatic",
  minify: true,
  outfile: join(dir, "board.js"),
  alias: { "react-native": resolve(kit, "gallery/rn-web-shim.js"), "@react-native/assets-registry/registry": resolve(kit, "test/stubs/assets-registry.js") },
  resolveExtensions: [".web.tsx", ".web.ts", ".web.js", ".tsx", ".ts", ".js", ".jsx", ".json"],
  mainFields: ["module", "main"],
  define: { "process.env.NODE_ENV": '"production"', __DEV__: "false", global: "globalThis" },
  loader: { ".js": "jsx" },
  nodePaths: [resolve(kit, "node_modules"), resolve(mobile, "node_modules")],
  logLevel: "warning",
});

const server = createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://x").pathname;
  if (path === "/board.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(readFileSync(join(dir, "board.js")));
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

const { chromium } = need(process.env.PLAYWRIGHT_PATH ?? "playwright");
mkdirSync(out, { recursive: true });
let bad = 0;
try {
  const browser = await chromium.launch({ proxy: proxy() });
  for (const s of STATES) {
    for (const theme of THEMES) {
      const page = await browser.newPage({ viewport: { width: 390, height: 640 }, deviceScaleFactor: 2 });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(`http://127.0.0.1:${port}/?state=${s.id}&theme=${theme}`, { waitUntil: "networkidle" }).catch(() => undefined);
      await page.waitForSelector('[data-testid="board"]');
      await page.waitForTimeout(500);
      const cards = await page.locator('[data-testid="xc"]').count();
      const tiles = await page.getByText("No photo yet").count();
      const name = `${s.id}-${theme}.png`;
      await page.screenshot({ path: resolve(out, name), fullPage: true, animations: "disabled" });
      // A ready board has 3 cards and every photo loaded; a loading board has 3 skeletons; an empty one has none.
      const expectCards = s.id === "empty" ? 0 : 3;
      const ok = errors.length === 0 && cards === expectCards && tiles === 0;
      if (!ok) bad += 1;
      console.log(`${ok ? "ok " : "BAD"} ${name}  cards ${cards}, no-photo tiles ${tiles}${errors.length ? ", page errors: " + errors.join(" | ") : ""}`);
      await page.close();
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
  console.log(`Wrote ${STATES.length * THEMES.length} shots to .shots/pui13`);
}
