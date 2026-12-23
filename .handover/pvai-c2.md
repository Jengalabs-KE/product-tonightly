# pvai-c2: round 2 check of opted-out addresses and the AI spend cap

Status: finished

Model: opus. Effort: high.

Branch: the one assigned to this session. Its name breaks decision 146, so rename it when you land it.

## What changed
- `.review/pvai-c2.md`: the review. Report only, no code changed.
- This hand-over.

## Result
0 blockers, 0 majors, 8 minors. The round 1 blocker and major are both closed. The fix can land.

One thing allowed before is now wrongly blocked, in the Ask only: an opt-out for a page whose address is only a query
after the site name now covers the whole site (minor 3).

## Tests run
On the pvai-fix1 branch, which already holds `origin/main` 06399e11c. The database was a throwaway local Postgres 16.
- Ask: `Tests  57 passed (57)` and `Tests  1 failed | 56 passed (57)`. The failure is `level1`. It fails the same way with `main`'s code.
- Other API tests that use the Ask: `Tests  8 passed (8)` and `Tests  3 failed | 52 passed (55)`. The 3 are in
  `guest-pitch-ask` on a used database. On a clean one: `Tests  21 passed (21)`.
- Agents, whole suite: `Tests  2192 passed (2192)`
- Discovery, whole suite: `1551 passed, 140 skipped`. Nine files with a database: `482 passed, 1 skipped`
- Venue crawl, whole suite with a database: `171 passed`
- `tsc --noEmit` clean in `apps/api` and `services/agents`. ESLint clean on every changed TypeScript file.

## Done when
- Reviewed merged with `origin/main`, merge not pushed: yes. The branch already held that `main`.
- Says whether the blocker and the major are closed: yes, both closed.
- Own spellings tried through the page reader and the discovery fetcher: yes, 92 pairs.
- A failed model call keeps its estimate: yes, checked for each kind of failure.
- Says if anything allowed before is now wrongly blocked: yes, one case.
- No steps to abuse anything: yes. Spellings that still get through are described in general words.
- Report in `.review/pvai-c2.md` with counts and the tests line at the top: yes.

## Known limits
- Stand-in hosts and made-up data only. No real model, speech or web host was called.
- The local database is not the hosted Postgres.
- The rest of the API suite, the `packages` suites and `supabase/tests` were not run.

## What is left
- The 8 minors in the review. The first four are about this fix. The most useful is to have the console refuse an
  opt-out that cannot be read as one web address.
