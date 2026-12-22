// The build step of first-screen-check.mjs, apart so it can be tested without running a real build.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Runs `build` (which builds the web app in `web` into the folder `dist`). */
export async function buildFresh(web, dist, build) {
  // The web server keeps the stand-in API's answers here, and the next build would draw pages from them
  // instead of from today's replies, so a page that is over could pass. The compile cache stays.
  rmSync(join(web, dist, "cache", "fetch-cache"), { recursive: true, force: true });
  // next build rewrites these two to point at the build folder; put them back.
  const kept = ["tsconfig.json", "next-env.d.ts"].map((f) => join(web, f)).filter(existsSync).map((f) => [f, readFileSync(f)]);
  try {
    await build();
  } finally {
    for (const [f, body] of kept) writeFileSync(f, body);
  }
}
