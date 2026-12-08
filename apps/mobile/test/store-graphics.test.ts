// The Google Play graphics (scripts/store-graphics): the committed PNGs, their rules, and a re-render.
// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { COLORS, FILES, PATHS, PLAY_RULES, TEXT, featureHtml, iconHtml } from "../scripts/store-graphics/config.mjs";
import { render } from "../scripts/store-graphics/run.mjs";
import { readPngInfo } from "../scripts/store-shots/png.mjs";

const read = (name: string) => readFileSync(join(PATHS.outDir, name));
const tmp = mkdtempSync(join(tmpdir(), "store-graphics-test-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const chromiumPresent = ["/opt/pw-browsers/chromium", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"].some(existsSync) || !!process.env.CHROMIUM_PATH;

describe("the committed icon", () => {
  it("is exactly 512 x 512, a 32-bit PNG (RGBA) and under 1 MB", () => {
    const buf = read(FILES.icon);
    const info = readPngInfo(buf);
    expect([info.width, info.height]).toEqual([512, 512]);
    expect({ depth: info.bitDepth, colorType: info.colorType, interlace: info.interlace }).toEqual({ depth: 8, colorType: 6, interlace: 0 });
    expect(buf.length).toBeLessThan(PLAY_RULES.icon.maxBytes);
    expect(statSync(join(PATHS.outDir, FILES.icon)).size).toBeLessThan(1024 * 1024);
  });
});

describe("the committed feature graphic", () => {
  it("is exactly 1024 x 500 with no alpha channel", () => {
    const info = readPngInfo(read(FILES.feature));
    expect([info.width, info.height]).toEqual([1024, 500]);
    expect(info.hasAlpha).toBe(false);
    expect({ depth: info.bitDepth, colorType: info.colorType }).toEqual({ depth: 8, colorType: 2 });
  });
});

describe("what the pictures say", () => {
  it("the only words are the name and the listing subtitle", () => {
    expect(TEXT).toEqual({ name: "Plansy", line: "Decide tonight with friends" });
    const listing = readFileSync(join(PATHS.outDir, "../listing.md"), "utf8");
    expect(listing).toContain("```\nDecide tonight with friends\n```");
  });

  it("the feature page holds one line of text, the subtitle, and shows the name as the brand wordmark", () => {
    const html = featureHtml({
      wordmarkSvg: readFileSync(PATHS.wordmarkWhiteSvg),
      fontData: { 800: Buffer.from("x"), 600: Buffer.from("x") },
    });
    const body = html.slice(html.indexOf("<body>"));
    const text = body.replace(/<img[^>]*>/g, "").replace(/<[^>]+>/g, "").trim();
    expect(text).toBe(TEXT.line);
    expect(body).toContain(`alt="${TEXT.name}"`);
    expect(html).not.toMatch(/https?:\/\//);
  });

  it("the icon page has no text and no outside address", () => {
    const html = iconHtml({ iconSvg: readFileSync(PATHS.iconSvg) });
    const body = html.slice(html.indexOf("<body>"));
    expect(body.replace(/<[^>]+>/g, "").trim()).toBe("");
    expect(html).not.toMatch(/https?:\/\//);
  });

  it("uses only brand colours and files that are in the repo", () => {
    const icon = readFileSync(PATHS.iconSvg, "utf8");
    expect(icon).toContain(COLORS.gradientFrom);
    expect(icon).toContain(COLORS.gradientTo);
    for (const f of [PATHS.iconSvg, PATHS.wordmarkWhiteSvg, ...Object.values(PATHS.fontFiles)]) expect(existsSync(f), f).toBe(true);
  });
});

describe.skipIf(!chromiumPresent)("re-running the script", () => {
  it("gives the same sizes and rules, with no network", async () => {
    const written = await render(tmp);
    expect(written.map((w) => w.file.split("/").pop())).toEqual([FILES.icon, FILES.feature]);
    const icon = readPngInfo(readFileSync(join(tmp, FILES.icon)));
    const feature = readPngInfo(readFileSync(join(tmp, FILES.feature)));
    expect([icon.width, icon.height, icon.colorType]).toEqual([512, 512, 6]);
    expect([feature.width, feature.height, feature.hasAlpha]).toEqual([1024, 500, false]);
    expect(statSync(join(tmp, FILES.icon)).size).toBeLessThan(1024 * 1024);
  }, 60000);
});
