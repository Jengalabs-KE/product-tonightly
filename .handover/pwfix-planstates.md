# pwfix-planstates

Status: finished
Model and effort: sonnet, medium (as the brief set them)
Branch: claude/pwfix-planstates-mle55q, started from origin/oracle/stack-1224d (7debf0ce3)

## What changed
- M3. The plans list tells offline from our fault, as the plan page does.
  `apps/web/src/consumer/plan/PlansList.tsx`.
- M4. The plan view has a new optional field, `loop.noWinner`: set once the lock time has passed, the plan
  is open and no place can win. It holds why, place by place, and what to do, as that person may read it
  (the same words as the "Lock it now" refusal). `apps/api/src/modules/plans/loop.ts`,
  `packages/contracts/src/plans.ts`.
- M4. The plan page then shows "No place can win yet", that text and "Nothing locks until a place can win."
  to the organiser and friends alike, in place of "Ready to decide?" and its lock promise.
  `apps/web/src/consumer/plan/Decided.tsx`.
- M4. The organiser's time's-up notice with no pick no longer says "Lock the pick? Confirm the pick". It says
  "No place can win yet" and opens the plan. `services/notify/src/templates.ts`.

## Tests run
Each new test failed before the change.
- web, `plansList.test.tsx`, `lastAnswer.test.tsx`, all of `src/consumer/plan/_tests`:
  "Test Files 27 passed (27) / Tests 661 passed (661)". After a type fix in the new test,
  `nothing-can-win.test.tsx` again: "Tests 2 passed (2)".
- api (local database), `plans-no-winner`, `plans-closed-place`, `plans-late-close`, `plans-lifecycle`,
  `plans-card`, `plans`, `plans-seats-hidden-votes`: "Test Files 1 failed | 6 passed (7) / Tests 1 failed |
  116 passed (117)". The one failure was the new test's own setup (it moved a closing time the server does
  not read). Fixed; `plans-no-winner` again: "Tests 3 passed (3)".
- notify, `templates`, `config-catalogue`, `api-written-types`: "Test Files 3 passed (3) / Tests 56 passed (56)".
- contracts, all: "Test Files 27 passed (27) / Tests 362 passed (362)".
- Type checks: contracts, api, web, notify, clean. Lint on the changed web plan folder, api and notify files: clean.
- Web first-screen check: "62 measured, 0 over 300.0 KB; biggest /plans/<id> at 297.2 KB."
- Not run: the full suite, browser end-to-end tests, a walk in a real browser.

## Done when
- M3, the plans list says check your connection when offline: done ("You're offline ... Try again", the plan page's words).
- M4, everyone sees "No place can win yet", why and what to do: done on the plan page for organiser and friends.
- M4, no promise of a lock that never comes: done on the plan page and in the organiser's notice.
- A test that failed first for each: done.
- Tests of changed files and neighbours, type checks, first-screen check: done, above.

## Known limits
- The guest page (`/p/...`, people without an account) and the phone app do not read `noWinner` yet.
  The guest page still says the organiser shares the winner when picks close.
- Between the end of the voting time and the lock time (up to 15 minutes) the old words stay, since a
  vote can still change the result.
- "Add another place" is said also to a person who has no suggestion left.
- The plan page has 2.8 KB left under the first-screen budget.
- `STATUS.md` not touched: the orchestrator lands the work.

## What is left
Nothing for this task. The guest page and phone app above, if wanted.
