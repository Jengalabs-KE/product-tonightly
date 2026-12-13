// Screenshots for UI plan row pui15 (after a save): the toast, and the "More like this" tray, on a 390 by 844 phone,
// light and dark, into .shots/pui15 as <toast|tray>-<light|dark>.png. Same way as the kit's shots-pui29.mjs: an
// esbuild bundle through react-native-web, a local server on a preview port (5180 to 5189), the machine's
// Chromium. No network, no key, no account. The server runs inside this process and stops with it.
//   node apps/mobile/src/features/suggest/afterSave/dev/shots-pui15.mjs        (PORT=5185 by default)
import { mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const app = resolve(here, "../../../../..");
const repo = resolve(app, "../..");
const kit = resolve(repo, "packages/ui-native");
const out = resolve(process.env.SHOTS_OUT ?? resolve(repo, ".shots/pui15"));
const port = Number(process.env.PORT ?? 5185);
if (!(port >= 5180 && port <= 5189)) throw new Error("Preview ports are 5180 to 5189");

const need = createRequire(resolve(kit, "package.json"));
const { build } = need("esbuild");
const { chromium } = need(process.env.PLAYWRIGHT_PATH ?? "playwright");

const entry = `
import { createRoot } from "react-dom/client";
import { View } from "react-native";
import { ExploreCard, Text, ThemeProvider, Toast, themeColors, tokens } from "@tonightly/ui-native/v2";
import { AfterSaveTray } from "@/src/features/suggest/afterSave/AfterSaveTray";
import { FIXTURE_ITEMS } from "@/src/features/suggest/afterSave/fixturePort";
import { WORDS } from "@/src/features/suggest/afterSave/model";

const q = new URLSearchParams(location.search);
const theme = q.get("theme") === "dark" ? "dark" : "light";
const board = q.get("board") === "tray" ? "tray" : "toast";
document.body.style.background = themeColors[theme].bg;
const noop = () => undefined;
createRoot(document.getElementById("root")).render(
  <ThemeProvider theme={theme}>
    <View testID="board" style={{ width: 390, height: 844, padding: tokens.space[4], paddingTop: 64, justifyContent: "space-between", backgroundColor: themeColors[theme].bg }}>
      <View style={{ gap: tokens.space[3] }}>
        <Text variant="large-title">Explore</Text>
        <ExploreCard kind="place" title="Lantern House" meta="Rooftop grill · Westlands · KSh 1,800 a head" saved
          reasons={[{ code: "time.open_till", text: "Open till 1am" }]} onSave={noop} onPlanThis={noop} />
      </View>
      <View style={{ paddingBottom: 96 }}>
        {board === "toast" ? <Toast inline action={WORDS.undo} onAction={noop}>{WORDS.saved}</Toast> : <AfterSaveTray inline name="Lantern House" items={FIXTURE_ITEMS} onClose={noop} onOpen={noop} onDontShow={noop} />}
      </View>
    </View>
  </ThemeProvider>,
);
`;

const bundle = await build({
  stdin: { contents: entry, resolveDir: kit, sourcefile: "shots-pui15-entry.tsx", loader: "tsx" },
  bundle: true,
  write: false,
  format: "esm",
  jsx: "automatic",
  minify: true,
  alias: {
    "react-native": resolve(kit, "gallery/rn-web-shim.js"),
    "@react-native/assets-registry/registry": resolve(kit, "test/stubs/assets-registry.js"),
    "@tonightly/ui-native/v2": resolve(kit, "src/v2/index.ts"),
    "@": app,
  },
  resolveExtensions: [".web.tsx", ".web.ts", ".web.js", ".tsx", ".ts", ".js", ".jsx", ".json"],
  mainFields: ["module", "main"],
  define: { "process.env.NODE_ENV": '"production"', __DEV__: "false", global: "globalThis" },
  loader: { ".js": "jsx" },
  nodePaths: [resolve(kit, "node_modules"), resolve(app, "node_modules")],
  logLevel: "warning",
});
const js = bundle.outputFiles[0].text;
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>pui15: after a save</title><style>html, body { margin: 0; }</style></head>
<body><div id="root"></div><script type="module" src="./board.js"></script></body></html>`;

const server = createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://x").pathname;
  if (path === "/") return res.writeHead(200, { "content-type": "text/html" }).end(html);
  if (path === "/board.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(js);
  res.writeHead(404).end("Not found");
});
await new Promise((ok, fail) => server.once("error", fail).listen(port, "127.0.0.1", ok));

mkdirSync(out, { recursive: true });
const errors = [];
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("request", (r) => { if (!r.url().startsWith(`http://127.0.0.1:${port}/`)) errors.push(`network call: ${r.url()}`); });
  for (const board of ["toast", "tray"]) {
    for (const theme of ["light", "dark"]) {
      await page.goto(`http://127.0.0.1:${port}/?board=${board}&theme=${theme}`, { waitUntil: "networkidle" });
      await page.waitForSelector('[data-testid="board"]');
      await page.evaluate(() => document.fonts?.ready);
      await page.screenshot({ path: resolve(out, `${board}-${theme}.png`), animations: "disabled" });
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
console.log("Wrote 4 shots to " + out);
