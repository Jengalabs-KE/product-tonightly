# pwfix-chkn-fix1: the two majors and minor 1 from the check of the two phone repairs

Status: finished

Effort: medium. The model is the one the brief set; it is left out of this file because the session's rules keep model names out of the repository.

Base: `origin/claude/pwfix-chk-n-review-7yvsr3` (`b2938ab`). `origin/main` (`d81b4a0`) was already in it, so there was nothing to merge.

## What changed (phone app only)

**Major 1: a save with more than one step stays with the account that tapped it.** Every step goes through `accountClient`, as sign-up does.

- Allergies, diet and faith (`Privacy.tsx`), Interests and Name and profile (`Account.tsx`).
- Turning notifications on, from Notifications and from Permissions (`pushSwitch.ts`, `Notifications.tsx`, `Privacy.tsx`).
- The plan's own notification question (`plan/ui/NotifyAsk.tsx`). The review did not name it; it has the same two steps.

**Major 2: Notifications says On only when this phone was registered.**

- `registerPush` now says whether the phone was put on the list, and `turnOnPush` says "on", "no address" or "not listed".
- The page shows On only after "on". Otherwise it shows Off, the reason and Try again, with no switches.
- To know this, the page registers the phone each time it is shown, when the account has said yes and the phone already allows notifications. It never brings up the phone's own question by itself.

**Minor 1:** the server-backed test now expects `consent: false`.

**Test changes beside these**

- New: `settings/__tests__/oneAccountSaves.test.tsx` (10 tests).
- The shell's fake server had no route for adding or removing a phone, so every registration failed there. Added.
- One older test (`me/__tests__/screens.test.tsx`, "off then on brings WhatsApp back") expected On from a phone with no push address. Its phone now gives a made-up one.

## Tests

Failed first:

- New file, on the old code: `Tests  9 failed | 1 passed (10)`. The one that passed is the check that a registered phone still shows On.
- Minor 1, old expectation: `Tests  1 failed | 4 passed (5)`.

After the fix:

| What | Result |
| --- | --- |
| Phone on the real server code, local database | `Test Files  2 passed (2)`, `Tests  5 passed (5)` |
| Whole phone suite, run once | `Test Files  1 failed \| 160 passed (161)`, `Tests  1 failed \| 2443 passed \| 2 skipped (2446)` |
| After fixing that one older test: it, the settings tests, the plan's ask and the push sign-out tests | `Test Files  8 passed (8)`, `Tests  115 passed (115)` |
| Type check, phone | no errors |
| Lint, phone | no messages |

The whole suite was not run a second time. Only that one test file changed after it.

## Done when

- Major 1, as written: done, tested.
- Major 2, as written: done, tested.
- Minor 1: done, tested.
- A test that failed first for each: yes (above).
- Changed files and neighbours, the whole phone suite once, type check: done (above).

## Known limits

- Not walked on a real phone or in a browser.
- The plan's own notification question still says updates are on when the list does not take the phone. Only its account handling changed here.
- Multi-step saves outside Settings and that question were not looked through.
- Offline, or with no push setup in the build, Notifications now says Off. That is intended.

## What is left

- Minors 2 to 6 of the review. Minor 2 touches legal text, which needs Nilay's or the advocate's yes.
- The known limits above.
