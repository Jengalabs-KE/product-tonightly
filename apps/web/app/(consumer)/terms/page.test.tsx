// The terms people accept are the words in docs/legal/02-terms-of-use.md, under the same version mark.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { TERMS_VERSION } from "@/src/consumer/session/onboarding";
import { articleOf, docLines, hasOpenMarks, htmlLines, publicPart, readRepo as read } from "@/test/legal-doc";
import TermsOfUse from "./page";

const doc = read("docs/legal/02-terms-of-use.md");
const terms = publicPart(doc, "Plansy terms of use");
const lines = docLines(terms);
const mark = /\*\*Version:\*\* \[([^\]]+)\]/.exec(terms)![1]!;

const html = renderToStaticMarkup(<TermsOfUse />);
const pageLines = htmlLines(articleOf(html));
const hrefsIn = (h: string) => [...h.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!);

describe("/terms", () => {
  it("says the same words as the document, in the same order, bold included", () => {
    expect(lines.length).toBeGreaterThan(50);
    expect(pageLines).toEqual(lines);
  });

  it("would fail if bold were taken off", () => {
    expect(htmlLines("<li>You must be 18 or over.</li>")).not.toEqual(docLines("- You must be **18 or over**."));
    expect(htmlLines("<li>You must be <strong>18 or over</strong>.</li>")).toEqual(docLines("- You must be **18 or over**."));
  });

  it("shows the version people accept, on the web and on the phone", () => {
    expect(TERMS_VERSION).toBe(mark);
    expect(read("apps/mobile/src/shell/config.ts")).toContain(`export const TERMS_VERSION = "${mark}";`);
    expect(pageLines.join("\n")).toContain(`**Version:** [${mark}].`);
  });

  it("says Draft at the top exactly while the document carries open marks", () => {
    const top = html.slice(0, html.indexOf("<article"));
    expect(/\bDraft\b/.test(top)).toBe(hasOpenMarks(doc, terms));
  });

  it("does not count the version mark as a gap, so the Draft line can be switched off", () => {
    const approved = "## Plansy terms of use\n\n**Version:** [TOU-1].\n\nAll filled in.";
    expect(hasOpenMarks(approved, approved)).toBe(false);
    expect(hasOpenMarks(approved, `${approved} [amount]`)).toBe(true);
  });

  it("links only to pages that exist, each link's name being what is on screen", () => {
    const hrefs = hrefsIn(html);
    expect(hrefs).toEqual(expect.arrayContaining(["/privacy", "/community-rules", "/takedown-policy", "/child-safety", "/delete-account", "mailto:support@nucleus.business"]));
    for (const h of hrefs.filter((h) => !h.startsWith("mailto:"))) {
      expect(existsSync(fileURLToPath(new URL(`..${h}/page.tsx`, import.meta.url))), h).toBe(true);
    }
    expect(html).not.toContain("aria-label");
    expect(pageLines.join("\n")).toContain("**privacy notice** [link]");
    expect(html).toMatch(/<a href="\/privacy"><strong>privacy notice<\/strong> \[link\]<\/a>/);
  });

  it("opens the app's notice and the site's pages once the site has an address", async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_LANDING_URL", "https://site.example.test");
    const Page = (await import("./page")).default;
    const hrefs = hrefsIn(renderToStaticMarkup(<Page />));
    vi.unstubAllEnvs();
    expect(hrefs).toContain("https://site.example.test/privacy/app/");
    expect(hrefs).not.toContain("https://site.example.test/privacy");
  });

  it("prints without the site's bars, in dark ink", () => {
    const css = /@media print\{([\s\S]*?)<\/style>/.exec(html)![1]!;
    for (const bar of [".c-top", ".c-tabs", ".c-foot", ".c-skip"]) expect(css).toContain(bar);
    expect(css).toMatch(/color:#000 !important/);
  });
});
