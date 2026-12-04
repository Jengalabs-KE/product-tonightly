/**
 * The command line and environment of a run, read without starting anything, so a test can check it.
 *
 *   --out <dir>        where the pictures go (STORE_SHOTS_OUT; default apps/mobile/store-shots-out)
 *   --dark             also capture the dark theme (files get a -dark suffix)
 *   --device <ids>     only these devices, comma separated (ios-69, ios-ipad13, android-phone)
 *   --screen <ids>     only these screens, comma separated
 *   --dist <dir>       the web build (PREVIEW_DIST; default apps/mobile/dist)
 *   --port <n>         the preview port, 5180 to 5189 (PREVIEW_PORT; default 5188)
 *   --chromium <path>  a Chromium to use (CHROMIUM_PATH) when playwright-core has none of its own
 */
import { resolve } from "node:path";
import { DEFAULT_OUT, DEFAULT_PORT, DEVICES, PORT_RANGE, SCREENS } from "./config.mjs";

const FLAGS_WITH_VALUE = new Set(["--out", "--device", "--screen", "--dist", "--port", "--chromium"]);

function list(value, known, what) {
  const ids = String(value).split(",").map((s) => s.trim()).filter(Boolean);
  const unknown = ids.filter((id) => !known.some((k) => k.id === id));
  if (unknown.length || !ids.length) throw new Error(`unknown ${what}: ${unknown.join(", ") || "(none given)"}. Known: ${known.map((k) => k.id).join(", ")}`);
  return known.filter((k) => ids.includes(k.id));
}

/**
 * @param {string[]} argv  arguments after the script name
 * @param {Record<string, string | undefined>} env
 * @param {string} cwd     apps/mobile, where relative paths start
 */
export function parseArgs(argv, env, cwd) {
  const given = {};
  let dark = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dark") dark = true;
    else if (FLAGS_WITH_VALUE.has(a)) {
      const v = argv[++i];
      if (v === undefined || v.startsWith("--")) throw new Error(`${a} needs a value`);
      given[a.slice(2)] = v;
    } else throw new Error(`unknown option ${a}`);
  }
  const port = Number(given.port ?? env.PREVIEW_PORT ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < PORT_RANGE[0] || port > PORT_RANGE[1]) throw new Error(`preview port must be ${PORT_RANGE[0]} to ${PORT_RANGE[1]}, not ${given.port ?? env.PREVIEW_PORT}`);
  return {
    out: resolve(cwd, given.out ?? env.STORE_SHOTS_OUT ?? DEFAULT_OUT),
    dist: resolve(cwd, given.dist ?? env.PREVIEW_DIST ?? "dist"),
    chromium: given.chromium ?? env.CHROMIUM_PATH ?? null,
    port,
    dark,
    devices: given.device ? list(given.device, DEVICES, "device") : DEVICES,
    screens: given.screen ? list(given.screen, SCREENS, "screen") : SCREENS,
  };
}
