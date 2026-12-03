Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed review round 1's blocker and three majors, each with a test that was red before the fix and is green now.
The Ask database tests ran on a real PostgreSQL 16 (no Docker here); see Known limits for how it was built.
Files changed: apps/api/src/modules/ask/catalog.ts, apps/api/src/modules/ask/test/find-things.test.ts, apps/api/src/modules/ask/test/helpers.ts, services/agents/src/finder/query.ts, services/agents/src/finder/rules.ts, services/agents/test/explore-rules.test.ts, .handover/pex44-fix1.md
Wiring files touched: none

| Finding | Change | Test |
|---|---|---|
| 1 blocker: live seam ignored area, category, words, window, limits | `DbCatalog` builds its ranking client with `rankingDb(deps)` (the `$n::jsonb` cure) instead of its own client | find-things.test.ts: "keeps to the area asked for" (was red alone), "food gives food", "event ten days out is not in tonight or tomorrow" |
| 2 major: cut to 8 before hard limits | `things()` runs `checkPlace` and `checkEvent` (with the event's venue) before the cut and counts dropped rows in `leftOut.hard_limit` (cancelled, postponed and sold-out events are dropped but not counted, as the finder does) | "no-alcohol over 12 bars and 3 restaurants gives the 3, hard_limit is 12"; "under-18 at drinks venues"; "sold-out and postponed events" (all red before) |
| 3 major: kids and outdoors only checked on first 40 | Searches now run on category `family` plus kid tags for `filters.kids`, and outdoor tags for `setting: outdoor`; the asked-for words are still checked; places and events | "with kids: 3 family places among 45 others, same for outdoors" (red before: 0 cards) |
| 4 major: "kesho kutwa" read as tomorrow, "kutwa" as daytime | `When` gets `daysAhead`; "kesho kutwa" and "keshokutwa" are read before "kesho" as two days on; bare "kutwa" is no longer a daytime word ("mchana kutwa" still is); `withExploreWords` fixes a model's "tomorrow" for those words and leaves a date the model already has | explore-rules.test.ts, new block "kesho kutwa is the day after tomorrow" (5 red before, 6 green now) |

Also: the find-things test tag was renamed from `pex44-rooftop` to `pex44-terrace`. With the old name, when find-things ran before ask.test.ts, its made-up "rooftop" drinks places turned up in the rooftop Ask and failed ask.test.ts "run, understood, searching ours". That only showed once finding 1 was fixed.

Tests run and result:
- `pnpm install --frozen-lockfile`: exit 1 `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp), packages installed, builds not approved.
- `./node_modules/.bin/turbo run lint typecheck test --filter=@tonightly/agents`: pass. Test Files 22 passed (22), Tests 509 passed (509).
- `./node_modules/.bin/turbo run lint typecheck --filter=@tonightly/api`: pass (4 tasks successful).
- `pnpm --filter @tonightly/agents run eval`: pass. "Explore Asks by rules alone: 78/80 right" (needs at least 72). Eval files untouched, so no case loosened.
- `pnpm --filter @tonightly/agents run eval:suites`: pass. Test Files 1 passed, Tests 3 passed.
- From apps/api `npx vitest run --config src/modules/ask/vitest.config.ts` on a fresh database: Test Files 4 passed (4), Tests 61 passed (61). Each file alone, on a fresh database: find-things 13 passed, ask 33 passed, level1 12 passed, level1-route 3 passed. Also find-things first and then ask.test.ts alone on the same database: both pass.
- `git diff --stat 6f1372b..HEAD`: only files in the allowed list.

Self-check against the brief:
- Live seam honours area, category, words, kinds, window, SQL limits on a real database: find-things.test.ts, 13 of 13 green on PostgreSQL 16.
- All Ask test files pass alone and together: runs above.
- No-alcohol over 12 bars and 3 restaurants returns the 3, `leftOut.hard_limit` is 12: test "a no-alcohol Ask over 12 bars...".
- Under-18 at drinks venues, sold-out and postponed events do not use up the cards: two tests in find-things.test.ts.
- 45 others and 3 kid-friendly family places returns the 3; same for outdoors: test "with kids...".
- "kesho kutwa" two days on, no daytime part, rules parse and after `withExploreWords`; "kesho" is tomorrow; bare "kutwa" no day part: explore-rules.test.ts.
- 80-Ask eval at least 72: 78/80.
- No file outside the list: `git diff --stat` above.

Known limits:
- No Docker in this container, so `apps/api/scripts/test-db.sh` could not run. I built a local PostgreSQL 16 on port 54422 with all 48 migrations, postgis, pg_trgm and unaccent from apt, pgvector 0.8.7 (the apt 0.6 has no `sparsevec`; I unpacked the .deb from apt.postgresql.org by hand), and hand-written stand-ins for the Supabase roles and the auth, storage, realtime and vault schemas. I ran vitest with `TEST_DB_REUSE=1` and `TEST_DATABASE_URL` pointing at it. The stand-in schemas are simpler than Supabase's, so Nilay should still run the Ask tests once on jenga-cloud with Docker. The database is rebuilt before every run; the tests leave rows behind, so a rerun on the same database without a rebuild gives wrong counts (the tests existed like this before).
- `find-things.test.ts` and the other Ask files still share tags like "rooftop" across files; I fixed the one clash that showed up, not every possible one.
- `hasWords` and `search()` both check the asked-for words, so a place found by a kid or outdoor tag search must also carry the asked-for words; that matches the earlier behaviour.
- `checkPlace` drops a place whose diet is unconfirmed (the SQL keeps it with a caution); the finder drops it too, so the seam now matches the finder, but a diet-limited Ask may show fewer unconfirmed places than before.
- Findings 5 to 21 were left alone, as briefed.

What is left or risky: Round 2 needs a fresh reviewer; real-Supabase confirmation on the server (above).

## Founder said
nothing
