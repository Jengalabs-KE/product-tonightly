# Check pxrefresh-chk2: a lost sign-in renewal, after the fix

Round: 2
Blockers: 0
Majors: 0
Minors: 0
Tests: pass

Checked: `oracle/pxrefresh-fix1-a1` at `0f01b7b15`, merged locally with `origin/main` at `232fbb6a3`. Not pushed. Both were still the newest when this check ended.
Reviewer: a session that did not write the code. Report only, nothing fixed. Made-up data only.

**Ready to land**, once the database step has its new number.

## The earlier findings (`.review/pxrefresh-r1.md`)

| Finding | State | How it was checked |
|---|---|---|
| 1, major: after a lost answer, one holder could stay in while the other was signed out | **Closed** | An old key that was answered twice and comes back after a further renewal ends the session for everyone, with the reason `reuse` and an audit record. Own tests: straight away, 11 seconds and 20 days later; from the same device, another device and no device; tester codes on and off. |
| 2, minor: for 10 seconds the old key worked although the new one was already used | **Closed** | It is refused (409), as on main, and the session goes on. Own tests on six kinds of address, tester codes on and off. |
| 3, minor: the hand-over said too much for a public repository | **Closed** | `.handover/pxrefresh.md` keeps the trade-off in one plain sentence, and the wrong claim is gone. |

The new tests do guard the fixes. With fix 1 taken out, 3 of them fail. With fix 2 taken out, 1 fails. With the "answer arrived" check taken out of `app.ts`, 3 fail.

## New findings

None: no blocker, major or minor.

## Sign-in as a whole

- A phone that lost the answer stays signed in, also through the phone's own code against the real API.
- After an answer was sent twice, each of these ended everything, for the old and the new key: sign out, sign out everywhere, ending the device from the list, cancelling a tester's code.
- Eight renewals at the same moment, 10 rounds: always one and the same new key. Signing out at the same moment as renewals, 10 rounds: nothing worked afterwards.
- The database holds hashes and a salt only. Signed-in people and visitors cannot read the new columns.
- An old key from two renewals back that was answered only once is refused but does not end the session. Main does the same, and the hand-over says so.

## The merge

- One clash, in `apps/api/src/app.ts`, as the hand-over says. Kept both: main's body limits and `venueOutlet`, then `app.use("*", markRotationSeen(deps));`, before every route.
- That order is right. `venueOutlet` works on the answer after the route has run, so the "answer arrived" check still sees every call. Tried with tester codes on.

## Database step

`20261224020800_pxrefresh_01_lost_answer.sql`

- **Nothing depends on its number.** No code, test or script names it. Only two hand-over notes do (`.handover/pxrefresh.md`, `.handover/pxrefresh-fix1.md`).
- Built from empty twice, once with the old number and once as the last step (`20261224070000`, for the trial only). The two schemas are the same, apart from one build time that another step writes into a view.
- It also applies on main's database with 200 made-up sign-ins in it: all kept, all with the safe defaults, a few milliseconds.
- **For landing:** it needs a number after `20261224060300`. Other pushed branches already use `20261224060400`, `060500`, `060600` and `070000` (twice), so pick one that is free then. No other pushed branch has a new step that touches `api_sessions`.
- It must run before the new API starts.

## Tests run

All on the merge, on a local database stack. Each database run had its own copy.

API, the whole suite, in four parts:
- `Test Files  40 passed (40)`, `Tests  564 passed | 1 expected fail (565)`
- `Test Files  40 passed (40)`, `Tests  466 passed | 5 expected fail (471)`
- `Test Files  40 passed (40)`, `Tests  627 passed | 4 expected fail (631)`
- `Test Files  40 passed (40)`, `Tests  557 passed (557)`

Sign-in files again on their own:
- lost answer, sign-in, main's new `link-crowd`: `Test Files  3 passed (3)`, `Tests  64 passed (64)`
- tester codes, security-t9, seed sign-in, store review, route table, venue guard: `Test Files  6 passed (6)`, `Tests  179 passed (179)`

`tester-codes.test.ts` passes here, so its three failures on the server came from the busy port, as the hand-over says.

| API module | Files | Tests |
|---|---|---|
| ask | `16 passed (16)` | `125 passed (125)` |
| takes | `11 passed (11)` | `143 passed (143)` |
| seen | `2 passed (2)` | `20 passed (20)` |
| whatsapp | `10 passed (10)` | `88 passed (88)` |
| whatsapp offline, with the real SQL | `5 passed (5)` | `37 passed (37)` |
| advisory | `3 passed (3)` | `39 passed (39)` |
| consents | `1 passed (1)` | `31 passed (31)` |
| editorial | `1 passed (1)` | `6 passed (6)` |
| freshness | `2 passed (2)` | `20 passed (20)` |

Other packages and the database:
- database tests, all: `Files=73, Tests=5807`, `Result: PASS`
- contracts: `Test Files  27 passed (27)`, `Tests  362 passed (362)`
- phone `src/shell`: `Test Files  25 passed (25)`, `Tests  341 passed (341)`
- phone, the 12 other files that use the changed `fakeApi.ts`: `Test Files  12 passed (12)`, `Tests  241 passed (241)`
- phone against the real API: `Test Files  2 passed (2)`, `Tests  7 passed (7)`. A first try failed because this check gave it the wrong database name; with the project's own name it passes.
- web, sign-in and session files: `Test Files  6 passed (6)`, `Tests  85 passed (85)`
- type checks: API, phone and contracts, exit 0
- lint: the API's `app.ts`, `modules/auth` and `test/auth`, the phone's `src/shell`, contracts, exit 0
- own checks (not kept): `Test Files  1 passed (1)`, `Tests  7 passed (7)`

Not run: the rest of the phone and web tests (their code did not change, only one comment in the phone's `session.ts`), the web type check, the browser tests, a real phone.
