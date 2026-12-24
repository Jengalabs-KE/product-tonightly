// The page shows the words of docs/legal/05-takedown-policy.md, the part meant for users, and says Draft while it is one.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { articleOf, docLines, hasOpenMarks, htmlLines, publicPart, readRepo } from "@/test/legal-doc";
import TakedownPolicy from "./page";

const doc = readRepo("docs/legal/05-takedown-policy.md");
const part = publicPart(doc, "Plansy takedown and correction policy");
const html = renderToStaticMarkup(<TakedownPolicy />);

describe("/takedown-policy", () => {
  it("says the same words as the document, in the same order, bold included", () => {
    expect(docLines(part).length).toBeGreaterThan(20);
    expect(htmlLines(articleOf(html))).toEqual(docLines(part));
    expect(htmlLines(articleOf(html))).toContain("**Version:** [TD-1].");
  });

  it("says Draft at the top exactly while the document carries open marks", () => {
    expect(/\bDraft\b/.test(html.slice(0, html.indexOf("<article")))).toBe(hasOpenMarks(doc, part));
  });

  it("shows nothing the document keeps to ourselves", () => {
    expect(html).not.toMatch(/not shown|Notes for the advocate|Moderation timings|Internal procedure/i);
  });
});
