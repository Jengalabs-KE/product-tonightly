# ps207 rev1 hand-over (review round 1)

Status: finished
Model: opus. Effort: high.
Branch: claude/ps207-rev1-a1-ixvzsr, started from origin/oracle/ps207 at 27cb926d.
Report: `.review/ps207-r1.md`. Verdict: minors only. 7 findings: 0 blockers, 0 majors, 5 minors, 2 lows. Tests: pass.

## Round 1 earned (decision 144 (6))

1. Build brief "Done when" with a test per case: present (parser drop rules and limits, switches off, text off, paused source, Takes and Friends unchanged, web and phone rows, link, older answer).
2. `.handover/ps207-build.md` has pasted output of the touched tests: present.
3. Self-check and known limits: present.

## Each rule and "Look for" point

- Goal, nothing extra (point 1): holds. The route adds optional `outside` and `reviewsLink`, web and phone show them, nothing is averaged, no migration. Error handling: finding 1.
- Switches, paused, opted out, takedown, hidden place, wrong market, cache (point 2): holds. `private.place_vendor_ratings` checks the vendor flag, market off, source paused or opted out, and a live place. The route already returns 404 for a place that is not live. Excerpts are filtered by the place's own country and the review-text switch. A takedown deletes the excerpt and blocks its text. The Google link needs the `google` source not paused or opted out. Web caches the ratings for 300 s and the page for 600 s, well inside 24 hours. The API answers `no-store`, and the phone reads live.
- Reviewer identity (point 3): holds for fields. The author is always the fixed line, and the parser and the contract (`z.object` strips unknown keys) drop every other field. The importer scrubs emails, links, @handles and phones from the text. A name typed inside the text is not removed: finding 5.
- Links (point 4): https only on API, web and phone. The ID and name are encoded. The Google link is built only from `place_external_ids.system = 'google'`. Look-alike hosts and other hosts pass: finding 2 (not reachable with today's SQL).
- Database error or missing grant (point 5): grants hold. The route reads as the service role, and b27_01 grants execute to service_role. Column names match b08_03 (`place_external_ids.updated_at`, `system`, `external_id`) and b27_01. Any error still fails the whole route: finding 1.
- Contract limits (point 6): holds. Parser output always fits the contract: rating 0 to 5, count an integer or null, at most 5 excerpts, excerpt stars 1 to 5 or null, text over 1,000 characters dropped.
- Web and phone agree, old answers render, tests catch removed checks (point 7): holds. They use the same link rule, the same date words and the same row. Both have an "older answer" test, and the https tests would fail without the check. One database case would pass without its guard: finding 7.
- Global flags and dates in tests (point 8): findings 3 and 4.
- Repo rules (point 9): holds. No secrets, no personal data (test text is "Test excerpt n", IDs are random), no hard-coded paths, no `main` changes.
- Plan 19 row 2.7 and plan/18: holds. No free API, no Google key, no Google API call, no Google review text from an API. The outside number shows only behind the vendor switch, and the excerpts only behind the review-text switch.
- DECISIONS 46 and repo rule 1: source tag, provenance ("via third-party data, checked <date>"), kill switch per source, credit and takedown all hold. Decision 46 says facts and counts only, but this code can show vendor review excerpts when both switches are on: finding 5, for Nilay.

## Tests run (pasted count lines)

- `pnpm install --frozen-lockfile`: installed. It exits 1 only for ERR_PNPM_IGNORED_BUILDS (esbuild, sharp).
- `pnpm --filter "@tonightly/api^..." --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." run build`: exit 0.
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/outside-ratings.test.ts`:
      Test Files  1 passed (1)
           Tests  18 passed (18)
- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/_lib/test/vitest.config.ts"`:
      Test Files  1 failed | 1 passed (2)
           Tests  1 failed | 90 passed (91)
      FAIL consumer.test.ts > consumer pages use real routes > each data page reads from the API
      expected { p: 'explore/page.tsx', api: false } to deeply equal { p: 'explore/page.tsx', api: true }
  The same check fails on `origin/main` (a6ffc6bd): its `explore/page.tsx` has no `serverApi(` call, and neither the test nor that page changed between the base and main. Not this change.
- `pnpm --filter @tonightly/mobile exec vitest run src/features/explore/__tests__ src/features/place/__tests__`:
      Test Files  7 passed (7)
           Tests  131 passed (131)
- `pnpm --filter @tonightly/api --filter @tonightly/web --filter @tonightly/mobile --no-bail run typecheck`: apps/api Done, apps/web Done, apps/mobile Done.
- Not run: the database cases in `apps/api/src/modules/takes/test/takes.test.ts`. There is no Docker in this container, so they are still owed to the server gate. No GitHub Actions were run.

## Founder said

(nothing)
