# pwfix-phonedata: Interests and the delete page, phone app

Status: finished

Ran as: the model and effort set in the brief. The model is not named here, because no AI vendor or tool may be named in a file.

## What changed

Merged first, with no clashes: `claude/pwfix-chk-k-dj5050` and `claude/pwfix-needs-fix3-7vi1mg`.

**Major D.** Interests now reads the tastes from the account.
- New route `GET /me/taste`. It gives a person their own picks, or "none kept".
- A save sends the tastes only when they differ from what the account holds. Saving something else leaves them alone.
- If the account cannot be read, the page says so and has no Save, so nothing can be written over.
- After a no to personal picks the account holds none. The page then shows the picks kept on this phone, and Save sends them.

**Major E.** When "Keep my account" is refused because the session ended, the page now says: "You were signed out. Your account is still set to be deleted on (day). Sign in to keep it." The Sign in button is below it. A person who chose to sign out does not see this.

**Major F.** Privacy fault, details held back. Found and fixed. The walk's own details were never seen, so please have the walker confirm privately that it is the same fault.

No migration. The app needs the new route: land the server part first or with the app. Against an older server, Interests shows an error with Try again.

## Tests

Each fix had a test that failed first: 9 on the phone, 2 on the server. The one exception is a wording change on the delete page, whose test was written with it.

- Phone (settings, me, onboarding, plus, shell): `Test Files 44 passed (44)`, `Tests 691 passed (691)`
- Phone again after a last small change (settings, me screens and pictures): `Test Files 5 passed (5)`, `Tests 117 passed (117)`
- Server on a local database (privacy, people, sign-in security, two consent files): `Test Files 5 passed (5)`, `Tests 80 passed (80)`
- Contracts (`contracts.test.ts`): `Test Files 1 passed (1)`, `Tests 10 passed (10)`
- Ranking (`taste.test.ts`): `Test Files 1 passed (1)`, `Tests 5 passed (5)`
- Type checks of phone, server, contracts and ranking: clean. Lint of the changed files: clean.

The full suite was not run.

## Done when

- D, tastes read from the account and only changes sent: yes.
- E, a failed "Keep my account" says the account is still set to be deleted: yes.
- F looked for, found and fixed: yes. Same fault as the walk's: not confirmed.
- A test that failed first for each: yes.
- Tests of changed files and neighbours, type checks: yes.
- No steps to abuse an open fault in the repository: yes.

## Known limits

- Not walked in a browser or on a real phone.
- Areas and usual spend are still kept on the phone only. The page says so.
- "Saved." still shows to a person who said no to personal picks, though the account keeps none (minor 10 of the walk).
- After an app restart with an ended session, the delete page tells the person only if the phone already knew the deletion date.

## What is left

- The walker's private check of F.
- Majors A, B and C and the minors of the walk are outside this task.
- `STATUS.md` was not touched, to keep the merge clean.
