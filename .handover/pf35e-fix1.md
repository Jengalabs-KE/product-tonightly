# pf35e-fix1: on a default plan, friends are only told what the plan lets them do

Status: finished

Model: the one named in the brief. Effort: medium.
Started from the pf35e branch at 7ac029ab5, merged with `origin/main` at 11a3e8cd5 (clean). Main had not moved when I finished.
The review is copied to `.review/pf35e-r1.md`.

## For the orchestrator

- **Branch name.** The assigned branch's prefix breaks the naming rule in the repository rules (cloud work goes on `cloud/tonightly-<task>`, with no vendor name). I pushed only to the assigned branch, as told. The merge commit message was reworded so no commit message carries the name.
- **Tests.** The session rules say to run only nearby tests, and the task says to run all the web tests. I ran all the web tests, since the task names them. I did not run the other packages' tests.

## What changed (finding 1, the major)

On a Simply decide plan:

- The WhatsApp message says "Pick the place that works for you" (or "Say if you're in" on a one-place plan), not "Pitch a spot and vote".
- "Your plan is ready" ends "so the crew can pick a place".
- A person who may add no place sees no counter and no "Pitch a spot" button. With no places they read "No places yet. The organiser adds them."
- The organiser reads "You can add up to 3.", not "Everyone gets 3".
- With no places, the "One tap, and that's your pick" line is left out.
- One line the review did not list: the organiser alone, with no place, read "invite friends to pitch and vote". It now says "invite friends to pick".

A full vote reads as before. The one difference for every plan: the counter, the button and the empty state's button now follow the person's own allowance.

Files are under `apps/web/src/consumer/plan/`: `PlanSections.tsx`, `PlanHome.tsx`, `Pitches.tsx`, `Decided.tsx`, `kit.tsx`.

## Minors

| Finding | What I did |
| --- | --- |
| 2. Guest link with no places asks a question with no answers | Fixed: "The places are on their way." and the "Are you coming?" panel (`GuestApp.tsx`, test in `all-gone.test.ts`). |
| 3. "Vote together" can be hidden | Fixed: the closed line reads "More options: Vote together is picked" (`NewPlan.tsx`). No test of its own. |
| 4. Voting words elsewhere | Not done. |
| 5. Deadline and join approval show on the form | Not done. Needs Nilay's choice. |
| 6. The F8 journey case is weak | Not done. |

## Tests

The new test failed first, on the old message:

```
AssertionError: expected 'Saturday dinner, Sat 5 Dec · 7pm – 10…' to contain 'Pick the place that works for you: '
      Tests  1 failed | 301 skipped (302)
```

The guest test for finding 2 also failed first (`Tests  1 failed | 4 passed (5)`), then passed (`5 passed`).

Snapshots: 4 `plan-note-*` changed (I checked: only the counter's line and the share link), and 3 new states were added (`plan-simple-*`).

All web tests, `pnpm run test` in `apps/web`, last three runs, each the same:

```
 Test Files  147 passed (147)
      Tests  2269 passed (2269)
```

**One unsteady test.** The two full runs before those each had 1 failure (`Tests  1 failed | 2268 passed (2269)`): `pf27fix.test.tsx`, "a refused refresh clears kept plans and opened links". The file passed alone (`49 passed`). The review saw the same file fail now and then, on `main` too. This branch changes neither that test nor the session code.

- Type check (`apps/web`): clean.
- Lint (`apps/web`): clean.
- Production build: passed.
- First-screen check: `63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB.` Plan page 295.5 KB; `/plans/new` 287.7 KB.

Not run: browser tests, the journey folder, API tests (no API code changed).

## Done when

- **The major is fixed:** yes.
- **A test that failed first:** yes.
- **Updated snapshots:** yes.
- **All web tests:** passed, with the unsteady test noted above.
- **Type check, production build, first-screen check:** passed.
- **Plan page under 300 KB:** yes, 295.5 KB.

## Known limits

- Findings 4, 5 and 6 are open. The reminder message still says "we still need your vote", and the Invite card says "They vote from the link".
- In a full vote the organiser still reads "Everyone gets N" with their own allowance, though friends get one. This was so before.
- Not looked at in a real browser or on a phone; the states are checked as drawn markup.
- The phone app still starts on "Vote together" (not part of this task; see the review).

## What is left

Nothing for the major. A small task could take findings 4 and 6.
