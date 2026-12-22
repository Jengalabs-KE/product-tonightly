import { existsSync } from "node:fs";
import { chromium } from "playwright-core";

/** The browser already on this computer, or the one Playwright knows about. */
export function launch(options = {}) {
  const exe = [process.env.CHROMIUM_PATH, "/opt/pw-browsers/chromium", "/usr/bin/chromium", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && existsSync(p));
  return chromium.launch({ ...options, ...(exe ? { executablePath: exe } : {}) });
}
