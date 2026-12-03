# pex44-rev1: review round 1 of pex44 (Tilly find_things)

Status: finished

Model: fable. Effort: high.
Branch: oracle/pex44-rev1-a1 (commits only; this session does not push, as the brief's first paragraph says).
Reviewed: `git diff 761daea1...origin/oracle/pex44` at 59c6bc75. Report: `.review/pex44-r1.md`.

## Founder said

Nothing was typed in this session.

## Verdict

Fix needed. 21 findings: 1 blocker, 3 majors, 14 minors, 3 low.

- **Blocker:** on a real database the live seam ignores the area, the category, the event window and the SQL hard limits. The catalog's ranking client sends its request in a form the database reads as an empty request (`apps/api/src/modules/ask/catalog.ts:172`). A made-up event ten days away came back as "tonight". The line is older than this build, but the build made it the main path and never ran it. The cure is already in the repo: `rankingDb` in `apps/api/src/modules/places/discovery.ts`.
- **Majors:** the seam cuts to 8 cards before the finder's hard-limit check (a no-alcohol person is told nothing was found while fitting places exist); "with kids" and "outdoors" look at only 40 unrelated places; "kesho kutwa" is read as tomorrow daytime, and the same rule spoils a correct model parse.
- The fixture side is sound: windows, city time, clock changes, one call per Ask, no model call, Plan answers with no personal reason.

Note for whoever fixes it: the same ranking client serves the older Ask search and Tilly's picks (`rankingSearch`), so the fix to line 172 changes their results too. Run all the Ask database tests after it.

## Was round 1 earned

- Definition of done with a test per edge case: yes for the fixture side. No for the live seam: its database test was written but never run, and it fails (finding 1); it has no case for events, hidden records, limits or the window (finding 16).
- Test, eval, lint and typecheck output in the build hand-over: the count lines are there, not the full output. The database tests were not run; the hand-over says so.
- Self-check and known limits: there.

## Tests run (count lines)

All heavy commands went through the heavy-test gate.

- `pnpm install --frozen-lockfile`: exit 1 with `ERR_PNPM_IGNORED_BUILDS` (expected).
- `pnpm --filter @tonightly/agents exec vitest run test/clock.test.ts test/explore-window.test.ts test/explore-rules.test.ts test/find-things.test.ts test/finder.test.ts test/finder/explore-finder.test.ts`
  `Test Files  6 passed (6)` / `Tests  115 passed (115)`
- `pnpm --filter @tonightly/agents run eval`
  `Test Files  4 passed (4)` / `Tests  72 passed (72)` (Explore Asks by rules alone: 77/80 right)
- `pnpm --filter @tonightly/agents run eval:suites`
  `Test Files  1 passed (1)` / `Tests  3 passed (3)`
- `node_modules/.bin/turbo run lint typecheck --filter=@tonightly/agents --filter=@tonightly/api`
  `Tasks:    6 successful, 6 total` (my two throwaway probe files were in the tree at the time; they passed too and are deleted)
- Ask database tests, on my own database `tonightly_pex44rev1` (built by the test set-up, dropped afterwards):
  - `find-things.test.ts` alone: 6 passed, 1 failed ("keeps to the area asked for").
  - `vitest run --config src/modules/ask/vitest.config.ts` (all four Ask files): `Test Files  1 failed | 3 passed (4)` / `Tests  4 failed | 51 passed (55)`. All four failures are in `find-things.test.ts`.
- Not run: `eval:live`, the bake-off script, repo-wide suites, GitHub Actions.

## How the findings were checked

- Read the whole diff, the search SQL (`supabase/migrations/20261201120100_b25_02_search.sql`) and the ranking client.
- Two throwaway probe tests, never committed and now deleted: one on the fixtures (57 of my own phrasings in English, Swahili and Sheng; window edges at 04:59, 05:00, 16:59, 17:00; clock changes in London, New York and Lord Howe; cache, Plan and hard-limit runs), one on the database (the seam as built, and the same seam with the ranking client swapped for `rankingDb`).
- Findings 1, 2, 3, 13 and 15 were measured on the database. Findings 4 to 12 and 14 were measured on the fixtures. Findings 16 to 21 are from reading.

## What I did not check

- The seam on the full Nairobi data (57,000 places). My database held only made-up places.
- The finder end to end against the database: my probe's made-up user had no account row, so the usage counter refused it. The seam and the finder's checks were measured one after the other instead.
- Cities other than Nairobi end to end. The finder still runs on one city time (a known limit in the build hand-over).

## Files changed

- `.review/pex44-r1.md` (new)
- `.handover/pex44-rev1.md` (new)
