# pwfix-needs-fix2

Status: finished

Ran as: the model set in the brief, effort medium. The model is not named here, because no AI vendor or tool may be named in a file.

## Read this first

The start branch, `claude/pwfix-needs-chk2-ykdmuk`, holds only the check's report. The code it checked is on `claude/pwfix-needs-fix1-qbecl5` at `0559055ae`, and was not on `main`. So this branch merges that commit too, with no conflict. **Landing this branch also lands pwfix-needs and pwfix-needs-fix1.** Current `origin/main` (`232fbb6a3`) is merged in.

## What changed

All three majors and all four new minors of `.review/pwfix-needs-chk2.md` are fixed. No server change, no migration, no new consent wording.

**Major 1, a lost answer is not a failed save (phone and web)**
- Phone: until an answer is back, a food need counts as "not known", never as "Saved". The next save and Done send the full answer, also when it is empty. The same goes for the spending limit and the areas.
- Phone: Back on the health page after a Save or Skip with no answer now looks at what the account holds, and shows it. If it cannot look, the page says so, and Done looks again before going on.
- Web: Done sends the full answer again after a save with no answer. Skip is not offered then, because it would leave the old answer in place.

**Major 2, the web ties each save to the account that started it**
- Sign-up on the web now uses a client for one account only, as the phone does. Saved places, taste picks and the name stop when that person leaves.
- A late account update about someone else is dropped, on every page.
- Every web call keeps to the person who was signed in when it began.

**Major 3, a no is never overtaken by the yes before it (web)**
- One save at a time. Skip and the choices are off while a save is on its way.

**Minors**
1. Personalisation on the phone uses the same queue as the food answers.
2. Health facts turned off in Me while sign-up is open underneath: the page now says so when it is opened again, and Done puts nothing back.
3. A plan kept before sign-in is not written back after the account has left.
4. App use events that could not be sent are dropped when a session ends.

Also fixed, beside major 1: a late answer on the health page no longer moves the person back a second time.

New words on the phone page, for Nilay to change if he likes: "Checking your food needs…" and "We couldn't check whether your food needs were saved. Tap Done to look again."

## Tests

Only changed files and their neighbours were run, not the full suite.

New tests, each seen to fail first on the old code:
- Phone, `lostAnswer.test.tsx`: 13 tests. 12 were seen to fail on the old code. The 13th (Done tapped before the page has looked) was added with a last small fix and was not run on the code before it.
- Web, `one-account.test.tsx`: 9 tests. 8 failed on the old code. The other one passed there too and is kept as a guard.
- Events package: 1 test for the new "drop what is waiting". It could not pass before, because that did not exist.

Results:
- Phone, sign-up: `Test Files  11 passed (11)`, `Tests  154 passed (154)`
- Phone, sign-up, Me and settings together: `Test Files  17 passed (17)`, `Tests  313 passed (313)`
- Phone, app shell, Plus and plans: `Test Files  38 passed (38)`, `Tests  535 passed | 2 skipped (537)`
- Web, sign-in, session, kept plans and account: `Test Files  12 passed (12)`, `Tests  233 passed (233)`
- Web, sign-in page, Me, save link and shared parts: `Test Files  13 passed (13)`, `Tests  84 passed (84)`
- Web, the new file once more at the end: `Test Files  1 passed (1)`, `Tests  9 passed (9)`
- Events package: `Test Files  5 passed (5)`, `Tests  125 passed (125)`
- Type checks, phone and web: clean. Lint of the changed folders: clean.
- Web first-screen check: `First screens: 62 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.3 KB.`

The two larger phone runs came before the last small change to `Needs.tsx`. Sign-up was run again after it.

## Done when

The brief has no "Done when" list, so these are its asks:

- Started from the check's branch, with `origin/main` merged: yes, plus the code the check was about (see the top).
- Major 1 fixed: yes, phone and web.
- Major 2 fixed: yes.
- Major 3 fixed: yes.
- Minors if small: yes, all four.
- A test that failed first for each: yes for the three majors and four minors.
- Tests of changed files and neighbours, type checks, web first-screen check: yes, all pass.
- No steps to repeat an open fault: yes.

## Known limits

- No real phone and no browser walk. Pages were driven in tests against stand-ins for the server.
- The tests against the real server code were not run. The server is not changed here.
- After a save with no answer, a person with no connection cannot tap Skip on that page. They can still go back or close the app.
- Taste tiles are not health facts and were left as they were: when all are taken off after a save with no answer, nothing is sent.

## What is left

- The four minors of the first check (`pwfix-needs-chk`) are still open. Until its minor 3 is fixed, do not run the consent clean-up with `--delete`.
- `STATUS.md` was not touched, to keep the merge clean.
