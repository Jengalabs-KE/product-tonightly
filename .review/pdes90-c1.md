Check: 1
Fixed: 1
Still open: 0
Tests: pass

1. [major] `.handover/pdes90-fix1.md:37` lint and typecheck not run, red suite not logged: **fixed**.
   - Lint and typecheck: run again in this check, both pass. `pnpm --filter @tonightly/api typecheck`:
     `$ tsc --noEmit`, no errors, exit 0. `pnpm --filter @tonightly/api lint`: `$ eslint .`, no output, exit 0.
   - Shellcheck (0.11.0, the one check no earlier session could run): `shellcheck apps/api/scripts/test-db.sh`
     prints nothing, exit 0. The round 1 script (`8921c87b`) gives one note, SC2012 on line 93
     (`ls ... | wc -l`), and the fix's switch to `find` clears it.
   - Red suite logged: `docs/OPEN-ITEMS.md:61` has a new row for the 3 failing tests in
     `apps/api/test/contract/linkouts.test.ts` (the file exists). It gives the expected and actual numbers, says
     they fail the same way on main, and that the cause is not known. The row has the table's 4 columns.

## Does the fix break anything?

No. The only code change is the last line of `apps/api/scripts/test-db.sh`, which prints a count. `find
supabase/migrations -maxdepth 1 -name '*.sql'` counts 48 files, the same as the old `ls` count (48 in the fix
hand-over). `bash -n` passes. The filter, the copy and the migration loop are unchanged.

Note, not a finding: `find` also counts hidden `.sql` files and the loop's glob does not. There are none in
`supabase/migrations` today, and the line only prints a message, so the count can't affect the build.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then `pnpm --filter "@tonightly/api^..." build`
  (geo, huddle-engine: Done).
- `pnpm --filter @tonightly/api typecheck`: pass.
- `pnpm --filter @tonightly/api lint`: pass.
- `shellcheck apps/api/scripts/test-db.sh` (installed for this check only, in scratch space, not committed): pass.
- `bash -n apps/api/scripts/test-db.sh`: pass.
- Not run: the database build and the API suite. This cloud session has no Docker. The diff does not change
  any path those tests use.

Reviewed: `git diff 8921c87b..5d0014f4` on oracle/pdes90.
