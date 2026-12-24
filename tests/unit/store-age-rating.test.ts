import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The store age answers (docs/product/27-store-age-rating.md) are only true while the app stays as that file says.
const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (p: string) => readFileSync(root + p, "utf8");
const doc = read("docs/product/27-store-age-rating.md");
const [, watched = ""] = /<!-- watched files: start -->([\s\S]*)<!-- watched files: end -->/.exec(doc) ?? [];
const paths = (text: string) => [...text.matchAll(/`((?:apps|packages|services|tests)\/[^`]+)`/g)].map((m) => m[1]!);

const NIGHT = /nightlife|night_out|cocktail|happy hour|sundowner|\bbeers?\b|\bwine\b|\bclubs?\b|\bdrinks\b/i;
/** Tests, made-up data and build scripts are not screens. */
const NOT_A_SCREEN = /\.test\.|__tests__|_e2e|\/e2e\/|\/scripts\/|fixture|stories|\/mock|\/dev\/|\.d\.ts$/i;

describe("store age rating", () => {
  it("lists every screen and notification file that mentions nightlife or drinks", () => {
    const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "apps/mobile", "apps/web", "apps/site", "services/notify/src"], { cwd: root, encoding: "utf8" })
      .split("\n").filter((f) => /\.(ts|tsx|astro)$/.test(f) && !NOT_A_SCREEN.test(f) && existsSync(root + f));
    expect(files.length).toBeGreaterThan(500);
    const now = files.filter((f) => NIGHT.test(read(f))).sort();
    expect(now, "Check the answers in docs/product/27-store-age-rating.md are still true, then update its list").toEqual(paths(watched).sort());
  });

  it("names only files that exist", () => {
    expect(paths(doc).filter((p) => !existsSync(root + p))).toEqual([]);
  });

  it("has no bar and no drink in the names of our drawings", () => {
    const labels = [...read("packages/tokens/src/v3/art.ts").matchAll(/aria-label=\\?"([^"\\]+)/g)].map((m) => m[1]!);
    expect(labels.length).toBeGreaterThan(5);
    expect(labels.filter((l) => NIGHT.test(l) || /\b(bars?|drink|glass|pub)\b/i.test(l))).toEqual([]);
  });
});
