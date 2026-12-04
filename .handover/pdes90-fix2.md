Status: finished
Model: sonnet, effort: medium

## What I did per finding

Finding 1 [major]: lint, typecheck and shellcheck were not run for the `test-db.sh` change. I ran all three
on the tip of `oracle/pdes90` (88ce4a9). No file needed changing, so this part adds only this hand-over.

Set-up: `pnpm install --frozen-lockfile --config.strict-dep-builds=false` (done), then
`pnpm --filter "@tonightly/api^..." build` (geo, huddle-engine: Done). shellcheck installed with pip
(`shellcheck-py` 0.11.0.1).

- `pnpm --filter @tonightly/api typecheck`: `tsc --noEmit`, no errors, exit 0.
- `pnpm --filter @tonightly/api lint`: `eslint .`, no output, exit 0.
- `shellcheck apps/api/scripts/test-db.sh`: exit 1 with one note only, SC2012 (info) at line 93,
  `ls ... | wc -l` in the "Built ... from N migrations." echo. That line is old, not part of the fix1
  change, and it is info level. No warning or error. I left it, as the brief says nothing else.
- `bash -n apps/api/scripts/test-db.sh`: not repeated; the review already passed it.

## Tests
- Database tests (API suite, web `e2e:db`, `test-db.sh` itself): not run. This session has no Docker and
  no shared Supabase stack.

## What is left (outside my file list)
- Review finding 1 also asks to log the 3 failing `linkouts.test.ts` tests (counting once per user per
  target per day: expected 6 got 7, expected 30 got 21, expected 25 got 21) so they are not lost.
  `docs/OPEN-ITEMS.md` has no mention of them. Exact change: add a line there, "apps/api/test/contract/linkouts.test.ts,
  'counting once per user per target per day': 3 tests fail on main too; cause not looked into", or make it its
  own part. `docs/` is outside this part's file list.
- Optional: change `ls ... | wc -l` at `apps/api/scripts/test-db.sh:93` to `find ... | wc -l` to clear SC2012.
- Minor findings 2 to 4 and low finding 5 were not in this part's scope.

## Founder said
Nothing was typed in this session.
