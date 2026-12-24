# pwfix-takefresh

Status: finished

Model and effort: the ones the brief set (effort medium). The model is not named here, as this session's rules keep model names out of the repository.

Branch: `claude/pwfix-takefresh-63l4m9`, from `origin/main` at `d81b4a092`.

## What changed
Fixes TK-M1 from `.review/pwfix-staff3-chk2.md`: a deleted or removed Take could still show on the web place page.
- `apps/web/app/(consumer)/_lib/takes.ts`: Takes, dishes and ratings are no longer kept for 5 minutes. Each visit asks the API.
- `apps/web/test/takes-reads.test.ts`: new, 3 cases.

## Tests run
New test before the fix (each read was kept for 300):
```
 Test Files  1 failed (1)
      Tests  3 failed (3)
```
After the fix: the new test, `takes-panel-claims.test.tsx`, `under18.test.tsx`, and the tests under `app/(consumer)/_lib` and `app/(consumer)/places`:
```
 Test Files  9 passed (9)
      Tests  204 passed (204)
```
- Type check (web): clean.
- Lint of the two changed files: clean.
- First-screen check: `First screens: 66 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 298.2 KB.`

Not run: the full suite, browser flows, database tests.

## Done when
- Place page reads Takes, ratings and dishes fresh: done.
- A test beside `listing-reads.test.ts` that failed first: done, with one difference. `listing-reads.test.ts` is not on main yet, so the test has its own file in the same folder.
- Tests of changed files and neighbours: passed.
- Type check: passed.
- Web first-screen check: passed.

## Known limits
- Not seen live on a built app with a real API: the test checks only that nothing is kept.
- On main alone, the place itself and its events on that page are still kept for up to 10 minutes. The staff pages work (`claude/pwfix-staff3-chk2-6mebf0`) changes that and is not on main yet. It does not touch `takes.ts`.
- The API now gets these three reads on every visit to a place page.

## Left
Nothing for this task.
