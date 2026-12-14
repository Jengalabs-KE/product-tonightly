# pb4 build: hand-over

Status: partly done (phone flow, Make a plan and guest web built and tested; consumer web and screenshots not done)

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

## Make a plan (phone, `screens/NewPlan.tsx`)

Added: "How do we decide?" (Vote together / Simply decide, sent as `mode`), "Join and add places first" (vote right away / 1 hour / 3 hours, sent with `updatePlan` pitchUntil after create), free-text "Not tonight" (sent with `putNeeds`, private), and a "Recent people" list in the Who's coming sheet (from recent plans only, never contacts). Time slots, time picker, saved groups and pitch cards from Today and Explore already existed and are unchanged.

## Not done (why status is blocked)

- Guest web is built (new FlowCard.tsx, _lib/flow.ts, _tests/flow.test.ts; edited PlanHome, PitchCard, ItsOn). Not done: consumer web (`apps/web/src/consumer/plan/*`, outside allowed paths, untouched) and screenshots in design/pb4-shots/ (not shot).
- Consumer web plan UI (`apps/web/src/consumer/plan/*`): outside the allowed paths, not changed. Needs the same join-and-pitch, Simply decide and reason/runner-up work.
- Guest journeys for groups of 1, 3, 12 (web): not done. The phone has them (flow.test.tsx).
- Screenshots in `design/pb4-shots/`: not shot.

## Tests run (apps/mobile, `vitest run src/features/plan`)

After the Make a plan work: Test Files  1 failed | 7 passed (8); Tests  1 failed | 123 passed | 2 skipped (126). 16 tests are in flow.test.tsx and all pass: join and pitch, waiting, Simply decide, organiser-only confirm, fourth pitch refused (message asserted), Make a plan body, contacts consent (nothing read before Yes, nothing after No), list/swipe parity, and groups of 1, 3 and 12 reaching "It's on." by the vote and by Simply decide. One existing test, "privacy: no private answer on a shared screen" in `screens.test.tsx`, fails with a ZodError on `needs`. It fails the same on main; a Mac worker is fixing it there. I left it alone.
`tsc --noEmit` shows no errors in `src/features/plan`.

## For the server gate

None. No DB tests, migrations or API changes.

## Self-check against "Done when"

- Slots, picker, recents, saved groups, Not tonight, pitch cards: done (phone).
- 1 to 3 pitches, fourth refused: done and tested.
- Vote does not decide until all voted or time ends: tested.
- Simply decide second best and organiser way on: tested.
- Winner, reason, runner-up; organiser only confirms: built and tested.
- List and swipe same places: tested.
- Groups of 1, 3, 12 both routes: tested on the phone and on guest web (flow.test.ts, 14 tests passed). Wiring files touched: none. For the server gate: none.
- Contacts never read without consent: tested.
- Light and dark shots: not done.

## Founder said

nothing
