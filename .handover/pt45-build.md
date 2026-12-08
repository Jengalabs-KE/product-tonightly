Status: blocked
Model and effort I ran as: opus, medium
What I did: Checked the Needs. ps34's booking-trust work (no-shows, booking caps, bookable line) is not on main
  and not on my base; it sits only on the unmerged branch `mac/ps34-build-a1`, whose own hand-over still says
  `Status: started`. I built nothing, so there is no second copy.
Files changed: .handover/pt45-build.md
Wiring files touched: none
Tests run and result: none (nothing built)
Database tests owed: none from this attempt
Self-check against the brief: not reached (blocked at Step 1)
Known limits: none
What is left or risky: pt45 must be re-run once ps34 is merged to main (or to oracle/pt45), so it can check ps34's
  code and close the gaps. One thing for whoever plans that re-run: ps34 put the core rules in
  `packages/huddle-engine/src/booking-trust.ts`, which is not in pt45's "Files this part may touch". If gaps sit
  in that file, the next brief needs that path added.
Blocked on (only if blocked): ps34's booking work is not on main.
  Where I looked:
  - `git log HEAD..origin/main`: one commit only (e85520b, plan 19 doc change). No ps34 work.
  - `origin/oracle/ps34` = cee1bae, already contained in my base 9c124f4: no ps34 build commits there.
  - `origin/mac/ps34-build-a1` (f4bfdcd): 5 commits not on main, including "ps34 build slice 4: venue request
    and time-out ladder, wrong booking undo, booking caps, no-shows and the venue's bookable line". It adds
    `packages/huddle-engine/src/booking-trust.ts`, `apps/api/src/modules/bookings/self/trust.ts`, changes to
    `apps/api/src/modules/bookings/self/routes.ts` and `packages/contracts/src/bookings.ts`,
    `services/agents/src/booking/ladder.ts`, and `apps/api/test/integration/ps34-booking-trust.test.ts`.
    Its `.handover/ps34-build.md` reads `Status: started`.
  The brief says to check what ps34 built and never build a second copy, and never to merge another branch in.
  With ps34 unmerged and unfinished, building T45 here would duplicate slice 4 and conflict with it at merge.

## Founder said
nothing
