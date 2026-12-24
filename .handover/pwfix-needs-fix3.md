# pwfix-needs-fix3

Status: finished

Model: sonnet. Effort: medium (as the brief set them).

## What changed
Started from `claude/pwfix-needs-fix2-go7hz8`. `origin/main` was already inside it, so the merge changed nothing.
Phone only, two files plus their test:
- `screens/FoodConsent.tsx`: however the health page closes (its Back, the phone's own back, a swipe), the tapped need is let go. The needs page then looks at the account. A late answer to Save does not move the person a second time.
- `screens/Needs.tsx`: when Done stops to show what the account holds, it now says: "We looked at your account. Check your food needs, then tap Done again."
- `__tests__/lostAnswer.test.tsx`: two new tests for the phone's own back, and one added check for the Done message.

## Tests
Before the fix, `lostAnswer.test.tsx`, the three new checks failed: `Test Files  1 failed (1)`, `Tests  3 failed | 12 passed (15)`
After the fix, all phone sign-up tests (`src/features/onboarding`):
`Test Files  11 passed (11)`
`Tests  156 passed (156)`
Phone type check: clean. Lint of `src/features/onboarding`: clean.
The full suite was not run, as the brief says. Shared packages were built first so the tests could load.

## Done when
- Health page tidies up however it is closed: done.
- Done never stops without a message: done for the one place it stopped after looking at the account.
- A test that failed first for each: done.
- Tests of changed files and neighbours, type check: done.
- Change kept to a few lines: done.

## Known limits
- No real phone was used. The phone's own back is stood in for by closing the page from outside, with nothing on it pressed.
- The new message is new wording. Nilay may want to change it.

## What is left
- The new minor of the third check (`save.ts`: a food need taken off elsewhere while the page is open can be put back by Done). Not in this brief.
- The four open minors of the first check. Until its minor 3 is fixed, do not run the consent clean-up with `--delete`.
