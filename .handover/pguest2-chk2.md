# Hand-over: pguest2, check 2 (targeted check of round 2's major), attempt 1

Status: finished
Model: opus, effort: high
Branch: claude/pguest2-chk2-a1-i3jgy9
Started: 2026-12-03 22:03 UTC

## Result

Report: `.review/pguest2-c2.md`.
Check: 2. Fixed: 1. Still open: 0. Tests: pass.

- The major is fixed on `oracle/pguest2`. An RSVP plan made through the real create route is locked
  at once, and a guest can now join it, say in or out and set a name. Votes stay closed. The API, the
  page, the mock and the fake API all follow this rule. With the old route code put back, the new API
  tests fail (7 of 9), so they do test the fix.
- New findings: 4 minor, 1 low. None of them reopens the major.
  - The builder's named gap (minor): on a decided plan that is not group-loop, a friend who has not
    joined sees "I'm coming", and the tap is refused with "votes are closed". Main's newer rule makes
    those plans 404, so this case goes away if the merge keeps main's `loadPlan`.
  - The page shows one fixed message for every `plan_closed` (minor).
  - **Merging with main needs a decision first** (minor here; a major if resolved the wrong way).
    Two files conflict: `apps/api/src/modules/guests/routes.ts` and `packages/contracts/src/guests.ts`.
    The two sides also have opposite rules:
    - a decided plan that is not RSVP (main: read-only; branch: late join, in, out and name);
    - the error for a vote on an RSVP plan (main: `conflict`; branch: `plan_closed`);
    - "out" after the lock (main: clears the pick; branch: keeps the vote rows);
    - a join on a plan that needs approval (main: refused; branch: stored as unapproved).

    Both sides agree on the RSVP case.
  - A join on a plan that needs approval stores a guest who is never counted (minor, already so before the fix).
  - The fix's hand-over names the model by its vendor id (low).

## Tests run

- API (local Postgres 16 on port 54422 outside the repo, PostGIS 3.4.2, pgvector 0.8.0 built from source,
  stand-ins for auth, realtime, storage and vault, all 48 migrations applied):
  `Test Files  4 passed (4)`, `Tests  25 passed (25)`.
- Web unit tests: `Test Files  21 passed (21)`, `Tests  235 passed (235)`.
- Web build: pass. Guest Playwright suite: `44 passed (18.6s)` on ports 5186 to 5188.
- No CI was run. I stopped the Postgres server I started (PID 2617) with `pg_ctl stop` on its own data directory.

## Founder said

(nothing)
