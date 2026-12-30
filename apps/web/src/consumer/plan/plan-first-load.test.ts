// The plan page has a weight limit (apps/web/scripts). One helper taken from a schema file of
// @tonightly/contracts puts every plan schema and the checking library (about 40 KB) into its first load, and
// nothing looks wrong until the size check fails. This reads the page's own imports, and those of ui-web and core behind
// them, and names the file that does.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const WEB = resolve(import.meta.dirname, "../../..");
const CONTRACTS = resolve(WEB, "../../packages/contracts/src");
/** Our other packages that a page takes code from: the walk goes into them too. */
const PACKAGES: Record<string, string> = { "@tonightly/ui-web": "ui-web/src/index.ts", "@tonightly/ui-web/v2": "ui-web/src/v2/index.ts", "@tonightly/core": "core/src/index.ts" };
const ENTRIES = ["app/layout.tsx", "app/(consumer)/layout.tsx", "app/(consumer)/plans/layout.tsx", "app/(consumer)/plans/[planId]/page.tsx"];

type Take = { from: string; names: string[] | "all" };

/** What a file takes at run time: `import type` and `import()` are left out, as the bundler leaves them. */
function takes(file: string): Take[] {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest);
  return source.statements.flatMap((s): Take[] => {
    if (ts.isImportDeclaration(s) && ts.isStringLiteral(s.moduleSpecifier)) {
      const from = s.moduleSpecifier.text;
      const clause = s.importClause;
      if (!clause) return [{ from, names: "all" }];
      if (clause.phaseModifier === ts.SyntaxKind.TypeKeyword) return [];
      const named = clause.namedBindings;
      if (clause.name || (named && ts.isNamespaceImport(named))) return [{ from, names: "all" }];
      const names = (named?.elements ?? []).filter((e) => !e.isTypeOnly).map((e) => (e.propertyName ?? e.name).getText(source));
      return names.length ? [{ from, names }] : [];
    }
    if (ts.isExportDeclaration(s) && s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier) && !s.isTypeOnly) {
      const from = s.moduleSpecifier.text;
      if (!s.exportClause || !ts.isNamedExports(s.exportClause)) return [{ from, names: "all" }];
      const names = s.exportClause.elements.filter((e) => !e.isTypeOnly).map((e) => (e.propertyName ?? e.name).getText(source));
      return names.length ? [{ from, names }] : [];
    }
    return [];
  });
}

const fileOf = (path: string) => [path, `${path}.ts`, `${path}.tsx`, join(path, "index.ts"), join(path, "index.tsx")].find((p) => /\.tsx?$/.test(p) && existsSync(p));

const contractFiles = readdirSync(CONTRACTS).filter((f) => f.endsWith(".ts") && f !== "index.ts").map((f) => join(CONTRACTS, f));
const definedIn = new Map(
  contractFiles.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/^export (?:async )?(?:const|function|class) (\w+)/gm)].map((m) => [m[1]!, f] as const)),
);
/** True when bundling this contract file brings the checking library with it. */
function heavy(file: string, seen = new Set<string>()): boolean {
  if (seen.has(file)) return false;
  seen.add(file);
  return takes(file).some(({ from }) => from === "zod" || (from.startsWith(".") && heavy(fileOf(resolve(dirname(file), from))!, seen)));
}

function walk(entries = ENTRIES) {
  const files = new Set<string>();
  const found: string[] = [];
  const queue = entries.map((e) => join(WEB, e));
  while (queue.length) {
    const file = queue.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    const name = relative(WEB, file);
    for (const { from, names } of takes(file)) {
      if (from === "zod" || from.startsWith("zod/")) found.push(`${name} takes ${from}`);
      else if (from === "@tonightly/contracts") {
        if (names === "all") found.push(`${name} takes all of ${from}`);
        else
          for (const n of names) {
            const home = definedIn.get(n);
            if (!home || heavy(home)) found.push(`${name} takes ${n} from ${home ? relative(CONTRACTS, home) : "a file this test cannot find"}`);
          }
      } else if (PACKAGES[from]) queue.push(join(CONTRACTS, "../..", PACKAGES[from]));
      else if (from.startsWith(".") || from.startsWith("@/")) {
        const next = fileOf(from.startsWith("@/") ? join(WEB, from.slice(2)) : resolve(dirname(file), from));
        if (next) queue.push(next);
      }
    }
  }
  return { files: [...files].map((f) => relative(WEB, f)), found };
}

describe("the plan page's first load", () => {
  it("takes nothing that brings the API's schemas with it", () => {
    // The reading itself first: it knows a heavy contract file from a light one.
    expect(["comingOf", "allGoneText", "ApiCallError", "eventOffHeadline"].map((n) => heavy(definedIn.get(n)!))).toEqual([true, true, false, false]);
    const { files, found } = walk();
    expect(files).toEqual(expect.arrayContaining(["src/consumer/plan/PlanHome.tsx", "src/consumer/plan/Pitches.tsx", "src/consumer/plan/PlanHeader.tsx", "src/consumer/session/SessionProvider.tsx"]));
    expect(files).toEqual(expect.arrayContaining(["../../packages/ui-web/src/index.ts", "../../packages/ui-web/src/v2/structure.tsx"]));
    expect(found).toEqual([]);
  });

  // They are fetched after the page or on a tap. A schema taken here is a second download of what the API client
  // already brings. IDecideHome is not listed: it needs the "I decide" helpers, which live beside their schemas.
  it("and nor do the parts that plan page fetches later", () => {
    const later = ["Decided", "SwipeView", "PitchSearch", "LeaveSheet", "LeaveBillNote"].map((n) => `src/consumer/plan/${n}.tsx`);
    const { files, found } = walk(later);
    expect(files).toEqual(expect.arrayContaining(later));
    expect(found).toEqual([]);
  });
});

describe("the first load of Activity and of the list of plans", () => {
  const shell = ["app/layout.tsx", "app/(consumer)/layout.tsx"];
  it.each([
    ["/activity", [...shell, "app/(consumer)/activity/page.tsx"], ["src/consumer/activity/Activity.tsx", "src/consumer/activity/NoAccountActivity.tsx", "src/consumer/activity/linkState.ts"]],
    ["/plans", [...shell, "app/(consumer)/plans/layout.tsx", "app/(consumer)/plans/page.tsx"], ["src/consumer/plan/PlansList.tsx", "src/consumer/kept/pruneKept.ts"]],
  ])("%s takes nothing that brings the API's schemas with it", (_page, entries, own) => {
    const { files, found } = walk(entries);
    expect(files).toEqual(expect.arrayContaining([...own, "src/consumer/plan/KeptPlans.tsx", "src/consumer/kept/browserPlans.ts", "src/consumer/activity/useLinkLines.ts"]));
    expect(found).toEqual([]);
  });
});
