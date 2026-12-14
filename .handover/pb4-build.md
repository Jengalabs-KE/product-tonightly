# pb4 build: hand-over

Status: blocked (partly built: a tested slice of the phone plan flow; the rest is not done, see below)

Branch `oracle/sob-pb4`, merged with origin/main 25dd6661. Worker: Sonnet 5.5.

## What is built (phone app, `apps/mobile/src/features/plan/**` only)

- Join and pitch (F20): the Huddle offers no votes and no "Lock it now" while people join and pitch. A notice says when the vote opens. "Add a place" for everyone; the organiser has "Open the vote now".
- Vote that waits: while the plan is not ready, a waiting line shows and nothing can be confirmed. When all have voted or time ended, the organiser gets "Confirm <place>".
- Simply decide: a suggestion card with the reason and "Second best". The organiser has "Go with this". A member who is in has "Not this one", which brings up the second best. Others see "Only the organiser decides."
- No second best: the organiser can add places, open it to a vote, or pick one themselves.
- It's on: the reason and the runner-up show.
- Pitch: going-out places only; a clear message when the pitch limit is reached ("You have used your N pitches. Take one back to add another.").
- New files: `logic/flow.ts`, `ui/Flow.tsx`, `ui/useFlowActions.ts`, `__tests__/flow.test.tsx`. Changed: `screens/Vote.tsx`, `Pitch.tsx`, `Result.tsx`, `__tests__/fakePlanApi.ts`.

## Wiring files touched

None. No API, contracts, migration or app-route files changed.

## Not done (why status is blocked)

- Make a plan screen: time slots, time picker, recents, saved groups, free-text Not tonight, pitch cards from Today and Explore.
- Guest web (`apps/web/app/(guest)/_components/plan/`): ItsOn, VoteCard, PlanHome not changed. Consumer web plan UI (`apps/web/src/consumer/plan/*`) is outside the allowed paths.
- Tests for groups of 1, 3 and 12 reaching "It's on" by both routes; list and swipe parity test; contacts-consent test.
- Screenshots in `design/pb4-shots/` (none shot).
- The fourth-pitch test only checks the screen loads; the refusal message is not asserted end to end.

## Tests run (apps/mobile, `vitest run src/features/plan`)

After merging origin/main 25dd6661: Test Files  1 failed | 7 passed (8); Tests  1 failed | 114 passed | 2 skipped (117). 7 of the tests are new (flow.test.tsx), all pass. One existing test, "privacy: no private answer on a shared screen" in `screens.test.tsx`, fails with a ZodError on `needs` (diet, allergies, cantTravelAreaIds missing). It fails the same way on main without my changes.
Lint and typecheck on `src/features/plan`: clean.

## For the server gate

None. No DB tests, migrations or API changes.

## Self-check against "Done when"

- Slots, picker, recents, saved groups, Not tonight, pitch cards: not done.
- 1 to 3 pitches, fourth refused: message built; not fully tested.
- Vote does not decide until all voted or time ends: tested (waiting and decided cases).
- Simply decide second best and organiser way on: tested.
- Winner, reason, runner-up; organiser only confirms: built; organiser-only tested for Simply decide.
- List and swipe same places: not tested.
- Groups of 1, 3, 12 both routes, guest: not done.
- Contacts never read without consent: not changed, not tested here.
- Light and dark shots: not done.

## Founder said

nothing
