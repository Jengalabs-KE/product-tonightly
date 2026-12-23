# pfrankm-fix1: first fix of the ranking and picks minors

**This branch lands only after pf20 is on main**, in place of `claude/product-tonightly-fix-hze66t`, which it is built on (see `.handover/pfrankm.md`). `main` was not merged.

Status: finished

Model and effort: the model tier set in the brief's header, effort medium. The tier is not named here because the brief and rule 8 ask for no AI tool names in files.
Branch: `claude/pfrankm-fix1-82iadq` (assigned; its name breaks rule 8, so rename at landing).
Review answered: `.review/pfrankm-r1.md` (copied from the review branch; 0 blockers, 1 major, 3 minors).

## What changed

**Finding 1 (major): fixed.** Tilly no longer picks or suggests a place that has not opened.

- **Search (`find_things`):** the place's status now goes from `ask/catalog.ts` through `thingPlaceItem` to the engine, which leaves out `opening_soon`. This covers Tilly's picks for a Plan, the chat's cards and the "closest things".
- **Plan picks, checked twice more:** `rank` (`pitches/candidates.ts`) and `savePicks` (`ask/suggest.ts`) now refuse `opening_soon` too. A place whose status changes in between is not picked or saved.
- **Tilly's chat:** the finder (`services/agents/src/finder/router.ts`) leaves it out as well. Two ways into the chat do not use `find_things`: the older place search, and a web find matched to our record by name. The review did not list these.
- **Kept on purpose:** someone who names the place ("is X open tonight?") still gets it, with "Opening soon: check the date before you go." A member can still pitch it by hand.

**Findings 2, 3 and 4 (minors): not changed.** None is in the same lines as finding 1.

- **2:** `tillyCandidates` keeping wider places is not live for Tilly's picks for a Plan. The app always sets the Explore port, so `rankCandidates` is skipped. Let Tilly pick keeps to the chosen area before it calls. This corrects `.handover/pfrankm.md`. If that path is used again, the asked area must also lead in the score `choosePicks` reads.
- **3:** add the engine's `warnings` to `publicFlags` in `tillyCandidates` before any caller passes notices in. No caller does today.
- **4:** nothing turns `opening_soon` into `open` when `opens_on` passes. Such places need to go to the staff check queue.

## Lines for STATUS.md (not edited; these replace the ones in `.handover/pfrankm.md`)

> pfrankm (after pf20): no pick or Tilly suggestion includes a place that has not opened; asked for by name, it is still shown with its notice. In the engine only, with no live caller yet: an area notice reaches items with no area set, an unknown price is flagged when a budget is asked, and wider places are kept for a third pick. Still open: no match reason on Friends, Trending, New this week, Deals and the swipe deck; Sheng "budget ya N" not read; pitch ideas still answer for a closed Plan; a place past its opening date stays out of picks until staff change its status.

## Tests run

The new and changed tests failed first, on the code before the fix:

- `services/agents`, `not-open-yet`: `Tests  2 failed | 1 passed (3)` (the one that passed guards the ask by name)
- `apps/api`, `picks-minors` and `pitches-candidates`: `Tests  4 failed | 6 passed (10)`
- `apps/api` Ask module, `ask`, the changed test only: `Tests  1 failed | 32 skipped (33)`

After the fix:

- `services/agents`, `not-open-yet`, `everyday`, `suggest-explore`, `finder`, `find-things`, `advisory-finder` and `test/finder/`: `Test Files  8 passed (8)`, `Tests  214 passed (214)`
- `apps/api`, `picks-minors`, `pitches-candidates`, `engine-paths`, `picks-wiring`, `picks-eval`: `Test Files  5 passed (5)`, `Tests  29 passed (29)`
- `apps/api` Ask module, `ask`, `find-things`, `tilly-unknown-hours`, `going-out`: `Test Files  4 passed (4)`, `Tests  63 passed (63)`
- 50-ask set: `Total: 44 of 50 pass (88%)`, `Swahili, Sheng and mixed: 11 of 15; failure rate 26.7%`, the same as before the fix (review, "Tests run")
- Type checks of the API and the agents, and lint of the changed files: no errors.

The database tests ran on a real local test database built from all 130 migrations. Not run: the full suite, GitHub Actions.

## Done when

- Every major fixed, each with a test that failed first: **yes** (one major).
- Minors only where small and in the same lines: **yes**, none qualified.
- Review copied into this branch: **yes**.
- `main` not merged: **yes**.

## Known limits

- An answer Tilly saved before this lands, or before a place's status changed to opening soon, can still show it until the saved answer expires. The last check before sending (`stillShowable` in `ask/stream.ts`) drops closed places only.
- When a booking fails, the booking agent's similar venues (`findAlternatives`, `services/agents/src/booking/agent.ts`) use the same place search and do not read the status. A place opening soon with listed hours could be offered there. Read, not run. `isNotOpenYet` in `services/agents/src/types.ts` is ready for it: one line.
- Confirming Let Tilly pick still checks only that the place is listed, not that it is still open (`addConciergePitch`, `plans/tilly-pick.ts`). The review noted this as older than the branch and worth fixing. Left out because the brief limits this task to majors and same-line minors.
- `scripts/db-start.sh` stops on Docker 29 when its network does not exist yet: `docker network inspect` prints a blank line first, so the "missing" test fails. Making the network by hand got past it. The script was not changed.

## Left

1. Second review of this branch.
2. Land pf20, then this branch.
3. The three gaps above, and Nilay's open choice on places with no area during a "hide" notice (`.handover/pfrankm.md`).
