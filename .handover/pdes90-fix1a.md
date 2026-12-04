# Hand-over pdes90-fix1a

Status: finished

Model: sonnet, effort: medium

## What I did
- Added one row to `docs/OPEN-ITEMS.md` for the 3 failing `linkouts.test.ts` tests (cause not known, fails on main too, severity "not rated").
- In `apps/api/scripts/test-db.sh` line 93, counted migrations with `find ... -maxdepth 1 -name '*.sql'` instead of `ls`. This clears SC2012. Nothing else changed.

## Files changed
- docs/OPEN-ITEMS.md
- apps/api/scripts/test-db.sh
- .handover/pdes90-fix1a.md

## Wiring files touched
none

## Tests run
- `pnpm --filter @tonightly/api typecheck`: last line `$ tsc --noEmit`, exit 0
- `pnpm --filter @tonightly/api lint`: last line `$ eslint .`, exit 0
- `shellcheck apps/api/scripts/test-db.sh`: no output, exit 0
- `bash -n apps/api/scripts/test-db.sh`: exit 0
- Old `ls supabase/migrations/*.sql | wc -l`: 48. New `find supabase/migrations -maxdepth 1 -name '*.sql' | wc -l`: 48.
- Not run: any database test (no database in this session). The linkouts tests were not re-run.

## Self-check
- OPEN-ITEMS row added (`grep -c linkouts.test.ts docs/OPEN-ITEMS.md` = 1): yes.
- Typecheck and lint pass: yes.
- shellcheck exit 0: yes.
- Migration count unchanged (48 = 48): yes.
- Hand-over finished and pushed: yes.

## Known limits
- The cause of the linkouts failures is still not looked into.
- The script was only syntax-checked, not run against a database.

## What is left or risky
- The 3 `linkouts.test.ts` failures remain open.

## Founder said
(nothing)
