Status: finished

# pxunit1: the root tests/unit folder is in the normal run

Model and effort: as set in the task brief (effort medium). The model name is not written here, because the repository bars naming AI tools.
Base: origin/oracle/pxread1-land at 7b08572ae. Dates in this session: 1 Jan 2027 (UTC).

## For the owner
Nothing. Every answer in docs/product/27-store-age-rating.md is still true with the two newly listed files.

## What was red at the start
tests/unit: 19 files, 172 tests, 170 passed, 2 failed.
1. visible-name: four lines with the old code name (the brief knew three; the fourth is in apps/web/src/consumer/me/tillyAnswer.ts). All four are browser or phone storage keys, or the pattern that matches them. None is shown to a person.
2. store-age-rating: two files were new (apps/web/src/consumer/kept/lightKept.ts, a list of plan kinds; apps/web/app/(consumer)/search/SearchView.tsx, a code comment) and one listed file (the web place page) no longer has the words.
All 19 files started here, from the root too. The "six files did not start" report was not reproduced.
Root `pnpm build` also failed: the WhatsApp service build reached outside its source folder.

## What changed
- tests/unit/visible-name.test.ts: the keys are allowed only as written, each in its own file. No key renamed.
- docs/product/27-store-age-rating.md: list of files only (two added, one removed). No answer changed.
- package.json: new `test:unit` (builds what the tests package needs, then runs tests/unit from that package). `test` and `check` run it first, so it also runs when a later package fails.
- turbo.json: the tests package's `test` is never replayed from cache, because it reads files across the whole repository.
- services/whatsapp/tsconfig.build.json: one developer command-line file is left out of the build.
- Other folders put in (one line each, all green, none needs a database):
  - packages/ui-web/vitest.config.ts: tests beside the source (src/ratings, src/buzz).
  - packages/ranking/vitest.config.ts: tests beside the source (src/ratings).
  - apps/admin/package.json: the claims and collections unit tests, under their own configs.
No test was weakened or skipped. No new package from outside.

## check.yml (not changed)
It does not call `pnpm test`. Its JS job runs `turbo run lint typecheck test`, so tests/unit runs there only when the tests package is picked: on a full run, or when tests/ or a package it depends on changed. A change elsewhere can break these tests without that job running them. See row 1.

## Rows (not done here)
1. check.yml, JS job: add after the "Check (only packages affected ...)" step:
   ```
         - name: Tests in the root folder tests/unit
           run: pnpm test:unit
   ```
   and, in the `changes` job, let the JS job start on docs too, because tests/unit reads files there: in the `js` pattern, `^(apps|packages|services|tests|scripts|supabase|\.github)/` becomes `^(apps|docs|packages|services|tests|scripts|supabase|\.github)/`.
2. services/whatsapp/evals: compiled .js and .d.ts files are committed beside their .ts sources. A build that reaches that folder writes over them, and a tool can load the old copy. Remove them from git.
3. One test in services/whatsapp/test/people failed once in a combined run with other packages. It passed in two whole runs of that service and in single-file runs, with and without this change. Cause not found.
4. infra/jobs/drill: the Python tests stop with 3 errors at collection in this container. Cause not checked.

## Test folders that no root run takes
Found by comparing test files with what the `test` scripts collect.
- Need a database: apps/admin/test/db, and the db tests in test/claims and test/collections; packages/ranking/test/db and sql-tests; services/notify/test/db and sql-tests; supabase/tests; the integration tests in apps/mobile (two files).
- apps/api/src/modules/*/test (advisory, ask, consents, editorial, freshness, seen, takes, whatsapp): not in apps/api's config. Some have their own config; check.yml runs takes and whatsapp. Not run here.
- apps/api/src/modules/whatsapp/test-offline: own config; 43 passed, 10 skipped. Not one line (apps/api's config starts a database).
- Browser or phone runs: apps/admin/e2e, apps/web/app/(guest)/_e2e, apps/web/src/consumer/e2e, tests/e2e, tests/journey, tests/prototype (shell scripts).
- scripts/test: three node tests with no script; hours-and-ratings-page is 3 of 3 green, the other two need the database container.
- Python with no root run: brand/social/tests (3 passed), ops/tools/tests (329 passed, 9 skipped), infra/jobs/drill (row 4), services/gmaps, own-import, scrapers/*, vendor-import, venue-crawl (no package.json, not run). services/ingest and warehouse run through their package scripts and need a database; services/discovery has its own job in check.yml.
- packages/geo/tools/*.test.ts are generator tools run by hand, not checks. Left out on purpose.

## Tests run
tests/unit, first green run (`pnpm test:unit`):
```
 Test Files  19 passed (19)
      Tests  172 passed (172)
```
tests/unit, second run, fresh clone and `pnpm install --frozen-lockfile` (`pnpm test:unit`, exit 0):
```
 Test Files  19 passed (19)
      Tests  172 passed (172)
```
Same clone with a temporary failing test, root `pnpm test` (exit 1; the file was then removed):
```
 Test Files  1 failed | 19 passed (20)
      Tests  1 failed | 172 passed (173)
```
Beside it (lint and types also passed for tests, ranking, ui-web, admin and the WhatsApp service):
```
@tonightly/tests      Test Files  27 passed (27)    Tests  403 passed | 4 expected fail | 48 todo (455)
@tonightly/ranking    Test Files  22 passed (22)    Tests  406 passed (406)
@tonightly/ui-web     Test Files  33 passed (33)    Tests  1429 passed (1429)
@tonightly/admin      Test Files  32 passed (32)    Tests  374 passed (374)
                      Test Files  1 passed (1)      Tests  45 passed (45)
                      Test Files  5 passed (5)      Tests  47 passed (47)
whatsapp-gateway      Test Files  30 passed (30)    Tests  917 passed (917)
```
`pnpm build` at the root: 14 of 14 tasks.

## Done when
1. Install, build, run tests/unit whole, write what is red: done (above).
2. Storage keys allowed as written; none shown to a person: done.
3. Two new files read, answers still true, list updated: done.
4. Other red mended: done (one build line); the rest are rows.
5. `test:unit` in `test` and `check`, fails `pnpm test` when a test fails, from a fresh install: done. check.yml untouched, lines given. Other folders listed; the green one-line ones are in.
Counts here, pushed, no test running: done.

## Known limits
- The whole root `pnpm test` was not run to the end: several packages need a database.
- The fresh install used this machine's package store.
- In this container pnpm's own launcher could not be started by turbo; a link to its binary was put on PATH. Nothing in the repository changed for it.
- The branch name was assigned to the session and does not follow the repository's branch naming rule; rename it on landing.

## What is left
Rows 1 to 4.

## Founder said
Nothing.
