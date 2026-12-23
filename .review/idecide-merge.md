Round: 1 (one check of the merge)
Findings: 5
Blockers: 0
Majors: 2
Minors: 3
Tests: pass

Checked: `origin/oracle/idecide-suggest` at `e0a68ac4f`. It holds the guest suggestions (`5eb69eaac`), `main` at `90af6932a`, and `pxguestself` (`6253bcb95`).
Only how the two branches meet was checked, on the guest "I decide" screen and its API. Made-up data only. Nothing was fixed.
"Tried" means a throwaway test on the merged code, not kept in the repo. All repo tests pass because none covers typed words and a sign-in together.

**Not ready to land.** Two majors, both on the guest screen, both small. The API and the database hold.

## The questions asked

| Question | Answer |
|---|---|
| Does someone signed in suggest or edit nothing, from the screen? | **Not always (major 1).** When they are signed in as the page opens, yes: no box, no Edit. When they sign in from another tab with the box open, their words are sent as a guest's. |
| And through the guest routes? | **Only once the guest place is theirs.** After "That's me" the old token gets 401 for typing, deleting, suggesting and "my data". An account with no guest token gets 401. While the browser still holds a guest's token, the route takes the words whoever is signed in (minor 3). |
| Are typed words read only by those who may? | **On the API, yes. On the screen, no (major 2).** After "That's not me" the page still shows the other person's words. |
| Can they be deleted? | **Yes**, by the guest, signed in or not. Two catches: major 2 (the wrong person can too) and minor 2 (the button can go missing until a reload). |
| Is anything of either branch lost? | **No code.** Every line both branches and `main` added is there, except three that the merge rewrote to hold both sides. **One behaviour is:** typed words do not move with "That's me" (minor 1). |

## Majors

1. [major, tried] `apps/web/app/(guest)/_components/guest/IDecideGuest.tsx:267`. **Someone who signs in from another tab with "In your own words" open still sends their words as a guest.**
   - `pxguestself` made Find and Suggest look for a sign-in at the tap (`asGuest`, line 254). `say`, which came from the other branch, still uses plain `run`.
   - With no guest on this browser: pressing Send adds a nameless guest to the plan and saves the words under it. That guest takes a place on the plan, beside the person's own. This is what `pxguestself` round 1 called major 4, back for typed words.
   - With a guest on this browser: "Save the change" replaces that guest's words.
   - Smallest fix: `say` uses `asGuest`, as `suggest` does. `deleteWords` should stay on `run`.

2. [major, tried] `apps/web/app/(guest)/_lib/guest/signedIn.ts:38`. **After "That's not me", the page still shows the other person's typed words, as "Your suggestion", with a Delete button that works.**
   - `asStranger` clears that guest's answer, names, votes and picked suggestion. It does not know `iDecide.words`, which the other branch added.
   - Tried while the plan is asking and after "It's on": the words stay on the page both times. Pressing Delete while asking sends the delete, and the guest's words are gone for good.
   - The page promises that nothing of that guest's is shown or used. A picked suggestion is hidden correctly.
   - Smallest fix: in `asStranger`, set `words.mine` to null when the card has `words`.

Both fixes, and minor 2, were tried together on a scratch copy: three lines. All 10 throwaway page checks then passed, together with the repo's own two test files for this screen: `Tests  62 passed (62)`, the 10 included. Before the fix, 6 of the 10 failed. The scratch change was thrown away.

## Minors

1. [minor, tried] `apps/api/src/modules/plans/guest-place.ts:98`. **"That's me" deletes what the guest typed, and nobody is told.**
   - A picked suggestion moves to the account and the organiser keeps it. Typed words go with the guest's row, on every way of saying "That's me" (Yes, No, or only moving the place). The organiser's list goes from one to none.
   - The person cannot type it again, because an account cannot suggest yet.
   - Minor because it fails on the private side: nothing is left behind and nobody new can read it. The page's list of what moves does not promise suggestions.
   - Smallest fix: one sentence before the tap, "What you typed for the organiser is deleted". Moving the words needs a change to the table, which only knows guests. The comment at line 61 ("Every table with a guest's own rows is here") is no longer true.

