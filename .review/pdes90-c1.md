# pdes90 targeted check 1

Reviewed: `git diff 88ce4a9c7..5d0014f46` (test-db.sh, docs/OPEN-ITEMS.md, .handover/pdes90-fix1a.md).

Check: 1
Fixed: 1
Still open: 0
Tests: pass

## Finding

- Round 1 major (lint, typecheck and shellcheck not shown; linkouts failures not logged): **Fixed**.
  - Check 1: `.handover/pdes90-fix1a.md:20-24` shows typecheck, lint, shellcheck and `bash -n` all exit 0. I re-ran typecheck and lint here: both exit 0 (`$ tsc --noEmit`, `$ eslint .`), after `pnpm install --frozen-lockfile --config.strict-dep-builds=false` and `pnpm --filter "@tonightly/api^..." build`. Before the build, typecheck failed on missing `@tonightly/huddle-engine` and `@tonightly/geo`; that was only the unbuilt workspace packages in a fresh checkout, not the fix. `shellcheck` is not installed here and could not be had (apt has no package), so I could not re-run it; its pass rests on the hand-over claim. The change is a one-line `ls`-to-`find` swap, which is the usual fix for SC2012.
  - Check 2: `docs/OPEN-ITEMS.md:61` has the `linkouts.test.ts` row, with the table's four columns (Source, File, Finding, Severity) and "not rated" as severity. It claims 3 failures, same on main (script at 85061070), cause unknown. This matches `.review/pdes90-r1.md:41,49` (3 failures, shown to fail the same way on main). The numbers (7/6, 21/30, 21/25) were not in the round 1 lines I could check, so I did not verify them. Minor: "not rated" is not one of the table's severity words (major, minor, low); not a blocker.
  - Check 3: `apps/api/scripts/test-db.sh:93`: `ls ... | wc -l` and `find ... -maxdepth 1 -name '*.sql' | wc -l` both give 48 here. `bash -n` passes. Under `set -euo pipefail` the find in a command substitution inside `echo` exits 0 when the directory exists, and the loop above already needs the same directory, so no new failure path.

## Tests run

- `bash -n apps/api/scripts/test-db.sh`: pass
- `shellcheck`: not run (not installed, not available)
- `pnpm --filter @tonightly/api typecheck`: pass (after install and build)
- `pnpm --filter @tonightly/api lint`: pass
- migration count: ls 48, find 48
- No database or Docker here: no database test ran, and none is counted as passed.

## New blockers or majors from the fix diff

None.
