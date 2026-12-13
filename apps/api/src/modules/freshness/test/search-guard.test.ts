// Guard (ps25 review finding 3): the LAST migration that defines ranking.search must carry the start-time rule.
// Another branch (pt26) replaces ranking.search in a later-sorting migration; if it is merged with the old
// window, search would show started events again. This test fails then. No database.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../../../supabase/migrations");
const DEFINES = /create\s+or\s+replace\s+function\s+ranking\.search\s*\(/i;

describe("the newest ranking.search keeps the ps25 window rule", () => {
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const last = [...files].reverse().find((f) => DEFINES.test(readFileSync(resolve(dir, f), "utf8")));

  it("finds a definition", () => {
    expect(last).toBeTruthy();
  });

  it("its body has ev_explicit, the default ev_from at the moment asked, and the start-time condition", () => {
    const text = readFileSync(resolve(dir, last as string), "utf8");
    const start = text.search(DEFINES);
    // The body runs to the next "create" statement, or the end of the file.
    const rest = text.slice(start + 1);
    const next = rest.search(/\bcreate\s+(or\s+replace\s+)?(function|table|view|index|type)\b/i);
    const body = next === -1 ? rest : rest.slice(0, next);
    expect(body, `${last} must keep the ps25 rule`).toContain("ev_explicit boolean");
    expect(body, `${last} must keep the ps25 rule`).toContain("ev_from timestamptz := coalesce(ranking.as_time(f ->> 'from'), c.at)");
    expect(body, `${last} must keep the ps25 rule`).toContain("d.starts_at >= ev_from or (ev_explicit and");
  });
});
