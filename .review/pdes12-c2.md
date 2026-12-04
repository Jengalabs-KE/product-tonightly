Check: 2
Fixed: 0
Still open: 2
Tests: pass
1. [still open] apps/admin/src/components/QueueBench.tsx:249 The `field` rename itself is complete and correct. But the fix diff also renamed a different class, the queue bench's field table `fields` to `admin-fields`, and left its four rules as `.fields` (apps/admin/app/globals.css:156-159). That is a new major regression: on the verification bench the table loses its full width, the 34% muted label column, the "●" mark on fields that have evidence and the highlight on cells the curator edited. Details below.
2. [still open] apps/admin/e2e/shots/shots.spec.ts:12 `docs/design/fix-2026-12-04/pdes12/` does not exist (`ls`: No such file or directory). `docker ps`: "failed to connect to the docker API at unix:///var/run/docker.sock ... no such file or directory". No e2e or shots ran, so I have seen no picture. Nothing drawn or invented.

## Evidence

Reviewer: fresh session, opus, effort high. Read only the fix1c diff (`git diff 64bba1bc^1 64bba1bc`) and its tests.

### Major 1: what is fixed
- Grep for the bare class at 64bba1bc, `git grep -nE 'className=[^>]*\bfield\b|\.field\b' -- apps/admin`: no `className` or CSS selector uses `field` any more. What is left is data properties only (`v.field`, `s.field`, `h.field`, `w.field`, `data-field=`), which are unchanged. No template string, `clsx`-style join or e2e selector uses `.field` (the e2e uses `[data-field]` and `data-testid="fields"`).
- 87 `className="admin-field"` or `"admin-field check"` uses on 18 app files. The review's "88 uses on 19 files" counted the prefix `className="field`, which also matched `className="fields"` in QueueBench. That is most likely how the table class got caught by the rename (see below).
- CSS: all 6 old `.field` rules (globals.css:129-140) have an `admin-field` twin, same place, same order, same compound shape, so same specificity.
- Kit-clash check (same rule as `polish.test.tsx:96`, plus a wider one that also reads `.p2 .x` inside selector lists) against `origin/main` (e5f18cf, 4 Dec 04:47) `packages/ui-web/src/v2/v2.css`: `[]` and `[]`. Same against this branch's kit. The console's class names in markup also do not meet any `.p2 .x` kit rule. Classes the kit uses only inside its own compounds (`.p2 .shelf-h .row`, `.p2 .pl-rank .n` and so on) cannot reach console markup.
- `git merge-tree --write-tree origin/main origin/oracle/pdes12`: clean, tree 5583eaf, no conflict. Main adds `trending/page.tsx`, `TrendingQueue.tsx` and `TrendingRunNow.tsx`. None of them uses the class `field`, and the clash check on the merged tree is also `[]`.

### Major 1: the new major in the fix diff
- `QueueBench.tsx:249` was `<table className="fields" data-testid="fields">` and is now `className="admin-fields"`. The brief asked to rename `field`, not `fields`, and main's kit has no `.p2 .fields` rule, so there was no reason to change it.
- `globals.css:156-159` still read `.fields { width: 100%; }`, `.fields td:first-child { width: 34%; … }`, `.fields tr.has-evidence td:first-child::after { content: " ●"; … }`, `.fields tr.edited td:last-child { background: var(--warn-bg); }`. Nothing styles `admin-fields` (`git grep admin-fields` finds only the TSX line).
- Effect: on `/queue/[id]` a curator no longer sees which fields have evidence (the dot) or which values they have changed before they press publish (the highlight). No test caught it: `polish.test.tsx` does not check `.fields`, and the e2e reaches the table by test id.
- Fix (for the next fixer, not done here): put back `className="fields"` at QueueBench.tsx:249, or rename the four `.fields` rules to `.admin-fields`. Then add a guard that every class used in console markup has a rule.
- The hand-over's self-check says "no class" changed besides `field`. That is not true.

### Major 2
- No change since round 1: no folder, no JPEGs, no e2e or shots pass lines. This container has no Docker either, so I could not run them.

## Tests (on oracle/pdes12 at 64bba1b, each under `timeout 900`)
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass.
- `pnpm --filter @tonightly/ui-web build`: pass ("Wrote dist/tokens.css, dist/styles.css and dist/v2.css").
- `pnpm --filter @tonightly/admin test`: pass, "Test Files 3 passed (3), Tests 41 passed (41)".
- `pnpm --filter @tonightly/admin exec vitest run -c test/collections/vitest.config.ts --project unit`: pass, "Test Files 3 passed (3), Tests 33 passed (33)".
- `pnpm --filter @tonightly/admin typecheck`: pass. `pnpm --filter @tonightly/admin lint`: pass.
- Not run: `e2e`, `shots` and the database tests (no Docker). The tests pass even with the QueueBench regression, because no test checks the `.fields` table styles.
