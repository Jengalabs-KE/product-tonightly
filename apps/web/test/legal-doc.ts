// How the legal page tests read a draft in docs/legal and a drawn page: block by block, bold included.
import { readFileSync } from "node:fs";

export const readRepo = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

export const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** The part of a draft that users see: from its own "## " heading to the next rule. */
export const publicPart = (doc: string, title: string) => doc.slice(doc.indexOf(`## ${title}`)).split(/^---$/m)[0]!;

/** One line for each heading, paragraph, bullet and table cell. `**` marks stay. */
export function docLines(part: string): string[] {
  return part
    .split("\n")
    .flatMap((l) => (l.startsWith("|") ? (/^\|[\s:|-]+\|$/.test(l) ? [] : l.slice(1, -1).split("|")) : [l.replace(/^(#+|-) /, "")]))
    .map((l) => tidy(l.replace(/`/g, "")))
    .filter(Boolean);
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&#x27;": "'", "&lt;": "<", "&gt;": ">" };

/** The same lines, read from drawn HTML. */
export function htmlLines(html: string): string[] {
  return html
    .replace(/<\/?(strong|b)(\s[^>]*)?>/g, "**")
    .replace(/<\/(h1|h2|p|li|th|td)>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|quot|#x27|lt|gt);/g, (e) => ENTITIES[e]!)
    .split("\n")
    .map(tidy)
    .filter(Boolean);
}

export const articleOf = (html: string) => /<article[^>]*>([\s\S]*)<\/article>/.exec(html)![1]!;

/** True while a draft has open marks: its Draft line, or a [gap]. The version mark is in brackets but is no gap. */
export const hasOpenMarks = (doc: string, part: string) =>
  /^> \*\*Draft/m.test(doc) || /\[[^\]]+\]/.test(part.replace(/\*\*Version:\*\* \[[^\]]+\]/, ""));
