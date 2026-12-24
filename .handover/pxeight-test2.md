# pxeight-test2: run the named tests on pxeight-fix1

Status: finished

Effort: medium. Kind: check. The model is the one set in the brief; it is not named here because the repository is public.

## What changed

Two notes only: this file and `.review/pxeight-test2.md`. No code and no test. The branch starts from `mac/pxeight-fix1` at `1a38d57fb`.

## Tests run

```
apps/api (9 files)
 Test Files  9 passed (9)
      Tests  106 passed (106)
apps/web typecheck: passed, 0 errors
apps/mobile typecheck: passed, 0 errors
infra/monitoring/test-backup.sh
Result: 100 passed, 0 failed
```

## Done when

| Line | State |
| --- | --- |
| Branch checked out as it is | done, `1a38d57fb` |
| Shared packages built first | done |
| `wiring2.test.ts`, `album.test.ts`, worker, privacy and kept-photos tests | done, 106 passed |
| Web and phone type checks | done, both passed |
| Backup test | done, 100 passed |
| Counts and failing names in `.review/pxeight-test2.md`, compared with `origin/main` | done; no failures, so nothing to compare |
| No code or test changed | done |

## Known limits

- Only the files above were run. The full suite, lint and the other items `pxeight-fix1` lists as not run (Takes module `social`, web and phone tests, website test) were not named.
- `scripts/db-start.sh` needed its network created by hand on this new machine, and `pnpm turbo` did not start here. Neither was changed.
- This session's assigned branch name does not follow the branch naming rule in the repository's rules file. It was used as assigned; rename it or take only the two notes when landing.

## Left

Nothing for this task.
