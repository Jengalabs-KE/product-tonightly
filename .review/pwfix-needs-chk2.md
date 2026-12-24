# pwfix-needs, second check: does any privacy fault remain in sign-up?

Blockers: 0
Majors: 3 (1 on the phone, 2 on the web)
Minors: 4 new, and the 4 of the first check are still open
Tests: pass

Verdict: the phone fault between two people is fixed. Sign-up is not clean yet: three other faults remain.

Checked: `claude/pwfix-needs-fix1-qbecl5` at `0559055ae`, which holds `oracle/stack-1224d`.
Report only, no code changed. Made-up people only. The repository is public, so this says what is wrong and where to fix it, not how to bring it about.

## The first check's held-back major

Its details were never seen, so nobody can say from here that this is the same fault. What was hunted for and found on the old code is one person's waiting answers going to the next person on the same phone. That is fixed: 9 of the fix's 10 tests fail on the old code, and all 10 pass now. My own 8 extra tests of it pass too.

## The questions

| Question | Phone app | Web |
|---|---|---|
| Two people in turn, one signs out first | Clean | **Fault**, major 2 |
| The next person signs in straight over the first | Clean | **Fault**, major 2 |
| Consent refused | Food: clean. Personalisation: minor 1 | **Fault**, major 3 |
| Consent taken back later | Food needs stay deleted. Minor 2 for what the page says, and for the limits | Not tried |
| App closed between steps | Clean, by reading: no food need or health yes is kept on the phone | Clean, by reading |
| Offline, or a failed save tried again | **Fault**, major 1 | **Fault**, major 1 |

## Majors

**1. A save whose answer got lost is treated as a save that never happened.** Phone and web.
The server may have saved the answer although the app saw an error. If the person then changes their mind, the app can decide there is nothing to send. The account then keeps a food need, a spending limit or an area that the person took off or backed out of. For a food need the phone page can also say "Saved, with your yes" while the account holds more than the page shows. This is health or faith information, so it counts as major, although it needs a bad connection.
Fix: after any failed save, treat what the account holds as unknown. Read it again, or always send the full answer at the next save and at Done. Back on the health page after a failed Save must also check what was saved.
Where: `apps/mobile/src/features/onboarding/screens/Needs.tsx:70` and `:100`, `screens/FoodConsent.tsx:47` and `:66`, `save.ts:96-98`; `apps/web/src/consumer/session/SignIn.tsx:241`.
On the phone, the rule that decides what counts as saved, and so what is sent again, came with this piece of work. The "Saved" line itself, the Back case and the web are older.

**2. The web has the fault that the phone fix closed.** Older than this work.
Work begun for one person can finish for the next person in the same browser: saved places, taste picks, and the account name shown.
Fix: tie each save to the account that started it, as `accountClient` now does on the phone, and drop a late account update that is about someone else.
Where: `apps/web/src/consumer/session/SignIn.tsx:180`, `:208`, `:218`; `session/SessionProvider.tsx:295`; `session/browserKept.ts:123`.

**3. On the web, a no to food needs can be overtaken by the yes before it.** Older than this work.
The page can end up showing the yes and sending the food need after the person said no. The server refuses the food need if the no reached it last, but not if the yes did.
Fix: turn Skip off while Save is working, or send the answers one at a time, as the phone now does.
Where: `apps/web/src/consumer/session/SignIn.tsx:230` and `:374`.

## Minors

1. **Personalisation on the phone has the same weakness as major 3.** It needs the taste page to be opened again while the first answer is still on its way. The food answers use the new queue; this answer does not. `screens/Taste.tsx:29`. Small, so fix it with major 3.
2. **Health facts turned off in Me while sign-up is still open underneath.** The sign-up page still says "Saved, with your yes", and Done puts the deleted spending limit back. No food need comes back. `screens/Needs.tsx:114`. Close to minor 2 of the first check.
3. **A plan kept before sign-in can come back after sign-out.** Only if the sign-out falls within the moment the phone's store is being read, so very unlikely. The saves got a guard for this; the plans did not. `phonePlans.ts:79`.
4. **App use events wait in memory and go out under whoever is signed in when they are sent.** They can say that a consent was given, but not what the food need is. Nothing arrives today, because the server has no address for them. Empty the queue when a session ends, before that address is added. `apps/mobile/src/shell/Shell.tsx:53`, `packages/analytics/src/client.ts`.

Still open from the first check: its four minors. Until its minor 3 is fixed, do not run the consent clean-up with `--delete`.

## Tests

On the branch as it is:

- Phone, sign-up and the plan page's age question: `Test Files  11 passed (11)`, `Tests  144 passed (144)`
- Phone, Me: `Test Files  4 passed (4)`, `Tests  153 passed (153)`
- Phone, settings and app shell: `Test Files  27 passed (27)`, `Tests  346 passed (346)`
- Web, sign-in and its neighbours: `Test Files  6 passed (6)`, `Tests  148 passed (148)`
- Type check of the phone app: clean.

One Me test ("Spending and travel shows what the account holds, and saves a change with no question about food") failed once, with several test runs going at the same time. It passed both times it was run again. It taps Save again before the page has finished the first save, so it is a weak test, not a fault in the app.

My own extra checks, local only and not committed: 20 tests. 8 passed (two people in turn on the phone, both ways). 12 failed, and each is a finding above: major 1 (four), major 2 (three), major 3 (one), minors 1 to 4 (one each).

## Not checked

- No real phone and no browser walk. Pages were driven in tests against stand-ins for the server.
- The tests against the real server code were not run. The server is not changed by the fix; its consent rules were read.
- The web's type check was not run: the fix does not change the web.
