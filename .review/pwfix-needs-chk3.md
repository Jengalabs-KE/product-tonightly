# pwfix-needs, fourth and last check: does any privacy fault remain in sign-up?

Blockers: 0
Majors: 1 (phone)
Minors: 1 new, and the 4 of the first check are still open
Tests: pass

Verdict: not clean yet. Majors 2 and 3 are closed. Major 1 is closed on the web, and on the phone except for one way of leaving the health page. The fix is a few lines in one file.

Checked: `claude/pwfix-needs-fix2-go7hz8` at `be27d1fbc`. Current `origin/main` (`232fbb6a3`) is already inside it, so the local merge changed nothing.
Report only, no code changed. Made-up people only. The repository is public, so this says what is wrong and where to fix it, not how to bring it about.

## The three majors of the second check

| Major | Phone | Web |
|---|---|---|
| 1. A save whose answer got lost is treated as one that never happened | **Not fully closed**, see below | Closed |
| 2. Work begun for one person finishes for the next | Closed before, still closed | Closed, also when the next person signs in straight over the first |
| 3. A no is overtaken by the yes before it | Closed, personalisation too | Closed |

The four new minors of that check are closed as they were written. Minor 2 leaves a smaller case, listed below.

## Major

**1. The health page tidies up only when it is left by its own Back button.** Phone only.
The phone's own back action also closes that page, and nothing handles it. After a Save with no answer, the account may then hold a food need that the needs page shows as not ticked, with no word about it. Done then does not go on and does not say why.
Why it is major: this is a health or faith fact that the account holds and the page does not show. It needs a bad connection, as before, but this way back is an everyday one. It is the part of the old major 1 that asked for a check after Back.
What still works: nothing reaches another person. The person did tick the box and tap Save. Asking for a food need again and then tapping Skip clears it. If nothing reached the server, sign-up goes on as it should.
Fix: do the same tidying however the page closes, not only in its own Back button. Then the needs page looks at the account, as it already does. Also, Done should never stop without a message.
Where: `apps/mobile/src/features/onboarding/screens/FoodConsent.tsx:69-74`; `screens/Needs.tsx:54` and `:110-114`; `save.ts:139`.
The missing handling is older. The Done that stops without a word is new with this fix.

## Minors

1. **A single food need taken off elsewhere while the needs page is still open can be put back by Done.** New with this fix. The page shows the need as ticked and says the last change is not saved, so the person can see it. Nobody was found to reach this in normal use: finishing sign-up clears the page's answers. Turning health facts off altogether is handled well. Fix: when the account changed and the person changed nothing here, show what the account holds. `apps/mobile/src/features/onboarding/save.ts:144`.

Still open from the first check: its four minors. Until its minor 3 is fixed, do not run the consent clean-up with `--delete`.

## Tests

On the branch with `origin/main` in it:

- Phone, sign-up, Me and settings: `Test Files  17 passed (17)`, `Tests  314 passed (314)`
- Phone, app shell, Plus and plans: `Test Files  38 passed (38)`, `Tests  535 passed | 2 skipped (537)`
- Web, every test file that uses the session, sign-in or what the browser keeps: `Test Files  42 passed (42)`, `Tests  472 passed (472)`
- Events package: `Test Files  5 passed (5)`, `Tests  125 passed (125)`
- Type checks of phone, web and events package: clean. Lint of the phone sign-up and web session folders: clean.

A first run failed because the shared packages had not been built yet. After building them, everything above passed. No test was run again to get a pass.

My own extra checks, local only and not committed: 14 tests. 12 passed: 8 on the web, 4 on the phone. 2 failed, and each is a finding above.

## Not checked

- No real phone and no browser walk. Pages were driven in tests against stand-ins for the server. That the phone's own back action closes the health page was read from the code: the page opens as a normal closable page and nothing catches the action.
- The tests against the real server code were not run. The last fix does not change the server.
- The web first-screen check was not run again. The fix's own run passed.
