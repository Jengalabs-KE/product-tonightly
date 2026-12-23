// The page shows the words of docs/legal/04-community-rules.md, the part meant for users, and says Draft while it is one.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { articleOf, docLines, hasOpenMarks, htmlLines, publicPart, readRepo } from "@/test/legal-doc";
import CommunityRules from "./page";

const doc = readRepo("docs/legal/04-community-rules.md");
const part = publicPart(doc, "Plansy community rules");
const html = renderToStaticMarkup(<CommunityRules />);

describe("/community-rules", () => {
  it("says the same words as the document, in the same order, bold included", () => {
    expect(docLines(part).length).toBeGreaterThan(20);
    expect(htmlLines(articleOf(html))).toEqual(docLines(part));
    expect(htmlLines(articleOf(html))).toContain("**Version:** [CR-1].");
  });

  it("says Draft at the top exactly while the document carries open marks", () => {
    expect(/\bDraft\b/.test(html.slice(0, html.indexOf("<article")))).toBe(hasOpenMarks(doc, part));
  });

  it("shows nothing the document keeps to ourselves", () => {
    expect(html).not.toMatch(/not shown|Notes for the advocate|Moderation timings|Internal procedure/i);
  });
});
