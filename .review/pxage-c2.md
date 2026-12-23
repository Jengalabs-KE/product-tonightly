# Review pxage, round 2 (check of the first fix)

Tests: pass
Round: 2
Findings: 5
Blockers: 0
Majors: 1
Minors: 4
Verdict: fix needed (the round 1 major is only partly closed)

Reviewed: the fix branch the brief names, at `8b9a2b5f2`, merged locally with `origin/main` at `0730253ec`. The merge was not pushed. It has conflicts in three phone files (see "Before landing").
Reviewer: a fresh session that did not write this code. Report only; no code was changed.

## The two questions

**Can anyone work out another person's age answer from a warning, refusal or message?** Yes, still, in one case: the private warning on a suggested place, on older plans (finding 1). The other messages are clean.

**Does the fix hide anything a person needs to know about their own limits?** Yes, but nothing dangerous. A person's own missing age answer is still named to them. Their own allergy, diet, budget or area no longer is (finding 2). A place that fails a limit still cannot win.

## Findings

1. [major] `packages/huddle-engine/src/pitches.ts:71-73`. When the suggester's own 18 or older answer is missing, the warning names that. If someone else's answer is missing too, the warning leaves that out completely. It does add "it doesn't fit everyone's needs" when someone else has any other kind of limit. So the general phrase is missing in exactly one case: the other reason is also age. When the suggester then says they are 18 or older, as the app asks them to, the next warning on such a place says "it doesn't fit everyone's needs". The change in wording points to age, and in a plan of two it points to one person.
   Checked through the real API with two made-up people: the two warnings differ as described when the friend has not answered, and there is no second warning when the friend has. This happens in normal use, not only when someone goes looking.
   Reach is the same as in round 1: older plans only. Plans made with today's New plan pages return no warning here.
   Fix: add the general phrase whenever any personal limit, age included, involves someone other than the suggester. Test on who is in `memberIds`, not on "is this the suggester's own age failure". The test "says nothing about anyone else's" in `packages/huddle-engine/test/pitches.test.ts` expects today's wording and must change. Add a test that another person's missing age answer reads the same as another person's budget, both with and without the suggester's own answer missing.

2. [minor] `packages/huddle-engine/src/pitches.ts:70`. If the only problem is the suggester's own allergy, diet, budget or area, they now read "may not work for someone in the group: it doesn't fit everyone's needs". `main` said, for example, "not safe for a peanut allergy". They may think it is about a friend and keep the place. It is minor because the place still cannot be chosen, and the phone's menu page checks dishes against their own allergies. Fix: name any personal limit to the suggester when they are one of the people it is about, and add the general phrase when anyone else is too (the same rule as finding 1).

3. [minor] `apps/web/src/consumer/session/AgeAsk.tsx`, `apps/mobile/src/features/plan/ui/AgeAsk.tsx`. "Not now" now hides the card for 30 days, on every plan. In today's plans only the person who picks the place gets the "you haven't told us" message. So a friend who tapped "Not now" can be the reason a bar is refused, see only "doesn't fit everyone's needs", and not be told it is about them. The switch in their settings still works. Fix: show the card again, to them alone, when their own missing answer rules out a place on that plan.

4. [minor] `apps/api/src/modules/plans/engine.ts:512`, `apps/api/src/modules/pitches/routes.ts:51`. Group flags are saved with each suggestion. Suggestions saved before this fix keep the old order of words, and with a place that is also too small for the group that order can hint at the age rule. The builder lists this as a known limit. It is rare and ends as those plans end. Fix: sort the saved flags when they are read, facts first.

5. [minor] Carried over from round 1, left for its own task: the web plan page is at 299.9 KB of 300.0 KB. The next change to it will fail the check.

## Round 1 findings, one by one

| Round 1 | Now |
|---|---|
| 1, major: the general phrase only ever meant age | Partly closed. All six personal limits about someone else now read word for word the same, alone, together, and next to a fact about the place. One case is left: finding 1 above. |
| 2, minor: card wording and "Not now" | Closed. The words are true for everyone. "Not now" lasts 30 days, which brings finding 3. |
| 3, minor: where to give the answer | Closed. The message points to Me only. |
| 4, minor: plan page weight | Open, as agreed. |
| 5, minor: two untested messages | Closed. Both are tested, for the person concerned and for someone else. |

## What was checked for leaks

- **Private warning on a suggestion**: leaks in the one case above.
- **Refusals** (pick a place, change it after the lock, a plan with one fixed place): clean. The person's own missing answer is named to them alone. That message never hints at other reasons, and the general one afterwards could be any kind of limit.
- **Flags the group sees**: clean for new suggestions. Finding 4 covers saved ones.
- **"Nothing fits" line, vote result, picks from the concierge**: clean. They say "everyone's needs" or nothing. The list of who is missing stays on the server.
- **The 18 or older card**: clean. It is about the reader only.

One limit no wording can remove: in a very small group, people can still guess from which places are refused. The product rule accepts this ("the group only sees the effect"), so it is not counted.

## Before landing

- `main` moved after the fix was built. The merge conflicts in `apps/mobile/src/features/onboarding/screens/Code.tsx`, its test `harness.tsx`, and `apps/mobile/src/shell/__tests__/fakeApi.ts`. Both sides are needed. In `Code.tsx` I kept main's early return for an account waiting to be deleted first, then the age save. All phone tests listed below pass with that order.
- No workflow, dependency or database change in the diff. No secrets, personal data or vendor names found in the added code.

## Tests

All on the local merge, with the conflicts resolved as above. Database tests ran on throwaway local databases built from the repository's migrations, with made-up data.

- huddle-engine, all: `Test Files  20 passed (20)`, `Tests  250 passed (250)`
- API, 26 files in three groups (age, privacy, limits, suggestions, plans, guests, lifecycle):
  - `Test Files  9 passed (9)`, `Tests  68 passed (68)`
  - `Test Files  9 passed (9)`, `Tests  131 passed (131)`
  - `Test Files  8 passed (8)`, `Tests  116 passed | 2 expected fail (118)`
- Web, all: `Test Files  125 passed (125)`, `Tests  2063 passed (2063)`
- Phone, onboarding, plan, settings, me and shell, in three groups:
  - `Test Files  15 passed (15)`, `Tests  187 passed (187)`
  - `Test Files  14 passed (14)`, `Tests  205 passed (205)`
  - `Test Files  14 passed (14)`, `Tests  253 passed | 2 skipped (255)`
- Type check: huddle-engine, api, web and mobile, no errors. Lint on the changed files of all four: no errors.
- `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.9 KB.`

The first phone run and the first type checks failed because shared packages were not built yet in this fresh copy. The results above are from after the build.

The tests pass although finding 1 is open, because one of them expects the wording that leaks.

Not run: the rest of the API suite, the rest of the phone suite, a real phone. The 18 or older card was not looked at by eye.
