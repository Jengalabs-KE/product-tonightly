# Hand-over: pt26 review, round 1

Status: finished
Model: Opus 5.5, effort: high
Branch: claude/pt26-rev1-a1-dwu7r6 (from origin/oracle/pt26 at 9a741ff2)
Report: .review/pt26-r1.md (10 findings: 0 blockers, 3 majors, 6 minors, 1 low; Tests: fail; Verdict: fix needed)

## Was round 1 earned (decision 144 (6))

Yes, with one low note (finding 10).
- "Done when" with a test per edge case: the build brief's list is copied in the review brief, and the builder's
  hand-over maps each line to a named test (database, unit and page tests). Present.
- Test, typecheck and lint output of what the diff touches: test count lines are pasted for contracts, ranking,
  web and phone. Lint and typecheck are written as "pass", not pasted (finding 10).
- Self-check and known limits: both present.

## Build "Done when", line by line

- Each of the four chips narrows; two or more mean all of them: holds in SQL and in both apps' queries (one
  GET /search with all filters). Database test written, not run.
- Open now leaves out unknown hours; price and rating leave out no price or no rating: holds
  (`open_from` null, `null <= cap`, new `min_r` rule needs a shown rating). The rating change also changes the
  Search screens' results (finding 5).
- No filter combination returns an everyday place by default: holds on Explore with chips, by the callers
  sending the going-out category list. But that list overrides the word parser's category (finding 1), the
  no-chip web list does it on the first page only (finding 2), and it is not where the architecture note puts it
  (finding 4).
- A person can put a vibe tag on a Take; it shows on the place page; it goes with the last live Take: holds on
  the phone composer (four vibes first) and both place pages; held (`hidden_pending`), removed and deleted Takes
  do not count (b30 refresh uses `status = 'live' and deleted_at is null`). Missed when a venue or extraction row
  for the same tag exists (finding 6).
- A vibe chip returns only places whose live Takes carry that tag: holds (rows filter reads place_tags origin
  'takes', weight > 0, tag shared). Same gap as finding 6 (a place can be left out wrongly, never let in wrongly).
- No match shows an empty state with a one-tap clear: holds on web ("Nothing matches all of that." + Clear
  filters) and phone (empty state + Clear chip). With words typed on web, a non-matching name shows unrelated
  places instead (finding 7).
- Existing search callers get the same results when no new filter is sent: does not hold. Findings 1 (typed
  category words on phone Explore), 2 (web no-chip list), 5 (minRating on the Search screens).

## Other checks from the brief

- Migration: its ranking.search differs from b25_02 only by the vibes filter (declare, place_only, has_filters,
  two candidate branches, rows filter) and the rating rule; checked with `diff`. security definer,
  `search_path = ''`, grants re-stated (service_role only). `origin/main` has no newer ranking.search than b25_02.
- ps25 overwrite: confirmed (finding 3, major); the finding lists what the merge must combine.
- Architecture note: differs (finding 4).
- Web with chips: GET /search, best first (label says so), area kept (3 km, or 2 km with the near chip), kind
  kept, map pins from the same rows, no paging (48 as before). Distance is from the area or city centre
  (finding 8 on the label).
- Rules: no secrets, no real people's data (fixtures are made up), no workflow or `main` changes, no AI credit.

## Tests run (this container, no database)

Install: `pnpm install --frozen-lockfile` exited 1 on ignored build scripts but linked. Workspace packages built.
- contracts `test/vibes.test.ts`: "Test Files  1 passed (1)", "Tests  5 passed (5)"
- ranking `test/chips.test.ts`: "Test Files  1 passed (1)", "Tests  2 passed (2)"
- web explore + places: "Test Files  8 passed (8)", "Tests  159 passed (159)"
- mobile explore, place, takes, screens, reskin: "Test Files  2 failed | 10 passed (12)", "Tests  3 failed | 206 passed (209)".
  The 3 failures are the snapshots the builder named: screens "Explore" (new chip row only) and reskin
  "Write a Take", "Take after a plan" (Chill now before Delicious only). Finding 9.
- Extra: mobile `src/features/plan/__tests__/sheet.test.tsx`: "Tests  1 failed | 34 passed | 2 skipped (37)"
  ("Message them on WhatsApp ..."). This diff touches no plan file, so it is not counted against this change; I
  did not re-run it on the base.
Could not run: database tests (`packages/ranking/test/db/chips.test.ts`, `apps/api/src/modules/takes/test/vibes.test.ts`)
and the migration itself; no Docker here. They gate on the server. Lint and typecheck were not run (not asked).

## Founder said

(nothing)
