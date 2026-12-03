# Hand-over: plg3t review, round 1

Status: finished
Model: opus. Effort: high.

## What I did

- Reviewed `oracle/plg3t` (`ad6fffae...95a8dc10`) against `plan/G3-PARTS.md` section 2 (on `oracle/g3split`), `plan/12` 1.6 and T17, and `.handover/plg3t-build.md`.
- Report: `.review/plg3t-r1.md`. 11 findings: 0 blockers, 0 majors, 7 minors, 4 lows. Verdict: minors only. Round 1 was earned (definition of done with a test per edge case, count lines pasted, self-check).
- The minors to look at first: an expired plan leaves a self booking that waits for the organiser's OK live (1); the expiry's booking-log row says `cause = 'user'` (2); G4's file was edited against the file list (3); no walk-in offer when a plan falls back to `locked` inside 2 hours (4); Tilly's picks get round K3 (5, outside this part's files); `alreadySent` scans the notifications table (6); plg3n1's live states drop the K4 prompt on a `booking` or `booked` shape D plan (7, cross-part, for plg3n1).

## What ran

Local PostgreSQL 16 in this session (PostGIS from Ubuntu, pgvector 0.8.7 package files from PGDG, stand-ins for `auth`, `realtime`, `vault`; all 48 migrations applied; nothing kept in the repo). From `apps/api`, each in `timeout 900`:

- `test/contract/plans-timers.test.ts`: 18 passed (18).
- `test/contract/plans-lifecycle.test.ts`: 17 passed (17).
- `test/worker/worker.test.ts`: 16 passed (16).
- `test/contract/bookings-self.test.ts` (G4's, used by K22): 22 passed (22).
- `pnpm --filter @tonightly/api typecheck`: pass. `pnpm run lint` in `apps/api`: pass.

Not run: the full suite, any CI or GitHub Actions.

## Files written

- `.review/plg3t-r1.md` (new)
- `.handover/plg3t-rev1.md` (this file)

No code changed.

## Founder said

Nilay said nothing in this session.
