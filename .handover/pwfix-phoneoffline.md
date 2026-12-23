# pwfix-phoneoffline

Status: finished
Model and effort: sonnet, medium
Branch: claude/pwfix-phoneoffline-n84jbx, from origin/oracle/stack-1224d

## What changed (apps/mobile)

- M1: `LoadError` (Today, Explore, search, and also place, event, thing, menu and trending) says
  "You're offline. We can't reach the internet. Try again." only when the phone is offline, else
  "We can't load this right now. Try again." No line about a vote. The kit's words are unchanged.
- M2: Save from a link says "The search didn't work." with "Try again". "No match" only when the search ran.
- M3: the link, the search words and the picked place are kept on the phone for 30 minutes at "Sign in"
  (`features/explore/saveLink/kept.ts`), and the app comes back to Save from a link after sign-in, or after
  sign-up for a new account. The new key is on the sign-out list (`shell/phoneKeys.ts`).
- M4: when plans could not load, the Plans tab shows the error, "Try again" and any plan kept on this phone.
  It never says there is nothing on.

## Tests

Each new test failed before the fix: `Tests  5 failed | 46 passed (51)`.

After the fix, mobile tests for the changed folders and their neighbours (explore, saveLink, explore v3, plan,
search, onboarding, place, event, thing, tonight, shell):

    Test Files  90 passed (90)
          Tests  1125 passed | 2 skipped (1127)

Two more tests (new account comes back; old kept link ignored) are in that count and were written after the fix.
`npm run typecheck` and `npx eslint .` in apps/mobile: no errors. The full suite, database tests and CI were not run.

## Done when

- M1 offline words only when offline, no vote line: done.
- M2 save-link says the search did not work: done.
- M3 link and picked place survive sign-in: done.
- M4 Plans tab never says nothing on when plans could not load: done.
- A test that failed first for each: done.
- Tests of changed files and neighbours, type checks: done.

## Known limits

- Not walked in a browser or on a real phone. The order "go to Today, then open Save from a link" is only proved
  against the test router.
- If the app is closed during sign-in and the person signs in within 30 minutes, they land on Save from a link.
- After the search fails there is no automatic retry when the connection returns; the person taps "Try again".

## Left

- Nothing in this task. The other pwalk9 faults (M5 to M8, the minors) were not part of it.
