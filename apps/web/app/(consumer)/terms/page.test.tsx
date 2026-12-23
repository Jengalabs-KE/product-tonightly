// The terms people accept are the words in docs/legal/02-terms-of-use.md, under the same version mark.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TERMS_VERSION } from "@/src/consumer/session/onboarding";
import TermsOfUse from "./page";

const read = (path: string) => readFileSync(new URL(`../../../../../${path}`, import.meta.url), "utf8");
const doc = read("docs/legal/02-terms-of-use.md");
// The terms themselves: from their heading to the rule that starts the notes for the advocate.
const terms = doc.slice(doc.indexOf("## Plansy terms of use")).split(/^---$/m)[0]!;
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
const docLines = terms.split("\n").map((l) => tidy(l.replace(/^(#+|-) /, "").replace(/\*\*|`/g, ""))).filter(Boolean);
const mark = /\*\*Version:\*\* \[([^\]]+)\]/.exec(terms)![1]!;

const html = renderToStaticMarkup(<TermsOfUse />);
const article = /<article[^>]*>([\s\S]*)<\/article>/.exec(html)![1]!;
const ENTITIES: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&#x27;": "'", "&lt;": "<", "&gt;": ">" };
const pageLines = article
  .replace(/<\/(h1|h2|p|li)>/g, "\n")
  .replace(/<[^>]+>/g, "")
  .replace(/&(amp|quot|#x27|lt|gt);/g, (e) => ENTITIES[e]!)
  .split("\n").map(tidy).filter(Boolean);

describe("/terms", () => {
  it("says the same words as the document, in the same order", () => {
    expect(docLines.length).toBeGreaterThan(50);
    expect(pageLines).toEqual(docLines);
  });

  it("shows the version people accept, on the web and on the phone", () => {
    expect(TERMS_VERSION).toBe(mark);
    expect(read("apps/mobile/src/shell/config.ts")).toContain(`export const TERMS_VERSION = "${mark}";`);
    expect(pageLines.join("\n")).toContain(`Version: [${mark}].`);
  });

  it("says Draft at the top exactly while the document carries open marks", () => {
    const open = /^> \*\*Draft/m.test(doc) || /\[[^\]]+\]/.test(terms);
    const top = html.slice(0, html.indexOf("<article"));
    expect(/\bDraft\b/.test(top)).toBe(open);
  });

  it("links only to pages that exist", () => {
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!);
    expect(hrefs).toContain("/privacy");
    expect(hrefs).toContain("mailto:support@nucleus.business");
    // No landing site address is set here, so nothing points at one.
    expect(hrefs.filter((h) => h !== "/privacy" && !h.startsWith("mailto:"))).toEqual([]);
  });

  it("prints without the site's bars, in dark ink", () => {
    const css = /@media print\{([\s\S]*?)<\/style>/.exec(html)![1]!;
    for (const bar of [".c-top", ".c-tabs", ".c-foot", ".c-skip"]) expect(css).toContain(bar);
    expect(css).toMatch(/color:#000 !important/);
  });
});
