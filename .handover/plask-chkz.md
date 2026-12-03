# Hand-over: plask-chkz (targeted check 3)

Status: finished
Model and effort: opus (claude-opus-5-5), high
Branch: claude/plask-chkz-a1-3tdptj (base 3cf91467, oracle/plask)
Report: `.review/plask-c3.md`

## Result
Both open majors from check 2 are fixed. Fixed: 2. Still open: 0. Tests: pass. I ran every test myself, here, with Docker.

| c2 finding | Verdict | Evidence |
|---|---|---|
| 1: route goes through askLevel1, the old Ask tests expected the paid path | fixed | Ask suite 48/48. A mutation (helper default set back to `env: {}`, not committed) turns exactly the 11 predicted tests red, so the tests do run the model route. No assertion was removed or weakened. The no-key cases run with `env: {}` and check hub cards, no model call, no budget row, and that a visitor's 11th Ask says 10 |
| 2: database suites and typecheck never run | fixed | Ask 48/48. API suite 19 files, 198/198 (this also covers the post-merge run fix3m skipped). Typecheck and lint both exit 0 |

The made-up model host cannot reach a real service: `http://model.invalid/v1` never resolves, and the fixture model replaces the HTTP provider.

## Tests run (all on 3cf91467, each wrapped in timeout)
- `pnpm install --frozen-lockfile`: installed, then the expected ERR_PNPM_IGNORED_BUILDS ending.
- `pnpm turbo run build --filter=@tonightly/api^...`: turbo failed with "Exec format error" in this container. I ran `pnpm run build` in packages/geo and packages/huddle-engine instead, and both passed.
- `dockerd` started, then `pnpm exec supabase db start`: database up on port 54422.
- Ask suite, with `TEST_DB_FROM_TEMPLATE=1 TEST_DB_NAME=plask_chkz` and `TEST_DATABASE_URL` pointed at 54422 (the container presets an unrelated one): 3 files, 48/48.
- Full API suite (`plask_chkz_api`): 19 files, 198/198.
- `pnpm --filter @tonightly/api typecheck`: exit 0. `pnpm --filter @tonightly/api lint`: exit 0.

## Notes
- Test setup, minor, not caused by the fix: the default path of `apps/api/scripts/test-db.sh` fails in a fresh container (`schema "private" does not exist`). Its template path works.
- Only my two files are committed. The mutation was reverted, and `git status` was clean afterwards.

## Founder said

(nothing)
