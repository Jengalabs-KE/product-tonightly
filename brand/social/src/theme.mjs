// Reads the brand tokens and logo files. Nothing here redraws the brand: every colour comes from
// brand/v2/tokens.json and every logo is the file in brand/v2/logo/.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO = join(HERE, "../../..");
const tokens = JSON.parse(readFileSync(join(REPO, "brand/v2/tokens.json"), "utf8"));

/** One token by path, for example "color.brand.cobalt". Follows references. */
export function token(path) {
  const node = path.split(".").reduce((o, k) => o?.[k], tokens);
  if (node?.$value === undefined) throw new Error(`No such brand token: ${path}`);
  const v = node.$value;
  return typeof v === "string" && /^\{.+\}$/.test(v) ? token(v.slice(1, -1)) : v;
}

export const c = {
  cobalt: token("color.brand.cobalt"), cobalt700: token("color.brand.cobalt-700"), cobalt100: token("color.brand.cobalt-100"), cobalt50: token("color.brand.cobalt-50"),
  ink: token("color.neutral.ink"), ink2: token("color.neutral.ink-2"), muted: token("color.neutral.muted"), line: token("color.neutral.line"),
  cloud: token("color.neutral.cloud"), paper: token("color.neutral.paper"), white: token("color.neutral.white"),
  grey50: token("color.neutral.grey-50"), grey200: token("color.neutral.grey-200"), night2: token("color.brand.night-2"),
  success: token("color.status.success"), success100: token("color.status.success-100"), switchOn: token("color.status.switch-on"),
};
export const radius = { md: token("radius.md"), lg: token("radius.lg"), xl: token("radius.xl") };

const logoFile = (name) => readFileSync(join(REPO, "brand/v2/logo", name), "utf8");
export const logo = {
  light: logoFile("plansy-wordmark.svg"), dark: logoFile("plansy-wordmark-dark.svg"), white: logoFile("plansy-wordmark-mono-white.svg"),
  icon: logoFile("plansy-icon.svg"), iconRounded: logoFile("plansy-icon-rounded.svg"),
};
export const icon = (name, size = 24) =>
  readFileSync(join(HERE, "icons", `${name}.svg`), "utf8").replace("<svg ", `<svg width="${size}" height="${size}" fill="currentColor" aria-hidden="true" `);

const font = (file) => readFileSync(join(HERE, "fonts", file)).toString("base64");
export const css = `
@font-face { font-family: Figtree; font-weight: 300 900; src: url(data:font/woff2;base64,${font("figtree-latin-wght-normal.woff2")}) format("woff2"); }
@font-face { font-family: "Roboto Flex"; font-weight: 100 1000; src: url(data:font/woff2;base64,${font("roboto-flex-latin-wght-normal.woff2")}) format("woff2"); }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: "Roboto Flex"; color: ${c.ink}; -webkit-font-smoothing: antialiased; }
.canvas { position: relative; overflow: hidden; display: flex; flex-direction: column; }
.paper { background: ${c.paper}; color: ${c.ink}; }
.cobalt { background: ${c.cobalt}; color: ${c.white}; }
.dark { background: ${c.ink}; color: ${c.grey50}; }
.wordmark svg { display: block; width: auto; height: 100%; }
.headline { font-family: Figtree; font-weight: 800; letter-spacing: -0.03em; line-height: 1.04; text-wrap: balance; }
.note { font-size: 32px; line-height: 40px; }
.paper .note { color: ${c.muted}; } .dark .note { color: ${c.grey200}; } .cobalt .note { color: ${c.white}; }

/* App panels: drawn at the phone's own point size (390 wide), then enlarged. */
.panel { width: 390px; display: grid; gap: 12px; font-size: 17px; line-height: 22px; color: ${c.ink}; }
.card { background: ${c.white}; border-radius: ${radius.xl}px; padding: 18px; display: grid; gap: 14px; }
.paper .card { box-shadow: 0 4px 16px -2px #17181C14; }
.t2 { font-weight: 700; font-size: 22px; line-height: 28px; }
.label { font-weight: 600; font-size: 17px; line-height: 22px; }
.sec { font-weight: 600; font-size: 15px; line-height: 20px; color: ${c.ink2}; }
.sub { font-size: 15px; line-height: 20px; color: ${c.muted}; }
.btn { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 50px; border-radius: ${radius.md}px; background: ${c.cobalt}; color: ${c.white}; font-weight: 600; font-size: 17px; }
.btn.soft { background: ${c.cloud}; color: ${c.ink}; } .btn.green { background: ${c.success}; }
.btn.sm { min-height: 36px; padding: 0 14px; font-size: 15px; }
.btn.plain { background: none; color: ${c.cobalt700}; min-height: 30px; }
.row { display: flex; align-items: center; gap: 12px; } .grow { flex: 1; min-width: 0; }
.tile { width: 52px; height: 52px; border-radius: ${radius.md}px; background: ${c.cobalt100}; color: ${c.cobalt700}; display: grid; place-items: center; flex: none; }
.field { min-height: 50px; border-radius: ${radius.md}px; background: ${c.cloud}; display: flex; align-items: center; gap: 10px; padding: 0 14px; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip { min-height: 42px; padding: 0 17px; border-radius: 999px; background: ${c.cloud}; display: flex; align-items: center; font-weight: 600; font-size: 16px; }
.chip.on { background: ${c.cobalt}; color: ${c.white}; }
.bubble { background: ${c.success100}; border-radius: ${radius.lg}px; border-top-left-radius: 6px; padding: 14px 16px; font-size: 18px; line-height: 25px; }
.cover { display: inline-block; height: 0.95em; border-radius: 5px; background: ${c.ink2}; opacity: .28; vertical-align: -0.12em; }
.face { width: 32px; height: 32px; border-radius: 50%; background: ${c.cobalt700}; color: ${c.white}; display: grid; place-items: center; font: 800 14px Figtree; box-shadow: 0 0 0 2.5px ${c.white}; }
.face + .face { margin-left: -8px; } .face:nth-child(even) { background: ${c.ink2}; } .face.more { background: ${c.cloud}; color: ${c.ink2}; }
.line { border-top: 1px solid ${c.line}; }
.switch { width: 58px; height: 34px; border-radius: 17px; background: ${c.switchOn}; flex: none; position: relative; }
.switch::after { content: ""; position: absolute; right: 3px; top: 3px; width: 28px; height: 28px; border-radius: 50%; background: ${c.white}; }
`;
