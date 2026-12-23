# Review pxage, round 3 (check of the second fix)

Tests: pass
Round: 3
Findings: 3
Blockers: 0
Majors: 0
Minors: 3 (all known from round 2)
Outside this fix: 2 (already on `main`, not counted above; one should be fixed before launch)
Verdict: the major is closed. This branch can land.

Reviewed: the second fix branch at `b197d3a14`, merged locally with `origin/main` at `bb73ac4fc`. The merge had no conflicts and was not pushed.
Reviewer: a fresh session that did not write this code. Report only; no code was changed.

## The question

**Can anyone work out another person's age answer from a warning, refusal or message, before or after they give their own?** No.

- Another person's missing answer reads word for word like any other limit of theirs: allergy, diet, budget, area or "not tonight".
- When the reader gives their own answer, only the part about them goes. The general words were already there, so nothing new appears.
- The reader's own missing answer is still named to them, and only to them.

Two things no wording can hide. Both follow from the product rule that the group sees the effect:

- When an 18+ place gets no warning, or can be picked, the reader knows nobody's limits rule it out. That includes everyone having said they are 18 or older.
- In a very small group, people can still guess from which places are refused.

## How it was checked

- **Every mix of limits in the warning.** 81,920 cases: two or three people, all 64 mixes of the six personal limits for the reader and for a friend, with and without a fact about the place, in both orders. The warning depends on three things only: facts about the place, the reader's own limits, and whether anyone else has any limit there. The same check fails on the round 2 code, so it does catch the fault.
- **Same plan, different reason, through the real API and a real database.** The friend's problem was a missing age answer, a budget, or both. The organiser looked before and after giving their own answer. What they saw was the same each time:
  - older plans: the warning, the plan and the list of suggestions;
  - today's plans: the refusal when picking a place, the plan and the list;
  - changing the place after the lock: the refusal;
  - a list with one bar among all-ages places (age against budget only): the plan, the list and the organiser's notifications.
- **By reading:** the refusal for a plan with one fixed place, the flags the group sees, the "nothing fits" line, the concierge's picks, the guest's suggestion, and the 18 or older card on web and phone. All clean.
- **Direct reads of accounts:** the database lets a person read only their own account row. Staff roles are the exception.

## Round 2 findings, one by one

| Round 2 | Now |
|---|---|
| 1, major: the general words were missing when the other reason was also age | **Closed.** One rule now covers all six limits. |
| 2, minor: a person's own allergy, diet, budget or area was not named to them | **Closed.** Each is named to them in plain words. The order does not show who shares it. |
| 3, minor: "Not now" hides the 18 or older card for 30 days on every plan | Open, finding 1 below. |
| 4, minor: suggestions saved earlier keep the old order of words | Open, finding 2 below. |
| 5, minor: plan page weight | Open, finding 3 below. |

## Findings

1. [minor] `apps/web/src/consumer/session/AgeAsk.tsx`, `apps/mobile/src/features/plan/ui/AgeAsk.tsx`. A friend who tapped "Not now" can be the reason a bar is refused and is not told it is about them. The fixer left this for its own task because it needs a new answer from the API. That is reasonable: it leaks nothing.

2. [minor] `apps/api/src/modules/pitches/routes.ts:51`. Suggestions saved before the first fix keep their old order of words. With a place that is also too small for the group, that order can hint at the age rule. Rare, and it ends as those plans end. Fix: sort the saved flags when they are read, facts first.

3. [minor] The web plan page is at 299.9 KB of 300.0 KB. The next change to it is likely to fail the check.

## Outside this fix

Both are on `main` today, in code this branch does not touch. No app screen uses them, but the API answers any signed-in member of the plan.

- **[suggested major, needs its own task before launch]** `apps/api/src/modules/places/discovery.ts`. Search and feeds inside a plan send back the ranking's internal notes as they are. The notes name the kind of limit someone in the plan has, for example a diet. In a plan of two, that is the other person's diet. The same notes also make it easier to narrow down why an 18+ place is missing. The search was run with made-up people and named the friend's diet. The feed was read, not run. Fix: when the request is for a plan, turn every such note into the group's words, "needs not confirmed for everyone".
- **[minor]** `apps/api/src/modules/places/picks.ts:225`. The ideas list for a plan already turns diet and allergy notes into the general words. It still passes on the notes about a missing birth date and an unknown price. The first shows only when everyone has said they are 18 or older, so it does not give away a missing age answer. It can show that someone else gave no birth date. The second shows only when someone has a budget cap. Fix: the same change as above, in one shared place.

## Before landing

- Merges cleanly with `main` at `bb73ac4fc`. The three phone conflicts from round 2 are settled as that report asked: in `Code.tsx` the early return for an account waiting to be deleted comes first, then the age save.
- No workflow, dependency or database change in the diff. No secrets or personal data in the added code.

## Tests

All on the local merge. Database tests ran on throwaway local databases built from the 132 migrations, with made-up data.

- huddle-engine, all: `Test Files  20 passed (20)`, `Tests  269 passed (269)`
- API, 37 files (age, privacy, limits, suggestions, plans, guests, scenarios):
  - `Test Files  5 passed (5)`, `Tests  28 passed (28)`
  - `Test Files  4 passed (4)`, `Tests  50 passed (50)`
  - `Test Files  12 passed (12)`, `Tests  187 passed (187)`
  - `Test Files  16 passed (16)`, `Tests  185 passed | 10 expected fail (195)`
- Web, all: `Test Files  126 passed (126)`, `Tests  2089 passed (2089)`
- Phone, onboarding, plan, settings, me and shell: `Test Files  43 passed (43)`, `Tests  645 passed | 2 skipped (647)`
- Type check: huddle-engine, api, web and mobile, no errors. Lint: no errors in huddle-engine or on the changed files of the other three.
- `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.9 KB.`
- The engine tests against the round 2 code: 13 of the branch's own tests fail, as they should.

The "expected fail" tests are marked that way in the repository, in files this branch does not change.

Not run: the rest of the API suite, the rest of the phone suite, a real phone. The 18 or older card was not looked at by eye.
