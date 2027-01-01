// /child-safety and /delete-account on the web say what the landing site's pages say, word for word.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { htmlLines, readRepo, tidy } from "@/test/legal-doc";
import ChildSafety from "../child-safety/page";
import DeleteAccount from "../delete-account/page";
import Privacy from "../privacy/page";

const company = readRepo("apps/site/src/lib/company.ts");
const value = (name: string) => new RegExp(`\\b${name}\\b\\s*[:=]\\s*(?:configured \\|\\| )?'?([^',;]+)'?`).exec(company)![1]!;

/** The site page's source with its values filled in: the title, the lead and the text column. */
function siteLines(slug: string): string[] {
  const [, front, body] = readRepo(`apps/site/src/pages/${slug}/index.astro`).split(/^---$/m) as [string, string, string];
  const intro = /<PageIntro([\s\S]*?)\/>/.exec(body)![1]!;
  const title = /title="([^"]*)"/.exec(intro)![1]!;
  const lead = /lead=\{`([^`]*)`\}|lead="([^"]*)"/.exec(intro)!;
  // A sentence that shows only with parties on: the site page keeps it in `partyWords`.
  const partyWords = process.env.PARTIES === "on" ? (/const partyWords = [^?]*\? '([^']*)'/.exec(front)?.[1] ?? "missing") : "";
  const values: Record<string, string> = {
    partyWords,
    // What the site page says of form details, in the build that is run by default.
    formWords: /const formWords = byHand \? '([^']*)'/.exec(front)?.[1] ?? "missing",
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
  it("says the same words with parties on", () => {
    vi.stubEnv("PARTIES", "on");
    expect(htmlLines(/<article[^>]*>([\s\S]*)<\/article>/.exec(renderToStaticMarkup(<Page />))![1]!)).toEqual(siteLines(slug));
    vi.unstubAllEnvs();
  });
  it("links to nothing that is not there", () => {
    vi.unstubAllEnvs();
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!).filter((h) => !/^(mailto:|#)/.test(h));
    for (const h of hrefs) expect(["/privacy", "/terms"]).toContain(h);
  });
});

describe("/delete-account, what goes and what stays", () => {
  const words = () => htmlLines(renderToStaticMarkup(<DeleteAccount />)).join(" ").replace(/\*\*/g, "");
  it("says when a shared plan is called off, and does not claim the list of what stays is all", () => {
    const w = words();
    for (const s of [
      "If nobody else in it can run it, it is called off when your account is deleted.",
      "Records of what you approved, with your account's random ID: 7 years. After your account is deleted, a record of what you approved keeps only that you approved it, for what and when: our nightly clean-up removes the name and notes you typed, once the approval is used or has run out.",
      "Records of what Plansy did for you, with your account's random ID: 7 years.",
      "A claim you made on a venue in your account, with your role, any link you gave and your account's random ID: 7 years after it ends. If it is still open, it ends when your account is deleted.",
      "A claim sent with the form on our website is not tied to your account, so it stays. To have it deleted, email support@nucleus.business.",
      "Things you typed for others, such as a plan's title, a crew's name, a note on a suggestion or a friend's name: as long as the plan or crew is kept.",
      "Your account's random ID on a deletion list, so that a restored backup cannot bring your account back: 45 days.",
      "If we ever restore one, we delete your account again before it is used.",
      "With Takes you keep, a scrambled code of the phone and network used, to stop fake reviews: 90 days.",
    ]) expect(w).toContain(s);
    expect(w).not.toMatch(/We keep only these|We never restore them into use/);
    expect(w).not.toMatch(/\bpart(y|ies)\b/i);
  });
  it("says how long a removal request is kept", () => {
    expect(words().split("We keep a removal request itself, and what we did, for 7 years.")).toHaveLength(2);
  });
  it("with parties on, says the party you host stays, called off", () => {
    vi.stubEnv("PARTIES", "on");
    expect(words()).toContain("A party you host that others have joined or answered stays for them. If it is still to come, it is called off when your account is deleted, and those coming are told. Your answer to a party, with your first name, stays on its guest list until your account is deleted.");
    vi.unstubAllEnvs();
  });
});

// pxL2: one sentence on what is left of an approval, in every place that tells it.
describe("what a deleted account approved", () => {
  const SENTENCE = "After your account is deleted, a record of what you approved keeps only that you approved it, for what and when: our nightly clean-up removes the name and notes you typed, once the approval is used or has run out.";
  it.each([
    ["apps/web/app/(consumer)/delete-account/page.tsx", 1],
    ["apps/web/app/(consumer)/privacy/page.tsx", 1],
    ["apps/site/src/pages/delete-account/index.astro", 1],
    ["apps/site/src/pages/privacy/app.astro", 2], // the table of keep times, and what deletion does
    ["docs/legal/01-privacy-notice.md", 2],
    ["docs/legal/08-record-of-processing.md", 1],
    ["docs/legal/19-tester-privacy-check.md", 1],
    ["apps/api/src/modules/privacy/routes.ts", 1], // the note in the copy of a person's own data
  ])("%s says it in the same words", (file, times) => {
    expect(readRepo(file).split(SENTENCE)).toHaveLength(times + 1);
    expect(readRepo(file)).not.toMatch(/even after the booking itself no longer has them/);
  });
  // pxL2-fix1: "keeps only" is not all of it. Beside it, each place says that the random ID stays.
  it.each([
    ["apps/web/app/(consumer)/privacy/page.tsx", 1],
    ["apps/site/src/pages/privacy/app.astro", 2],
    ["docs/legal/01-privacy-notice.md", 2],
    ["docs/legal/08-record-of-processing.md", 1],
  ])("%s says that the account's random ID stays", (file, times) => {
    expect(readRepo(file).split(`${SENTENCE} Your account's random ID stays in the record.`)).toHaveLength(times + 1);
  });
  it("shows the random ID on both pages of the web app", () => {
    const words = (page: Parameters<typeof renderToStaticMarkup>[0]) => htmlLines(renderToStaticMarkup(page)).join(" ").replace(/\*\*/g, "");
    expect(words(<Privacy />)).toContain(`${SENTENCE} Your account's random ID stays in the record.`);
    expect(words(<DeleteAccount />)).toContain(`Records of what you approved, with your account's random ID: 7 years. ${SENTENCE}`);
  });
  it("shows on both pages of the web app", () => {
    for (const page of [<DeleteAccount key="d" />, <Privacy key="p" />]) expect(htmlLines(renderToStaticMarkup(page)).join(" ")).toContain(SENTENCE);
  });
  it("leaves the keeping period to the advocate", () => {
    expect(readRepo("docs/legal/19-tester-privacy-check.md")).toMatch(/^\| 34 \|.*`user_approvals`.*For the advocate to confirm: may each one be kept this long\? \|$/m);
    expect(readRepo("docs/legal/README.md")).toMatch(/^9\. \*\*Retention marked \[A\]:\*\* especially 7 years for consents, approvals,/m);
  });
});
