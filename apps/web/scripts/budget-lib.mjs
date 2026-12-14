// First-screen budget (T50). "First screen" = the bytes sent for the first view of a page on a first
// visit with an empty cache, as a browser transfers them: the HTML document plus every script,
// stylesheet and preloaded font it names in <head> or its body tags, each gzip-compressed. Images
// are not counted: lists draw art, and photos load lazily after the first screen.

export const DEFAULT_BUDGET_BYTES = 300 * 1000;

/** The same-site files a page needs for its first view, from its HTML. */
export function assetsOf(html) {
  const out = new Set();
  const add = (u) => {
    if (u && u.startsWith("/_next/")) out.add(u.split("#")[0]);
  };
  // A script marked nomodule is for old browsers only; a current phone does not download it.
  for (const m of html.matchAll(/<script[^>]*\ssrc="([^"]+)"[^>]*>/g)) if (!/\snoModule\b|\snomodule\b/i.test(m[0])) add(m[1]);
  for (const m of html.matchAll(/<link[^>]*>/g)) {
    const tag = m[0];
    const href = /\shref="([^"]+)"/.exec(tag)?.[1];
    if (/rel="(stylesheet|modulepreload)"/.test(tag) || /rel="preload"[^>]*as="(font|script|style)"/.test(tag)) add(href);
  }
  return [...out];
}

/** rows: [{ route, parts: [{ url, bytes }] }]. Returns each route's total and whether it is over. */
export function checkBudget(rows, limit = DEFAULT_BUDGET_BYTES) {
  const results = rows.map((r) => {
    const total = r.parts.reduce((n, p) => n + p.bytes, 0);
    return { route: r.route, total, over: total > limit, parts: r.parts };
  });
  return { limit, results, ok: results.every((r) => !r.over) };
}

export const kb = (n) => `${(n / 1000).toFixed(1)} KB`;

export function formatReport(report, all = false) {
  const lines = [];
  for (const r of report.results) {
    lines.push(`${r.over ? "OVER" : "ok  "} ${r.route}: ${kb(r.total)} of ${kb(report.limit)}`);
    const biggest = [...r.parts].sort((a, b) => b.bytes - a.bytes).slice(0, all ? 100 : 5);
    for (const p of biggest) lines.push(`       ${kb(p.bytes).padStart(9)}  ${p.url}`);
  }
  lines.push(report.ok ? "Budget kept." : "Budget broken: a first screen is over.");
  return lines.join("\n");
}
