# pxage: 18+ tick saved at sign-up

Status: finished
Model and effort: the model the brief set for this session, effort medium. No helpers were started.

## The fault, checked on main

Signing up on the web or the phone made people tick "18 or older", but the answer was never saved. Only the switch in Me on the web saved it. The engine rules out an 18+ place unless every member has said they are 18 or older, so a new group could not choose a bar. The API itself was right: once everyone had declared, the bar could be locked.

## What changed

- **Web sign-up**: the tick is saved once the code is accepted. If that save fails, it is sent again with the name. Someone who comes back to an unfinished sign-up is asked again.
- **Phone sign-up**: the same. The phone's box did not mention age, so it now reads "I agree to the Terms of use and Community rules. I am 18 or older." There is also a new "I'm 18 or older" switch in the phone's account settings.
- **People who signed up earlier**: a small "Are you 18 or older?" card on Plans and on the plan page (web), on the plan page for people who joined from a link and have an account, and on the plan page on the phone. It has "I'm 18 or older" and "Not now".
- **Only the person concerned is told**: if you try to lock an 18+ place and your own answer is missing, the message says so. Everyone else gets the general "doesn't fit everyone's needs". The warning on a pitch follows the same rule.
- **Never assumed**: nothing sets the answer for someone who did not tick, switch or tap it. No database change and no back-fill.
- To keep the plan page under the 300 KB limit, the "leave a bill note" part of the page now loads when needed.

## Tests run

Only the changed files and those beside them, as the brief asks. The full suite was not run.

New tests, before the fix:

- Web: 5 failed, 1 passed
- Phone: 4 failed, 1 passed
- API: 4 failed. Three of those were a mistake in my test (a missing field), not the fault. One, the pitch warning, failed for the real reason.

After the fix (counts):

- huddle-engine: 20 files, 236 tests passed
- API: 10 files, 125 tests passed
- Web: 108 files, 1884 tests passed
- Phone: 43 files, 644 tests passed, 2 skipped
- After the last change (button look only), the two web age files again: `Tests  12 passed (12)`
- Typecheck clean for api, web and mobile. Lint clean on changed files.
- `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.9 KB.`
- Card looked at in the browser on Plans, at 390 and 1100 wide, light and dark.

New test files: `apps/api/test/contract/plans-age-declared.test.ts`, `apps/web/src/consumer/test/age-declared.test.tsx`, `apps/web/app/(guest)/_tests/age-ask.test.tsx`, `apps/mobile/src/features/onboarding/__tests__/ageDeclared.test.tsx`, `apps/mobile/src/features/plan/__tests__/ageAsk.test.tsx`.

Existing tests changed: the phone's fake API now remembers the answer, onboarding fixtures that had already accepted the terms now also carry the answer, and two snapshots changed (the new box label and the new switch).

## Done when

- **Two new sign-ups can lock a bar**: yes. App tests show each sign-up saves the tick; an API test shows two people who declared can lock an 18+ bar. The two halves were tested separately, not in one run through a real browser and API.
- **Someone who did not declare still blocks it**: yes, API test.

## Known limits

- The plan page is about 140 bytes under the weight limit. The next addition to it will need something else moved out.
- The card was not looked at by eye on the link-join page or on a real phone; tests cover both.
- The "doesn't fit everyone's needs" note on a pitch is written when the place is pitched and does not refresh when someone declares later. Locking uses the live answer.
- "Not now" lasts until the page or app is opened again.
- Existing rules, not changed: browser guests without an account are not counted for age; "We decided in the chat" and the "I decide" plan's "It's on" do not apply the fit rules; people added through WhatsApp have no answer until they open the plan page.

## What is left

Nothing for this task. The merge session tests the merged result.
