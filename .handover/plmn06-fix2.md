Status: finished
Model and effort I ran as: Sonnet, effort medium.

What I did:
- 1 (major): fixed. `asksComingOnly` is true for `rsvp` and `pick_time` only. `pick_both` keeps the place options. README names the missing time slots as the open feature. Test changed to expect `pick_both` -> false. I wrote the test change before the code, but did not run it against the old code, so I did not see it fail first.
- 2: fixed. New helper `itsOnWords` in present.ts. An open `pick_time` plan says "You're invited." and "Say if you're coming. <organiser> will pick the time." and shows the closes line when there is a cutoff. Tested.
- 3: fixed. New helper `createRequestOrder` (one counter). Polls, the refresh after `plan_closed` and the guest's own changes all take a number; an answer is applied only if no later request has been applied. Unit test of the helper.
- 4: partly. The "happened" test now also checks that locked and voting plans take answers, and the "It happened." heading is tested through `itsOnWords`. Still no render test of `GuestApp` and no mock plan per case: `_lib/guest/mock.ts` and the e2e are off the list. For a later part: a render test or mock plan for happened, pick_time and pick_both.
- 5: left (not asked in this part; `contract.ts` is off the list).
- 6: left (not asked; `backend.ts` is off the list).
- 7: fixed. README sentence split into its own sentence after the bracket.

Files changed:
- apps/web/app/(guest)/_lib/guest/present.ts
- apps/web/app/(guest)/_components/guest/GuestApp.tsx
- apps/web/app/(guest)/README.md
- tests/unit/guest-page-fix1.test.ts
- .handover/plmn06-fix2.md

Wiring files touched: none

Tests run and result:
- `pnpm install --frozen-lockfile` ok (only the ignored build scripts warning); the four packages built with their own `build` scripts.
- tests: `vitest run unit/guest-page-fix1.test.ts` -> Test Files 1 passed (1), Tests 8 passed (8).
- apps/web: `vitest run "app/(guest)"` -> Test Files 14 passed (14), Tests 147 passed (147).
- apps/web: `tsc --noEmit` -> no errors.
- apps/web: `eslint "app/(guest)"` (the web lint script is `eslint .`; I linted the changed folder) -> no errors.
- Not run: Playwright e2e, database tests (none touched).

Self-check against the brief:
- pick_both shows the place options; rsvp and pick_time show the panel: yes (test).
- open pick_time says the organiser will pick the time and shows the closes line: yes (test of `itsOnWords`; the render uses it).
- older card answer never replaces a newer one: yes (test of the counter helper).
- README sentence split: yes.

Known limits:
- No render test of `GuestApp`; the wiring of the helpers into the page is checked by tsc and reading only.
- A poll or refresh that lands while a change is running is dropped (as before).

What is left or risky:
- Findings 5 and 6 of round 1 stay open.
- Time slots for `pick_time` and `pick_both` are still not shown.

## Founder said
Nothing so far.
