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

  // Four majors of .review/pxanyage2-chk.md, the fourth: the answers must be true and leave nothing out.
  const row = (name: RegExp) => doc.split("\n").find((l) => l.startsWith("|") && name.test(l.split("|")[1]!)) ?? "";

  it("gives both alcohol answers and leaves the choice to the owner, never the lower one by itself", () => {
    const alcohol = row(/^ Alcohol, tobacco, or drug use/);
    expect(alcohol).toMatch(/Frequent.*18\+/);
    expect(alcohol).toMatch(/Infrequent.*13\+/);
    expect(doc).toContain("## The choice for Nilay");
    expect(doc).toContain("Expected result: 13+ or 18+");
    expect(doc).toMatch(/not chosen yet[^.]*, answer \*\*Frequent\*\*/i);
  });

  it("answers for casinos and strip clubs, and names the code that keeps them out", () => {
    for (const r of [row(/^ Gambling, simulated/), row(/^ Violence, weapons/)]) expect(r).toMatch(/kept out in code/i);
    expect(doc).toMatch(/casinos, betting shops and strip clubs/i);
    expect(doc).toContain("`services/ingest/tonightly_ingest/categories.py`");
    expect(doc).toContain("`packages/core/src/categories.ts`");
    expect(doc).toMatch(/kind, not by (its )?name/i);
    expect(doc).not.toMatch(/if casinos are ever listed/i);
  });

  it("says Apple counts the AI's answers", () => {
    expect(doc).toContain("must consider how all app features, including AI assistants and chatbot functionality, impact the frequency of sensitive content appearing within your app");
    expect(doc).toContain("developer.apple.com/news/?id=ks775ehf");
  });

  it("covers the website's fixed lists as well as the ones our team makes", () => {
    const lists = row(/^ Collections fixed/);
    expect(lists).toContain("`apps/web/src/consumer/lib/collections.ts`");
    expect(lists).toMatch(/date nights/i);
    expect(lists).toMatch(/rooftops/i);
  });

  it("warns that both stores may go higher, and guesses at no country", () => {
    expect(doc).toContain("PEGI 16 or PEGI 18");
    expect(doc).not.toMatch(/Kenya included/i);
    const listing = read("docs/store/listing.md");
    expect(listing).toMatch(/16\+ or 18\+/);
    expect(read("docs/store/STORE-READINESS.md")).toMatch(/could be 18\+/);
  });
});
