Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed both majors from .review/plseen-r2.md in the Seen feed query and its takedown test, plus the minor and the low test finding.
Files changed: apps/api/src/modules/seen/feed.ts, apps/api/src/modules/seen/test/seen.test.ts, .handover/plseen-fix2.md

| Finding | Change | Test |
|---|---|---|
| 1 major: venue-less live event hidden | Both event branches (Takes and visits) now read `le.listing_status = 'live' and (le.place_id is null or exists (select 1 from public.places lv where lv.id = le.place_id and lv.listing_status = 'live'))` (feed.ts, was an inner join) | takedown test: Take `nvt` on a live event with `place_id` null and `venue_text` set must show before and after |
| 2 major: takedown test failed | Added `await follow(them, me)` so the visit `hv` is shown (mutual follow) | same test: `hv` is in `before`, not in `after` |
| 3 minor: missing cases | Added a live event whose venue place is removed (`vgt`, must drop out) and the venue-less event (above) | same test |
| 4 low: `goneTake` name | Renamed `otherTake`; now also asserted to stay | same test |
| 5 low: merge message names a vendor branch | Not changed: it is an earlier commit; history is not rewritten. Merge messages from the Mac should name the part. | none |

Tests run and result:
- `pnpm typecheck` in apps/api: 21 errors, all pre-existing in other modules (workspace packages @tonightly/huddle-engine and @tonightly/geo are not built here); 0 errors in modules/seen.
- Seen database suite: NOT RUN. This container has no Docker and no Supabase Postgres, and apps/api/scripts/test-db.sh needs both. The two test changes and the SQL change are therefore unproven by a run; the review round 2 text says the same suite ran on a real database for it.
- Part-Token check on commits: printed nothing.

Self-check against the brief:
- Each blocker/major has a fix and a test: yes, see the table (test written, not run).
- No file outside the list changed: `git diff --stat` shows only the two Seen files plus this hand-over.
- Hand-over says finished and is pushed: yes.

Known limits: Seen database tests could not be run here (no Docker). Please run `pnpm --filter ./apps/api test:db` then the Seen suite on the server before merging.
What is left or risky: the new test setup (setting `place_id` null on a created event) relies on the events check constraint allowing `venue_text` instead of a place; it does (migration b08_04 line 53), but it is untested.

## Founder said
nothing
