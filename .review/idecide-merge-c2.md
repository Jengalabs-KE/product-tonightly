Round: 2 (check of the merge fix)
Findings: 3
Blockers: 0
Majors: 0
Minors: 3
Tests: pass

Checked: `origin/oracle/idecide-suggest` at `3de5bb769`. That is the fix (`824d418ad`) with `main` at `936f6ee3e` merged in.
First check: `.review/idecide-merge.md` on the branch of `idecide-merge-chk`. Made-up data only. Nothing was fixed.
"Tried" means a throwaway test on this code, not kept in the repo.

**Ready to land.** Both majors and minor 2 are closed. The fix broke nothing found here, and the merge lost nothing. One thing to do at landing: `main` has moved again and `STATUS.md` conflicts (see the end).

## The questions asked

| Question | Answer |
|---|---|
| Major 1: words typed by someone who signs in from another tab | **Closed.** Send and "Save the change" now look for a sign-in at the tap. Nothing is sent, nobody is added, and a held guest's words stay as they were (tried). |
| Major 2: the other person's words after "That's not me" | **Closed.** The words and Delete are gone while the plan is asking and once it is on, and stay gone after the page's 15-second refresh (tried). |
| Minor 2: Delete goes missing when a sign-in is noticed with a form open | **Closed.** Delete is there, Edit is not, and Delete works (tried). |
| Do the new tests guard the fix? | **Yes.** With each fixed line put back as it was, one at a time, the test for it fails. |
| Did the fix break anything? | **Nothing found.** Someone not signed in can still type, send, edit and delete (tried). |
| Did the last merge of `main` lose anything? | **No.** See below. |

## The merge of `main`

- Every line that `main` added since the last merge is there, in all 74 files it changed, except two. Those two were rewritten to hold both sides: the `IDecideView` line in `IDecideGuest.tsx` and the `iDecide` line in `signedIn.ts`.
- Every line this branch added is there, in all 133 files.
- No line that either side had deleted came back. No conflict marks are left.
- The conflicts were in five files: `STATUS.md`, `GuestApp.tsx`, `IDecideGuest.tsx`, `signedIn.ts` and `guest-signed-in-page.test.tsx`. All five were settled correctly. `IDecideGuest.tsx` is the same as in the fix.
- `main` added no database step, so this branch's step is still the last one.

## Minors

1. [minor, tried, new] `apps/web/app/(guest)/_components/guest/IDecideGuest.tsx:239`. **"Your suggestion is in." can stay on the page after "That's not me".**
   - It happens when the guest sends a suggestion, someone signs in from another tab, taps Send, and then says "That's not me". The other person's words are hidden, but this line stays and reads as if the suggestion were theirs.
   - It gives away only that a suggestion was made. `main` does the same for a picked suggestion.
   - Smallest fix: clear the notice on "That's not me".
2. [minor, carried over, read] `apps/api/src/modules/plans/guest-place.ts`. **"That's me" still deletes what the guest typed, and nobody is told.** This is minor 1 of the first check. It was not part of this fix.
3. [minor, carried over, read] `apps/api/src/modules/guests/routes.ts`. **The guest routes still cannot tell that someone is signed in.** This is minor 3 of the first check. The screen is the only guard, and it now holds.

## At landing: `main` has moved again

During this check `main` went from `936f6ee3e` to `f8f6376d2` (`pxmainred`, `pf35fm`, `pxstale2`).

- A trial merge conflicts in `STATUS.md` only. `GuestApp.tsx` merges by itself.
- The tests below did not run on that merge.
- The first-screen check has little room left: the biggest page, `/me`, is 299.2 KB of 300. It was 298.9 KB at the first check. Run that check again after the merge.
- The merge left two extra blank lines in `STATUS.md`, under the `pxguestself` entry.

## Tests

On `3de5bb769`. The database was a local one, built from all 140 steps.

| What | Result |
|---|---|
| Web, whole suite | `Test Files  151 passed (151)`, `Tests  2426 passed (2426)` |
| Web first-screen check, on its own fresh build | `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.2 KB.` |
| Type checks: contracts, web, API, notify, admin | clean |
| Contracts, whole package | `Test Files  25 passed (25)`, `Tests  354 passed (354)` |
| API, every test file that mentions plans or guests, part 1 of 3 | `Test Files  29 passed (29)`, `Tests  465 passed (465)` |
| API, part 2 of 3 | `Test Files  28 passed (28)`, `Tests  382 passed (382)` |
| API, part 3 of 3 | `Test Files  28 passed (28)`, `Tests  466 passed (466)` |
| Admin, the moderation page | `Test Files  1 passed (1)`, `Tests  4 passed (4)` |
| Lint: the web guest pages, plan pages and sign-in | clean |
| Throwaway page checks | `Tests  7 passed (7)` |
| The fix's own test file, as it is | `Tests  19 passed (19)` |
| The same file with major 1's line put back | `Tests  2 failed \| 17 passed (19)` |
| The same file with major 2's line put back | `Tests  1 failed \| 18 passed (19)` |
| The same file with minor 2's line put back | `Tests  1 failed \| 18 passed (19)` |

The first try at the web tests, the web type check and the first-screen check failed because the shared packages had not been built in the fresh copy. After building them, everything passed. No code was changed for that.

Not run: the rest of the API suite, the phone app's tests, the notify tests, the database's own tests, a walk in a real browser.