2. [minor, tried] `IDecideGuest.tsx:118`. **Delete goes missing when the sign-in is noticed with a form open.** The button shows only while the form is closed, and the form cannot be closed any more. A reload brings it back. Fixing major 1 alone makes this easier to reach. Smallest fix: show the button also when `asYou` is set.

3. [minor, tried] `apps/api/src/modules/guests/routes.ts` (`sayGuestWords`), and the site's route `guest-api/[code]/[action]`. **The routes cannot tell that someone is signed in.** The site's server only sees the guest's cookie, because the sign-in is kept in the page's storage. A call with both an account's sign-in and the guest's token was accepted (200). `suggest` uses the same check, so this is not new with the merge, and it takes a hand-made call. It does mean the screen is the only guard, which is why major 1 matters. Possible fix: the API refuses a guest suggestion that also carries an account's sign-in. That alone does not cover the site's route, which passes no sign-in on.

## What holds

Tried on the real API and database:

| Case | Result |
|---|---|
| The join asks "is that you?" and has no answer yet | Words untouched |
| "Not me": the person joins as themself | The guest's words stay, under the guest's name, and the guest can still delete them |
| That new member reads the plan, or asks for the organiser's list | The words are not in the plan. The list answers 403 |
| Someone with the link alone | Sees no words |
| The join is refused | Words untouched |
| "That's me" by someone who is a member already | The same as for a new member |

Tried on the page, signed in when it opens: no box, no Edit, no "Suggest something else", and Delete works.

Read: the picked and the typed suggestion still replace each other. "Suggest something else instead" shows for both kinds. The database step `20261224000200` comes after `main`'s last one.

## Not counted

- Someone signed in who has not yet said whose place it is sees the guest's words and can delete them. When the plan is over or called off, the page never asks. This is meant: it may be their own, and it is the only way to delete them. It is how the page treats a guest's other answers too.
- `/p/<code>/my-data` shows and deletes the guest's data for whoever holds the browser, signed in or not. That is how it works on `main`.

## At landing: `main` has moved

During this check `main` went from `90af6932a` to `936f6ee3e`. It now holds `pxguestself` itself, and two other changes (`pxsignedout`, `pf35e`).

- `idecide-suggest` now conflicts with `main` in three files: `STATUS.md`, `GuestApp.tsx` (one import) and `IDecideGuest.tsx`. In the two code files, this branch's side of each conflict already holds both branches' lines. `GuestApp.tsx` also has new lines from `pf35e` outside the conflict, so do not take the whole file from one side.
- The findings are the same on the new `main`: the `pxguestself` code there matches what was checked, and `signedIn.ts` is identical.
- The tests below did not run on the new `main`. Run the web and the API plans and guests tests again after that merge.

## Tests

On `e0a68ac4f`. The database was the repo's local one, built from all 140 steps.

| What | Result |
|---|---|
| Web, whole suite | `Test Files  150 passed (150)`, `Tests  2362 passed (2362)` |
| Web first-screen check, on its own fresh build | `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.9 KB.` |
| API, plans and guests, part 1 of 3 | `Test Files  17 passed (17)`, `Tests  209 passed \| 3 expected fail (212)` |
| API, plans and guests, part 2 of 3 | `Test Files  16 passed (16)`, `Tests  253 passed \| 3 expected fail (256)` |
| API, plans and guests, part 3 of 3 | `Test Files  16 passed (16)`, `Tests  257 passed \| 4 expected fail (261)` |
| Contracts, whole package | `Test Files  25 passed (25)`, `Tests  354 passed (354)` |
| Type checks: contracts, API, web | clean |
| Lint: the web guest pages, the API's plans and guests | clean |

The "expected fail" tests are marked so in the repo.
Not run: the rest of the API suite, the phone app's tests, the admin tests, the database's own tests, a walk in a real browser.
