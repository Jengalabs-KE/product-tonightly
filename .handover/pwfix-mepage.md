# pwfix-mepage

Status: finished

Model and effort: the ones the brief set. No helpers were used.
Started from `origin/main` at `232fbb6a3`. Fixes faults A, E, F and G of the pwalk6 report, round 1.

## What changed

**A. Food needs (blocker), web.** The form now reads what is saved and opens with it ticked. Save reads it again and applies only what the person ticked or unticked, so nothing else is lost.
- Facts set in the app that the web had no chip for (vegan, shellfish) get their own ticked chip.
- If the saved needs can't be loaded, there is no form and no Save, only Try again.
- Save with no change says "Nothing changed." and sends nothing.

**A. Food needs, phone.** The same loss was possible in two places. Both are fixed.
- Settings, turning health facts on: the form opened empty even when needs were still saved (turned on from another device).
- Sign-up picked up again after a restart: adding a need replaced the ones saved before.
- The phone's normal Edit form already opened with the saved needs. It is unchanged.

**E. Name and handle.** Clearing either now says it can't be empty, next to the field, and sends nothing. "Saved." shows only after a real save. The API has no way to remove a handle, so it can be changed but not taken off.

**F. Privacy switches.** The page loads the answers once, for both cards. No consent switch is drawn until they are known. If they can't be loaded, each card says so and has Try again. "Who sees what" does the same. If saving an answer fails, the page asks the server for the truth, and the switches go if that fails too.

**G. Want to go.** The row opens a new page, `/me/want-to-go`: saved places, events and things to do, 20 at a time, each opening its page. The Groups row is gone from Me on the web, because the web has no groups page.

## Tests run

Only the changed files and their neighbours. The full suite was not run.

- The new tests against the old code. Web (food, switches, profile): `Tests  15 failed (15)`. Phone: `Tests  2 failed | 44 passed (46)`, the 2 being the new ones. The Want to go page did not exist before, so its own 5 tests were not run on the old code; the test that the row opens it did fail.
- Web, Me pages, sign-in, account, nav, consents, screen claims: `Test Files  14 passed (14)`, `Tests  115 passed (115)`.
- Phone, me, onboarding, settings: `Test Files  1 failed | 14 passed (15)`, `Tests  1 failed | 279 passed (280)`. The one failure is the picture of "Take after a plan" in `reskin.test.tsx`, a screen not changed here. It was taken before the tags had loaded, while type checks ran at the same time. It passed in the run before, and that file then passed three times on its own: `Tests  35 passed (35)` each time.
- Type checks, web and phone: no errors. Lint on the changed folders, web and phone: clean.
- First-screen check: `Budget kept.` `/me` 292.2 KB, `/me/privacy` 291.7 KB, `/me/want-to-go` 290.5 KB, of 300 KB.
- Looked at in a real browser at 393 x 852 with made-up replies: adding Halal kept the nut allergy, a cleared handle was refused, Want to go opened, and with the server down only the footer's Low-data switch was left.

## Done when

- Adding one food need keeps the saved ones, ticked when the form opens: done, web.
- Phone checked too: done, two places fixed.
- E, clearing name or handle never gives a false "Saved.": done.
- F, no switches until the real answers are known, Try again: done.
- G, a member can see the places they saved; the Groups row does something true or goes: done, the row went.
- A test that failed first for each: done.
- Tests of changed files and neighbours: done, with the one unsteady picture test above.
- Type checks: done.
- Web first-screen check: done.

## Known limits

- Two devices saving food needs in the same second can still overwrite each other. The phone's Edit form still sends whole lists, so a change made elsewhere while it is open is lost.
- Want to go has no Remove button. Open the place to unsave it. Names are looked up one by one, because the API sends only IDs.
- While an account waits to be deleted, the switches can't load. The page says so, and Try again works once the account is kept.
- Checked with made-up replies, not against a running API or on a real phone.

## What is left

- Walk `/me`, `/me/privacy` and `/me/want-to-go` again on the merged result.
- `STATUS.md` was not touched, to avoid clashes with the other sessions. The orchestrator updates it on landing.
- The plan page's like fault (pwalk10) was not part of this task.
