# Review pxrefresh, round 1: a lost sign-in renewal no longer signs the phone out

Round: 1
Blockers: 0
Majors: 1
Minors: 2
Tests: fail (2 old tests, both fail the same on main without this branch; everything else passes)

Reviewed: branch `claude/pxrefresh-cache-key-reuse-8lh9i9` at `53c5b475b`, merged locally with `origin/main` at `ce15cfbc15dbe0c4f4889925a77819d54b07d83b`. No conflicts. The merge was not pushed. Both were still the newest when I finished.
Reviewer: a session that did not write this code. Report only, nothing fixed. Made-up data only.

**Not ready to land.** The main goal works: a phone that lost the answer stays signed in. Ending a sign-in still ends everything, and no key is stored. But an old key is treated more loosely than before in two cases that are not a lost answer (findings 1 and 2). Both fixes look small.

## The questions asked

| Question | Answer |
|---|---|
| Does a phone that lost a renewal answer stay signed in? | **Yes.** Tried through the phone's own session code against the real API, 1 second and 3 days later, with the app closed in between. Also tried in the API at 30 seconds, 1 hour and 20 days. |
| Is every other use of an old key as strict as before? | **No, two cases are looser.** See findings 1 and 2. A key from another device, or with no device, is refused exactly as on main. |
| Is any key stored? | **No.** I looked for 181 real test keys in all 329 tables and in 100 log lines: none found. |
| Do signing out and ending sessions still end everything? | **Yes.** See "Ending a sign-in". |
| Is the database step right? | **Yes.** See "Database step". |

## Findings

1. **[major] `apps/api/src/modules/auth/sessions.ts:137` After a lost answer, a copied sign-in can stay in while its owner is signed out.** On main, the owner's or the copy's late use of the old key ends the whole session, so both are out. On this branch, if a copy was used and the owner's phone comes back later, the owner is refused but the session stays open for the copy. Nothing is written to the audit record. I ran the same case on both: main ends the session with the reason `reuse`; the merge leaves it open.
   - It is rare. It needs a full copy of what the phone keeps, plus a lost answer. Main has a similar gap for a copied key that is still current.
   - It is major because this change opens the case, and the hand-over says it is caught ("What still catches them"). That is not true here, so the trade-off was judged on a wrong statement.
   - Fix: when a renewal's answer had to be sent again, keep the hash of the old key for longer. If that key comes back after a further renewal, end the session and record it. This costs an honest person nothing: that key is refused today as well. Add a test for it, and correct the hand-over. I did not try this fix.
2. **[minor] `apps/api/src/modules/auth/sessions.ts:139` For 10 seconds after every renewal, the old key works again even when the new one has already been used.** The answer clearly arrived, so this is not a lost answer. Main refuses it (409). The merge gives out the current key. It needs the same device ID and lasts 10 seconds, so the harm is small, but it breaks the rule "no other use is looser". Web tabs do not need it: they already wait and read the newer key.
   - Fix: allow a second try only while the new key is unused, inside the 10 seconds too. I tried it: one condition, and the branch's new tests and the sign-in tests still pass (`Tests  48 passed (48)`). No test covers this case today, so add one.
3. **[minor] `.handover/pxrefresh.md:24` The hand-over spells out what a copy needs and when it works.** This repository is public. Fix: keep the trade-off in one plain sentence in the version that lands. The earlier version stays in the branch's history. `CLAUDE.md` still calls the repository private; GitHub says it is public.

## Ending a sign-in

Each case was tried right after a renewal and again an hour later. The old key, the new key and the new access token were all refused every time.

- Sign out, with the older access token and with the newest one.
- Sign out everywhere.
- End this device from the list.
- Staff end a person's sessions.
- Account deletion asked for on another phone.
- Account suspended.
- A tester's code cancelled (tried once, a minute after the renewal).

Signing out at the same moment as three renewals, 25 rounds: nothing worked afterwards. Eight renewals at once, 10 rounds: always one and the same new key.

## How it holds up in other cases

- "The new key arrived" is noticed on every kind of page tried, 10 of 10, also on an address that does not exist, and also when a second API process took the call.
- A sign-in last renewed by the old API version, or after the API's secret changed, falls back to main's rule.
- A second try does not make the session longer.
- One difference that is fine: if an account is suspended and the same phone tries a lost answer meanwhile, main ends the session for good. Here it is refused, and works again if the suspension is lifted.
- The web apps need no change. They send the same device ID and keep the old key after a lost answer (read in the code). The web and phone sign-in code was not changed, only comments.

## Database step

`20261224020800_pxrefresh_01_lost_answer.sql`

- Its number is after main's last step (`20261224020600`), and no other pushed branch uses it. No other pushed branch has a new step that touches `api_sessions`.
- All 146 steps apply from an empty database.
- It also applies on main's database with 154 sessions in it: all kept, all with the safe defaults, a few milliseconds.
- Only the API's own database roles can read the new columns.
- It must run before the new API starts. The staging deploy script already does it in that order.

## What fails on main

`main` at `ce15cfbc1`, without this branch:

| Test | main | Merge |
|---|---|---|
| `apps/api/test/contract/plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off" | Fails, 2 of 2 runs | Fails, 3 of 3 runs |
| `apps/mobile/src/ui/__tests__/screens.test.tsx`, "Ask (answer)" picture in each theme | Fails, 1 of 1 run | Fails, 1 of 1 run |

Neither touches sign-in. Both need an owner.

## Tests run

On the merge, on a local database stack. Each run had its own database.

API, the whole suite, in four parts:
- `Test Files  38 passed (38)`, `Tests  499 passed | 1 expected fail (500)`
- `Test Files  37 passed (37)`, `Tests  396 passed | 5 expected fail (401)`
- `Test Files  1 failed | 36 passed (37)`, `Tests  1 failed | 515 passed | 4 expected fail (520)`
- `Test Files  37 passed (37)`, `Tests  523 passed (523)`

API modules, each with its own settings:

| Module | Files | Tests |
|---|---|---|
| ask | `16 passed (16)` | `124 passed (124)` |
| takes | `11 passed (11)` | `143 passed (143)` |
| seen | `2 passed (2)` | `20 passed (20)` |
| whatsapp | `10 passed (10)` | `82 passed (82)` |
| whatsapp offline, with the real SQL | `4 passed (4)` | `29 passed (29)` |
| advisory | `3 passed (3)` | `39 passed (39)` |
| consents | `1 passed (1)` | `31 passed (31)` |
| editorial | `1 passed (1)` | `6 passed (6)` |
| freshness | `2 passed (2)` | `20 passed (20)` |

Other packages and the database:
- contracts: `Test Files  26 passed (26)`, `Tests  357 passed (357)`
- phone, whole suite: `Test Files  1 failed | 134 passed (135)`, `Tests  1 failed | 2112 passed | 2 skipped (2115)`
- phone against the real API: `Test Files  2 passed (2)`, `Tests  7 passed (7)`
- web, sign-in and session files only: `Test Files  4 passed (4)`, `Tests  30 passed (30)`
- database tests, all: `Files=71, Tests=5693`, `Result: PASS`
- type checks: API, phone, contracts and web, exit 0
- lint: API, contracts and the phone's `src/shell`, exit 0
- the branch's new API test file against main's code: `Tests  11 failed | 8 passed (19)`, so it does catch the fault
- own checks (not kept): `Tests  14 passed (14)` on the merge and on main. They print what happens; findings 1 and 2 come from comparing the two.

Not run: the rest of the web tests (no web file changes), the browser tests, a real phone, and lint for the rest of the phone app.
