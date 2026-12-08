# ps13 review, round 1: hand-over

Status: finished
Model: opus, effort: high

Reviewed `origin/oracle/ps13` at `7439094d74908c3b29b8744fdccfb276021ad5d5`. Report: `.review/ps13-r1.md`.

Result: 5 findings: 0 blockers, 0 majors, 3 minor, 2 low. Verdict: minors only. Tests: pass.

- Minor: the friends' Seen feed still shows friends' Takes and visits at everyday places, while the Today friends row now
  hides them. Nilay should pick one rule.
- Minor: meaning-based search's 60-neighbour list is not filtered, so it can return fewer places.
- Minor: API and web must ship together (venue claim search uses the new `scope=all`).
- Low: public `places_pins` / `place_category_counts` still include everyday places (no screen uses them unfiltered).
- Low: `scope=all&category=other` leaves out offices filed under `business`.

## Was round 1 earned (decision 144 (6))
1. Build "Done when" with a test per case: yes, as copied in this review's brief; each line names a test.
2. Pasted output of the touched tests: yes, in `.handover/ps13-build.md` and `.handover/ps13-build2.md`.
3. Self-check and known limits: yes, both hand-overs have both.
Round 1 was earned.

## Each build "Done when" line
- `searchPlaces` with no category returns no `other`, coworking or business-centre place, with and without a name: holds
  (code read; API contract test written, not runnable here, passed in build 1).
- `category=other` returns everyday places: holds (same).
- Venue claim search finds an everyday place (`scope=all`): holds. Anyone can send `scope=all`; it returns only public,
  RLS-checked place cards, nothing private. Release order: finding 3. Edge case: finding 5.
- `/search` and `/feeds/:feed` never return an everyday place by default, curated collections included: holds (ranking
  db test passed here). Meaning search can return fewer: finding 2.
- Trending never lists an everyday place: holds (trending db test passed here, also for a place re-filed after publishing).
- Tilly draws no everyday place: holds (agents test passed here; search, finder, stream checks read). Ask module db test
  not runnable here.
- Core rule and SQL rule agree for every category and office spelling: holds (code read: same normalising; core test
  passed; the agreement test is in the API contract file).
- Web Explore offers "Everyday" off by default: holds (web test passed).
- Also asked: place page, saved places and pitched places stay visible: holds. `ranking.feed` is not redefined: holds.

## Other checks
- Migration: each replaced function matches its latest earlier definition plus the new rule only (`ranking.search`
  diffed line by line against b25_02; `trending_live` against pltrend_01; feeds against b25_03). No migration on
  `origin/main` after the branch point (`git log origin/oracle/ps13..origin/main -- supabase/migrations` is empty).
  Security definer and `search_path` kept; `create or replace` keeps grants. `private.is_going_out` is granted to anon,
  authenticated and service_role, which all have usage on `private`; null category gives false.
- `ranking.prow_by_id` fix is right (`$1` instead of the column `id`). The extra filter in the ranking client only drops
  place rows, before paging, so pages stay consistent; order kept.
- Surfaces I listed myself: searchPlaces callers (web Explore, home, sitemap, Pitch a spot web/guest/mobile, mobile
  Explore), `/search`, `/feeds/:feed`, notify's `ranking.feed` call (new_this_week uses `place_pool`), Trending, Tilly
  (Ask, suggest, Tilly pick, booking alternatives), `/api/places`. Unfiltered: Seen (finding 1), public pin functions
  (finding 4). Events at an everyday place still show, as the brief allows.
- Tests guard the rule: with `private.is_going_out` switched to always true, 7 of 12 ranking db tests failed.
- CLAUDE.md: no secrets, personal data or hard-coded paths; no `main` change; no workflow change.

## Tests run (all here, Postgres in a throwaway `supabase/postgres:17.4.1.054` container, since removed)
- `pnpm install --frozen-lockfile`: exit 1, `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp); packages installed.
- `pnpm turbo run lint typecheck ...`: turbo could not spawn tasks here ("Exec format error"). Ran the same per package
  instead: `pnpm --filter <7 packages> run typecheck`: all Done; `run lint`: all Done. Built workspace deps first.
- agents `test/everyday.test.ts`: `Tests  3 passed (3)`
- core `test/api.test.ts`: `Tests  6 passed (6)`
- web `places-explore`: `Tests  16 passed (16)`
- mobile `screens.test.tsx`: `Tests  36 passed (36)`
- ranking db `test/db/going-out.test.ts` + `test/db/trending.test.ts`: `Test Files  2 passed (2)` `Tests  12 passed (12)`
- `supabase/tests`: `total 3825 checks, 1 failed, 1 files with problems` (015 check 14, "the service key makes an account
  anchor"). Same result on `origin/main` (`total 3825 checks, 1 failed`), so not this branch.
- Not run: API `test/contract/going-out.test.ts` and the Ask module. `apps/api/scripts/test-db.sh` copies the
  `realtime` and `storage` schemas from a full Supabase stack (`relation "realtime.messages" does not exist`), which
  cannot start here. They stay for the server gate.

Files written: `.review/ps13-r1.md`, `.handover/ps13-rev1.md` only. No code changed.

## Founder said

Nothing this session.
