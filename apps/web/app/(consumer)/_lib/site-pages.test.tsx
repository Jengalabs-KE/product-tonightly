// /child-safety and /delete-account on the web say what the landing site's pages say, word for word.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { htmlLines, readRepo, tidy } from "@/test/legal-doc";
import ChildSafety from "../child-safety/page";
import DeleteAccount from "../delete-account/page";

const company = readRepo("apps/site/src/lib/company.ts");
const value = (name: string) => new RegExp(`\\b${name}\\b\\s*[:=]\\s*(?:configured \\|\\| )?'?([^',;]+)'?`).exec(company)![1]!;

/** The site page's source with its values filled in: the title, the lead and the text column. */
function siteLines(slug: string): string[] {
  const [, front, body] = readRepo(`apps/site/src/pages/${slug}/index.astro`).split(/^---$/m) as [string, string, string];
  const intro = /<PageIntro([\s\S]*?)\/>/.exec(body)![1]!;
  const title = /title="([^"]*)"/.exec(intro)![1]!;
  const lead = /lead=\{`([^`]*)`\}|lead="([^"]*)"/.exec(intro)!;
  const values: Record<string, string> = {
    email: value("CONTACT_EMAIL"), "COMPANY.name": value("name"), "COMPANY.number": value("number"),
    "COMPANY.tradingAs": value("tradingAs"), DELETION_DAYS: value("DELETION_DAYS"), DELETION_GRACE_DAYS: value("DELETION_GRACE_DAYS"),
    updated: /const updated = '([^']*)'/.exec(front)?.[1] ?? "",
  };
  const fill = (s: string) => s.replace(/\$?\{([\w.]+)\}/g, (all, k: string) => values[k] ?? all);
  const prose = /<Prose>([\s\S]*)<\/Prose>/.exec(body)![1]!.replace(/href=\{`[^`]*`\}/g, "");
  return [tidy(title), tidy(fill(lead[1] ?? lead[2]!)), ...htmlLines(fill(prose).replace(/\s+/g, " ")).map((l) => l.replace(/&amp;/g, "&"))];
}

describe.each([
  ["child-safety", ChildSafety],
  ["delete-account", DeleteAccount],
] as const)("/%s", (slug, Page) => {
  const html = renderToStaticMarkup(<Page />);
  it("says the same words as the site's page, in the same order, bold included", () => {
    const lines = siteLines(slug);
    expect(lines.length).toBeGreaterThan(20);
    expect(lines.join("\n")).not.toMatch(/\{|\}/);
    expect(htmlLines(/<article[^>]*>([\s\S]*)<\/article>/.exec(html)![1]!)).toEqual(lines);
  });
  it("links to nothing that is not there", () => {
    vi.unstubAllEnvs();
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!).filter((h) => !/^(mailto:|#)/.test(h));
    for (const h of hrefs) expect(["/privacy", "/terms"]).toContain(h);
  });
});
