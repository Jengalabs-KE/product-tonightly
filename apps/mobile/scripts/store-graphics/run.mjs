/**
 * Google Play graphics: the 512 x 512 icon and the 1024 x 500 feature graphic, drawn from the Plansy brand
 * files in this repo (brand/v2/logo, the Figtree font files). Needs a local Chromium and no network:
 * every image and font is embedded in the page, and any other request is blocked. Nothing is uploaded.
 *
 *   node apps/mobile/scripts/store-graphics/run.mjs       # writes docs/store/graphics/
 *
 * Options: --out <folder>   write somewhere else (the tests do this).
 * Set CHROMIUM_PATH to choose the browser.
 */
import { chromium } from "playwright-core";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { FILES, PATHS, PLAY_RULES, featureHtml, iconHtml } from "./config.mjs";
import { checkPng, encodePng, decodePng } from "../store-shots/png.mjs";

const CHROMIUM_FALLBACKS = ["/opt/pw-browsers/chromium", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"];

async function launchChromium() {
  const tries = [...(process.env.CHROMIUM_PATH ? [process.env.CHROMIUM_PATH] : []), undefined, ...CHROMIUM_FALLBACKS.filter((p) => existsSync(p))];
  let last;
  for (const executablePath of tries) {
    try {
      return await chromium.launch({ ...(executablePath ? { executablePath } : {}), args: ["--no-sandbox"] });
    } catch (e) {
      last = e;
    }
  }
  throw new Error(`No Chromium found. Set CHROMIUM_PATH. (${last instanceof Error ? last.message.split("\n")[0] : last})`);
}

/** Draws one page at its size and returns the browser's PNG (RGBA). Blocks every request that is not inline. */
async function shoot(browser, html, { width, height }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const blocked = [];
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith("data:") || url === "about:blank") return route.continue();
    blocked.push(url);
    return route.abort();
  });
  try {
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    if (blocked.length) throw new Error(`the page asked for an outside address: ${blocked[0]}`);
    return await page.screenshot({ type: "png", clip: { x: 0, y: 0, width, height } });
  } finally {
    await page.close();
  }
}

export async function render(outDir = PATHS.outDir) {
  const iconSvg = readFileSync(PATHS.iconSvg);
  const wordmarkSvg = readFileSync(PATHS.wordmarkWhiteSvg);
  const fontData = { 800: readFileSync(PATHS.fontFiles[800]), 600: readFileSync(PATHS.fontFiles[600]) };
  mkdirSync(outDir, { recursive: true });
  const browser = await launchChromium();
  const written = [];
  try {
    // Icon: Play wants a 32-bit PNG (RGBA); the picture is full bleed and fully opaque.
    const iconShot = await shoot(browser, iconHtml({ iconSvg }), PLAY_RULES.icon);
    const icon = encodePng(decodePng(iconShot), { alpha: true });
    // Feature graphic: 24-bit PNG, no alpha channel.
    const featureShot = await shoot(browser, featureHtml({ wordmarkSvg, fontData }), PLAY_RULES.feature);
    const feature = encodePng(decodePng(featureShot));
    for (const [name, buf, want, alpha] of [
      [FILES.icon, icon, PLAY_RULES.icon, true],
      [FILES.feature, feature, PLAY_RULES.feature, false],
    ]) {
      const problems = checkPng(buf, want).filter((p) => alpha ? !p.includes("alpha") : true);
      if (buf.length > (want.maxBytes ?? Infinity)) problems.push(`file is ${buf.length} bytes, over the limit`);
      if (problems.length) throw new Error(`${name}: ${problems.join("; ")}`);
      const file = join(outDir, name);
      writeFileSync(file, buf);
      written.push({ file, bytes: buf.length });
    }
  } finally {
    await browser.close();
  }
  return written;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const i = process.argv.indexOf("--out");
  const out = i > 0 && process.argv[i + 1] ? resolve(process.argv[i + 1]) : PATHS.outDir;
  render(out).then(
    (list) => list.forEach((w) => console.log(`${w.file} (${w.bytes} bytes)`)),
    (e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    },
  );
}
