# Hand-over: pt26, review round 2

Status: finished
Model: opus. Effort: high.
Branch: claude/pt26-rev2-a1-b1n367 (from origin/oracle/pt26 at 872bba9f)
Report: .review/pt26-r2.md: 5 findings, 0 blockers, 0 majors (3 minor, 2 low). Tests: pass. Verdict: minors only.

## Round 1 majors

1. Typed "nightlife" was replaced by the going-out list: **fixed.**
   - Web (`chips.ts:72-74`) and phone (`feeds.ts:165`) send `categories` only for a picked kind, otherwise `goingOut=true`.
   - Contracts: `goingOut: QBool` reads "true"/"1" as true and "false"/"0" as false, the same as `openNow`. Any other value is refused.
   - API (`discovery.ts:96`) passes it on. The ranking client sends `going_out: f.goingOut || undefined`, so false or missing sends nothing.
   - `categories` falls back to the parser's category ("nightlife"), because the caller no longer sends a list.
   - `going_out` is not in the client's `hasFilters` list, so it cannot trigger the fallback. In the SQL it is not in `place_only` or `has_filters`.
   - Tests (ran, pass): packages/ranking/test/chips.test.ts ("sends going_out as its own filter and leaves the typed category alone", "goingOut alone is not a filter"); packages/contracts/test/vibes.test.ts (the query-string reading); web chips.test.tsx; mobile chips.test.ts.
   - Database test (written, not run): packages/ranking/test/db/chips.test.ts, typed "nightlife" with goingOut.
2. Web filtered only the first 48 in the page: **fixed.**
   - GET /places with `goingOut` adds `and p.category <> 'other'` before `limit` (routes.ts:83).
   - Web sends it only with no kind and no name search (places-explore.tsx:71). The page now drops only closed-for-good places.
   - The "48+" count now counts going-out places from the server.
   - The phone's GET /places callers (the basic fallback in feeds.ts) are unchanged and do not send it.
   - Tests (ran, pass): places-explore.test.tsx (goingOut sent; not sent for a kind or a name search).
   - Database test (written, not run): apps/api/test/places-going-out.test.ts. Its first case depends on test order (finding 1).
3. This migration undid ps25's search rule: **fixed.**
   - I extracted `ranking.search` from both files with a script and diffed them. Against ps25's copy, the only differences are pt26's vibes declaration, `min_r`, the `going_out` declaration, the `place_only`/`has_filters` vibe lines, the `going_out` clauses in every place branch and the final filter, the two vibe branches, the vibe `rows` filter and the shown-rating rule.
   - All ps25 lines are present. `security definer`, `set search_path = ''`, revoke and grant are unchanged.
   - No newer definition exists on origin/main: only b25_02 defines it there.
   - Guard: packages/ranking/test/pt26-migration.test.ts (ran, pass). It fails if ps25's declarations, any of the 4 window clauses or the `rows` ev_to line are lost.
   - ps25's search-guard.test.ts would pass on this file: its three strings are in the body.
   - Merge-order risk remains (finding 2).

## Other checks
- Builder's stated limit (60 nearest by meaning before the going-out filter): minor, finding 3. A slightly shorter list in rare cases; never an everyday place.
- `GOING_OUT_CATEGORIES`: no import left on this branch, origin/main or origin/oracle/ps25. It appears only in .handover/.review text.
- Snapshot diffs: only the Explore "Quick filters" row and "Chill" before "Delicious" (Write a Take, Take after a plan), light and dark.
- Database tests, read as if they run for the first time:
  - The ranking db/chips.test.ts cases look sound: an explicit `city_id` on every insert, and each case rolls back.
  - apps/api places-going-out.test.ts case 1 depends on test order (finding 1).
- `src/features/plan/__tests__/sheet.test.tsx`: 1 failure ("Message them on WhatsApp ..."; the button is not found). This task does not touch apps/mobile/src/features/plan. Not this task's.
- Not a new finding, noted only: the phone sends `goingOut` on name searches too, so phone Explore cannot find an everyday place by name. Web keeps the name-search exception when no chip is on. This was already so in round 1, which always sent the going-out list (it is related to round 1 finding 7).
- Rules: no secrets, no real people's data, no workflow changes, `main` not touched.

## Tests run (targeted; count lines)
- `pnpm install --frozen-lockfile`: exit 1 on ignored build scripts (esbuild, sharp). Packages linked.
- Workspace build `pnpm --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." --filter "@tonightly/api^..." run build`: exit 0
- `pnpm --filter @tonightly/contracts exec vitest run`: Test Files  4 passed (4) / Tests  31 passed (31)
- `pnpm --filter @tonightly/ranking exec vitest run`: Test Files  14 passed (14) / Tests  264 passed (264)
- `pnpm --filter @tonightly/web exec vitest run "app/(consumer)/explore"`: Test Files  7 passed (7) / Tests  158 passed (158)
- `pnpm --filter @tonightly/mobile exec vitest run src/features/explore src/ui/__tests__/screens.test.tsx src/features/me/__tests__/reskin.test.tsx`: Test Files  9 passed (9) / Tests  175 passed (175)
- `pnpm --filter @tonightly/api run typecheck`: printed only `$ tsc --noEmit`, exit 0
- Extra: mobile `src/features/plan/__tests__/sheet.test.tsx`: Tests  1 failed | 34 passed | 2 skipped (37), the known failure from the base.
- Could not run: the database tests (packages/ranking/test/db/chips.test.ts, apps/api/test/places-going-out.test.ts, ps25's SQL test on the combined function). No database here; they gate later on the server.

## Founder said

(nothing)
