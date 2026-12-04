/**
 * Settings for the two Google Play graphics. Everything the pictures say or look like is here, so a test
 * can read it without a browser. Colours come from brand/v2/tokens.json (Cobalt gradient, white mark).
 */
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/** Repo root, three folders above scripts/store-graphics. */
export const REPO_ROOT = resolve(here, "../../../..");

export const PATHS = {
  iconSvg: join(REPO_ROOT, "brand/v2/logo/plansy-icon.svg"),
  wordmarkWhiteSvg: join(REPO_ROOT, "brand/v2/logo/plansy-wordmark-mono-white.svg"),
  fontFiles: {
    // Figtree is the brand display face (BRAND-V2.md). The files are already in the repo; no network font.
    800: join(REPO_ROOT, "apps/web/app/(guest)/_og/fonts/Figtree_800ExtraBold.ttf"),
    600: join(REPO_ROOT, "apps/web/app/(guest)/_og/fonts/Figtree_600SemiBold.ttf"),
  },
  outDir: join(REPO_ROOT, "docs/store/graphics"),
};

/** Google Play rules (support.google.com/googleplay/android-developer/answer/9866151, read 4 Dec 2026). */
export const PLAY_RULES = {
  icon: { width: 512, height: 512, maxBytes: 1024 * 1024, note: "32-bit PNG (with alpha), 512 x 512, up to 1024 KB" },
  feature: { width: 1024, height: 500, note: "JPEG or 24-bit PNG (no alpha), 1024 x 500" },
};

export const FILES = { icon: "plansy-play-icon-512.png", feature: "plansy-play-feature-1024x500.png" };

/**
 * The only words on the feature graphic. The name is the brand wordmark drawing (never retyped in a
 * font, LOGO.md); the line is the listing subtitle (docs/store/listing.md, [apple.subtitle]).
 */
export const TEXT = { name: "Plansy", line: "Decide tonight with friends" };

/** Brand colours (tokens.json): icon gradient ends, and the white that sits on Cobalt. */
export const COLORS = { gradientFrom: "#4F7DFF", gradientTo: "#1E4FE6", white: "#FFFFFF" };

/** Subtitle size and weight on the 1024 x 500 canvas. Figtree 800 with tight tracking (BRAND-V2.md). */
export const FEATURE_LAYOUT = { wordmarkWidth: 520, lineSizePx: 46, lineTrackingPx: -0.5, gapPx: 40 };

/** The page the browser draws for the feature graphic. Text appears only in the subtitle line. */
export function featureHtml({ wordmarkSvg, fontData }) {
  const { gradientFrom, gradientTo, white } = COLORS;
  const L = FEATURE_LAYOUT;
  const wordmark = `data:image/svg+xml;base64,${Buffer.from(wordmarkSvg).toString("base64")}`;
  const face = (weight, data) => `@font-face{font-family:"Figtree";font-weight:${weight};src:url(data:font/ttf;base64,${data.toString("base64")}) format("truetype");}`;
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>Plansy feature graphic</title>
<style>
${face(800, fontData[800])}
${face(600, fontData[600])}
html,body{margin:0;padding:0;}
body{width:${PLAY_RULES.feature.width}px;height:${PLAY_RULES.feature.height}px;overflow:hidden;
  background:radial-gradient(ellipse 90% 140% at 30% 15%, rgba(255,255,255,.16), rgba(255,255,255,0)),
  linear-gradient(135deg, ${gradientFrom}, ${gradientTo});
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  font-family:"Figtree",sans-serif;color:${white};}
img{display:block;width:${L.wordmarkWidth}px;height:auto;}
p{margin:${L.gapPx}px 0 0;font-weight:800;font-size:${L.lineSizePx}px;letter-spacing:${L.lineTrackingPx}px;line-height:1.1;white-space:nowrap;}
</style></head>
<body><img src="${wordmark}" width="${L.wordmarkWidth}" alt="${TEXT.name}"><p>${TEXT.line}</p></body></html>`;
}

/** The page for the icon: the brand master SVG, full bleed, at 512. No text. */
export function iconHtml({ iconSvg }) {
  const size = PLAY_RULES.icon.width;
  const src = `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString("base64")}`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Plansy icon</title>
<style>html,body{margin:0;padding:0;}body{width:${size}px;height:${size}px;overflow:hidden;}img{display:block;width:${size}px;height:${size}px;}</style></head>
<body><img src="${src}" width="${size}" height="${size}" alt=""></body></html>`;
}
