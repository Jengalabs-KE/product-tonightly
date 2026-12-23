# pwfix-askneeds

Status: finished
Ran as: opus, effort medium
Branch: `claude/pwfix-askneeds-dtedf1`. It already held `oracle/stack-1224a` (9f6e3dfc7f) and current `origin/main` (d08d1609e), so nothing had to be merged.

## What changed

A member with a saved food need who gets no result now reads, for example:

> I used your saved food need: Halal. Nothing on our list for food in Westlands is confirmed for it. Try another area or day, or change your saved food need.

Under it is a "Change your food needs" button. On the web it opens the food needs part of `/me/privacy`. On the phone it opens the food needs settings page. If a place elsewhere is confirmed for the need, it is still shown as the closest.

- `services/agents/src/finder/router.ts`: when nothing is left, our data is asked once more without the saved needs. Only if that finds something (or a web find was left out only by the need) is the need named. What that second search finds is never shown. Saved diets, allergies and "no alcohol" all count.
- `services/agents/src/finder/answer.ts`, `level1.ts`: the words, a new optional `savedNeeds` list on the "nothing found" answer, and the words kept when the last card check drops every closest card.
- Web `app/(consumer)/ask/AskAnswer.tsx`, `src/consumer/lib/ask.ts`: the button, in place of "Nothing matches all of that. Try fewer words".
- Phone `features/ask/components/TurnView.tsx`, `model/contract.ts`: the button.
- `apps/api/src/modules/ask/README.md`: the new field.

## Who can see it

- Only the signed-in person, in their own Ask in the app or on the web.
- Never in an answer for a Plan, and never on WhatsApp, where the thread can be a group. Those answers keep the old words.
- Saved answers are kept apart, so an answer that names a saved need is not served to a Plan or to someone who typed the same need.
- The run log does not hold the need.

## Tests run

Failed first: 6 of the first 11 finder tests, the new web test and the new phone test all failed before the fix. One of the six was partly a mistake in the test's own made-up data, since corrected. The live-web test was added after the fix, so it was not seen failing.
Each of the three privacy rules (Plan, WhatsApp, saved answers) was also taken out in turn, and a test failed each time.

```
services/agents, the changed files' tests and neighbours:  Test Files 14 passed (14)   Tests 390 passed (390)
apps/mobile, src/features/ask:                             Test Files 16 passed (16)   Tests 367 passed (367)
apps/api, ask/test/level1.test.ts:                         Test Files 1 passed (1)     Tests 14 passed (14)
apps/web, four Ask test files, run beside the three above: Test Files 1 failed | 3 passed (4)   Tests 1 failed | 129 passed (130)
apps/web, ask-signed-in.test.tsx again, alone, 4 times:    Tests 26 passed (26) each time
First screens: 63 measured, 0 over 300.0 KB; biggest /plans/[planId] at 297.0 KB.
```

- The one web failure is "renews an old sign-in first, then asks once with the new one". It is a timing fault under load and is not from this change: under load it failed 1 run in 20 with the change and 1 run in 20 without it. It is not fixed here.
- Type checks pass for services/agents, apps/web, apps/mobile and apps/api. Lint passes on the changed folders.

## Done when

- M2, the saved need is said to be used and nothing confirmed for it: done.
- A way to change it: done, web and phone.
- To that member only: done, with tests for a Plan, WhatsApp and a second person.
- Each fix has a test that failed first: done, except the live-web test (see above).
- Tests of changed files and neighbours: run, except those that need the database (see below).
- Type checks: pass.
- Web first-screen check: pass. `/me` was not touched.

## Known limits

- The API tests that need the database did not run, because there is no Docker here. The ones beside this change are `apps/api/src/modules/ask/test/ask.test.ts` and `apps/api/test/guests/guest-pitch-ask.test.ts`. The merge session should run them.
- Not walked in a real browser with a real account. The screens were checked by tests only.
- When some results are left, the answer still says only "Left out 2 places that don't fit your needs", as before.
- The web food needs form opens empty and does not show what is saved. That was so before.
- A saved budget, age or no-go area that empties an answer is still not named. M2 was about food needs.

## What is left

- Run the database tests above, and walk `/ask` again as a member with Halal saved.
- `STATUS.md` was left for the orchestrator, to avoid clashes with the other tasks.
