# pxnight-rev: first review of the night-of fixes

Status: finished

Effort: high, as the brief set it. The model is the one the brief named; it is left out here because the repository keeps AI names out.

## Result

`.review/pxnight-r1.md`. Tests: pass. Blockers 0, majors 3, minors 7.

- From this branch: 0 blockers, 0 majors, 5 minors. It is ready to land.
- Already on `main`: 3 majors and 2 minors. None of them holds this branch back, but they need their own work soon:
  1. Signing out does not clear the trusted contact, the night card or the "Home safe?" alerts from the phone.
  2. "I'm home" can hang for good, and "Try again now" then sends nothing.
  3. Rare: a slow message from one person can go out as the next person who signs in.

## What changed

Report only: `.review/pxnight-r1.md` and this file. No code was changed. The local merge was not pushed.

## Tests run

All on a local merge of `ac2face67` with `origin/main` `d826d8c9c`.

- Night and party screens: `Test Files  13 passed (13)`, `Tests  236 passed (236)`
- Whole `apps/mobile` suite, in two halves: `Tests  826 passed (826)` and `Tests  1107 passed | 2 skipped (1109)`
- Night, album and guest routes with the database: `Test Files  6 passed (6)`, `Tests  93 passed (93)`
- Type check and lint of `apps/mobile`: clean, `6 successful, 6 total`

## Done when

- Read the pxnight hand-over and the task it names (`.review/pfp6-r1.md`): yes.
- Reviewed the branch merged locally with `origin/main`, merge not pushed: yes.
- Trusted contacts, night cards, location and sign-out tested hardest: yes. Each finding says if it was tried or read from the code.
- Diff tests, with the database, and type checks: yes.
- No steps to abuse anything: yes.
- Report only, with the counts and "Tests: pass" at the top: yes.

## Known limits

- Nothing was tried on a real phone. The report lists what only a phone can show.
- `main` moved to `2331776c4` during the review. A trial merge is clean, but it was not tested.
- The local database left out the services these tests do not use.

## What is left

- Land the branch, then decide who takes majors 1 to 3. Finding 9 must go with major 1: clearing the phone at sign-out would otherwise delete an unsent "I'm home" with no word to the person.
- This branch's name was assigned and starts with a vendor name, which `CLAUDE.md` does not allow. It was kept, because the brief allows only the assigned branch. Rename it when landing.
