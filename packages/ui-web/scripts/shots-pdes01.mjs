// Before/after evidence for the design fix pdes01: the stories the designer review names, as JPEG at
// 1400 px wide (700 px viewport, 2x), into docs/design/fix-2026-12-04/pdes01/<dir>. Also pressed,
// disabled, loading, Motion and Reduce Motion shots (reducedMotion: "reduce").
// Needs the built galleries: pnpm --filter @tonightly/ui-web gallery and pnpm --filter @tonightly/ui-native gallery.
// Serves both on preview ports (5184 web, 5185 native) inside this process; they stop with it.
//   node packages/ui-web/scripts/shots-pdes01.mjs [round2-after]
import { readFile } from "node:fs/promises";
import { mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repo = resolve(pkg, "../..");
const out = resolve(repo, "docs/design/fix-2026-12-04/pdes01", process.argv[2] ?? "round2-after");
mkdirSync(out, { recursive: true });
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? "playwright");

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
function serve(root, port) {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)).replace(/^([/\\])+/, "");
    const file = resolve(root, path || "index.html");
    if (!file.startsWith(root)) return res.writeHead(403).end();
    try {
      res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(await readFile(file));
    } catch {
      res.writeHead(404).end("Not found");
    }
  });
  return new Promise((ok) => server.listen(port, "127.0.0.1", () => ok(server)));
}

const V1 = ["badges", "buttons", "chips", "colour", "empty", "place-card", "plan-card", "sheet", "stamps", "tracker", "trust"];
const V2 = [
  "Button-default", "Button-pressed", "Button-disabled", "Button-loading", "EmptyState-default", "LoadingState-default", "PlanCard-default",
  "Sheet-default", "Sheet-loading", "StampEarned-default", "StreakCard-default", "TodayScreen-default", "TodayScreen-loading", "FeedLive-default",
  "TabBar-default", "Motion-default", "Motion-reduced-motion",
];
const NATIVE_V2 = ["Button-default", "Button-pressed", "Button-disabled", "Button-loading", "EmptyState-default", "Motion-default"];

const web = await serve(resolve(pkg, "gallery/dist"), 5184);
const native = await serve(resolve(pkg, "../ui-native/gallery/dist"), 5185);
const written = [];
try {
  const browser = await chromium.launch();
  const shoot = async (page, selector, name) => {
    const el = page.locator(selector).first();
    if (!(await el.count())) { console.warn(`missing ${selector}`); return; }
    await el.scrollIntoViewIfNeeded();
    await el.screenshot({ path: resolve(out, `${name}.jpg`), type: "jpeg", quality: 82 });
    written.push(`${name}.jpg`);
  };
  const open = async (url, reducedMotion) => {
    const ctx = await browser.newContext({ viewport: { width: 700, height: 1000 }, deviceScaleFactor: 2, reducedMotion });
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "networkidle" }).catch(() => page.goto(url));
    await page.evaluate(() => document.fonts?.ready);
    // The Today screen's dock and toasts are fixed to the viewport; in a gallery they would sit over
    // other stories, so the harness keeps them inside their own frame.
    await page.addStyleTag({ content: ".g-frame { position: relative; transform: translateZ(0); } .p2 .today .dockbar { position: absolute; } .p2 .toast { position: absolute; }" });
    await page.waitForTimeout(500); // past the 300 ms spinner delay and every one-shot entrance
    return { ctx, page };
  };

  // Web gallery: v1 and v2 stories, light and dark side by side (stacked at this width).
  {
    const { ctx, page } = await open("http://127.0.0.1:5184/", "no-preference");
    for (const id of V1) await shoot(page, `[id="${id}"]`, `v1-${id}`);
    for (const id of V2) await shoot(page, `[id="v2-${id}"]`, `v2-${id}`);
    await ctx.close();
  }
  // Reduce Motion (prefers-reduced-motion: reduce): every move is a 150 ms fade.
  {
    const { ctx, page } = await open("http://127.0.0.1:5184/", "reduce");
    for (const id of ["StampEarned-default", "Motion-reduced-motion", "Button-pressed"]) await shoot(page, `[id="v2-${id}"]`, `v2-${id}-reduce`);
    await ctx.close();
  }
  // Native kit (react-native-web preview): the v2 buttons and Motion.
  {
    const { ctx, page } = await open("http://127.0.0.1:5185/?static", "no-preference");
    for (const id of NATIVE_V2) await shoot(page, `[id="v2-${id}"]`, `native-v2-${id}`);
    await ctx.close();
  }
  await browser.close();
  console.log(`Wrote ${written.length} shots to ${out}`);
} finally {
  web.close();
  native.close();
}
