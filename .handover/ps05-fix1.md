Status: finished
Model and effort I ran as: Sonnet, medium
What I did: Rewrote finding 6.1 so it says the self-booking routes are written but not mounted, with the two-step fix (mount, then buttons).
  Fixed the minors: "(read in code)" tags, the no-demo-venue line under Area 6, the self-check line in ps05-build.md, 12.6 marked known.
  The Claude Docs connector was not available, so the checklist TR1 row was NOT changed (text below).
Files changed: docs/product/audits/2026-12-08-team-review-areas-6-12.md, .handover/ps05-build.md, .handover/ps05-fix1.md
Wiring files touched: none
Tests run and result:
  - `git diff --name-only 998e72aa...`: .handover/ps05-build.md, .handover/ps05-fix1.md, docs/product/audits/2026-12-08-team-review-areas-6-12.md (all on the allowed list).
  - `grep -rn "mountSelfBookings" apps/api/src` outside `modules/bookings/self`: no output. It is defined in `self/index.ts:16` and only named in the README, so `buildApp` never calls it.
  - `grep -n -i -E "mount|read in code|demo venue"` on the report: hits at the Area 6 demo-venue line, 6.1, 6.6, 7.1, 9.2, 11.3, 12.1.
Findings:
| Finding | Change | Quoted line |
| 1 (major) | 6.1 rewritten | "The self-booking routes (`POST /plans/:id/bookings/self`, `/bookings/:id/answer`, `/bookings/:id/check-in`) are written but not mounted (read in code): `buildApp` in `apps/api/src/app.ts` never calls `mountSelfBookings` ... On staging they answer "No such endpoint."" Fix: "(a) Mount the routes as `apps/api/src/modules/bookings/self/README.md` says (`mountSelfBookings` and `extraRouteTables.selfBookings`). (b) Then add "I booked it" ... and "Did they say yes?" on the plan, on web and phone." |
| 2 (minor) | "(read in code)" added to 6.1, 6.6, 7.1, 9.2, 11.3, 12.1; 9.3 marked "seen on screen" | e.g. 9.2 "(read in code: `mountSeen` is not called in `apps/api/src/app.ts`; same on `main`)" |
| 3 (minor) | Line added under Area 6 | "No demo venue exists on staging (build 81a3c740), so booking was judged from the "Book the table" card only. It was looked at, not tried." |
| 4 (minor) | Self-check line added in .handover/ps05-build.md | "Findings are numbered, with severity, screen ... only partly met in round 1 ... fixed in ps05-fix1" |
| 5 (low) | 12.6 marked known | "Known (F2, T21), not a new finding." |
Self-check against the brief:
  - 6.1 says written but not mounted, with the two-step fix: quoted above. No other line says the routes work (grep "mount" shows only 6.1 on this; 12.1 and 9.2 already said not mounted).
  - TR1: not changed (no connector). Exact text below.
  - No code file and no file outside the list changed: name-only diff above.
  - Hand-over says finished and is pushed.
Known limits:
  - I did not re-check the walked-on-screen vs code split for every row, only the rows the review named.
  - Finding 5: I marked 12.6 "known" but did not change the "40 findings" count in the report.
  - Checklist TR1 row not edited.
What is left or risky:
  TR1 replacement text for the orchestrator to apply in the checklist (Feedback tracker, row TR1):
  "Team review: No way to say the table is booked. The self-booking routes (`POST /plans/:id/bookings/self`, `/bookings/:id/answer`, `/bookings/:id/check-in`) are written but not mounted, so they answer "No such endpoint." on staging. Fix: (a) mount them as the self-booking README says (`mountSelfBookings` and `extraRouteTables.selfBookings`), then (b) add "I booked it" and "Did they say yes?" on web and phone."
  The checklist row was not changed.

## Founder said
nothing
