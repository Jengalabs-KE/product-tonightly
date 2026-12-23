# pwfix-needs: "Three quick taps" in sign-up, phone app

Status: finished

Ran as: the model and effort set in the brief. The model is not named here, because no AI vendor or tool may be named in a file.

## What changed

**Major A.** Privacy fault, details held back. Found and fixed. The walk's own details were never seen, so please have the walker confirm privately that it is the same fault.

**Major B.** The spending limit and "Can't travel to" now go to the account at Done.
- Me has a new row, "Spending and travel" (also in Settings), to see and change both.
- They are saved for a person who says no to food needs too. The server used to refuse that and ignored both answers without the food yes. Now it needs that yes only for the other fields: allergies, diet, faith, birth date, usual spend and start areas.
- Plans and Tilly's search now count both limits with or without the food yes.
- The area choices are now the nine launch areas. "CBD at night" and "Ruaka" are gone: the server has no "at night" rule and no Ruaka area, so neither could be kept truthfully. "CBD" is offered instead.
- Opened again after a close half-way, the page shows what the account holds.
- Skip is hidden once a limit is picked, as it already was once a food need is ticked.

**Minor 3.** After the yes, each food need is saved as it is tapped. "Saved" shows only when the account has it. A change that did not save says so, and Done tries again.

No migration. Server and app belong together: land the server part first or with the app.

## For Nilay

1. Turning health facts off still clears the whole record, so the spending limit and areas go too. That was the server's tested rule and it was kept. The two "turn off" sheets now say it. Keeping the two limits instead is a small change, if wanted.
2. The privacy notice names the budget cap as a plan answer only. It needs a line for a limit and areas kept on the account (`docs/legal/01-privacy-notice.md`, `docs/legal/08-record-of-processing.md`). Not changed here: wording for the advocate.
3. Prototype v3 shows three area choices; the page now shows nine.

## Tests

Each fix had a test that failed first: 11 on the phone, 1 on the server.

- Phone (onboarding, me, settings, plus, phoneKeys): `Test Files 17 passed (17)`, `Tests 323 passed (323)`
- Phone against the real server code and a local database (`api.integration.test.ts`): `Tests 3 passed (3)`
- Server, on a local database (plan rules, plan list, pitches, guests, people, consent races, no-leak, limits): `Test Files 18 passed (18)`, `Tests 250 passed (250)`
- Contracts: `Test Files 26 passed (26)`, `Tests 359 passed (359)`
- Type checks of phone, server and contracts: clean. Lint of the changed files: clean.
- By mistake one command ran the phone app's whole suite once: `Tests 2178 passed | 2 skipped (2180)`.
- Snapshots updated for Me, Settings, Plus (it draws Me) and Three quick taps. Only the new row, the area chips and one new line changed.

Walked in the web build with the real server code and a local database: two made-up people one after the other on one phone, the second saying no to food needs. The account held what each page showed. After sign-out nothing of the first person was left on the phone.

## Done when

- Major B saved to the account, seen and changed in Me: yes.
- Major A looked for as two people and as a person who says no, found, fixed: yes. Same fault as the walk's: not confirmed.
- Minor 3: yes.
- A test that failed first for each: yes.
- Tests of changed files and neighbours, type checks: yes.
- No steps to repeat an open fault in the repository: none in this file or the commit messages.

## Known limits

- A web build stood in for the phone. No real phone was used.
- Limits picked in an older build stay on that phone and are not sent. The person sets them again in Me.
- `apps/api/src/modules/consents/test/switch.test.ts` is not picked up by the server's test settings, so it did not run. The code it tests was not changed.
- `pnpm db:start` fails on a fresh Docker, because its check for a missing network misreads the answer. Making the network by hand first works. Not changed here.

## What is left

- Points 1 to 3 above.
- `STATUS.md` was not touched, to keep the merge clean.
