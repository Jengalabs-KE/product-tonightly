Round: 1
Findings: 6
Blockers: 0
Majors: 1 (old, not from this branch; does not hold up the landing)
Minors: 5 (4 old, 1 in this branch's hand-over note)
Tests: fail (1 or 2 old WhatsApp tests, the same with and without this branch; everything else passes)

Checked: `whatsapp-join-headers-u10kri` at `8c244bdef`, merged locally with `origin/main` at `615c97d73`. No conflicts. Not pushed.
Most API runs were on the merge with `b162f8a29`. `main` moved to `615c97d73` during this check. That commit changes only the two UI packages, so the API files are the same. The WhatsApp suite, the guest-place tests, the web and phone tests and the type checks were run again on the newer merge.
Reviewer: a fresh session that did not write the code. Made-up data only.

**Ready to land.** A WhatsApp join works again, and the guest-is-also-a-member rules hold on web, app and WhatsApp. Without this branch, every new JOIN on `main` crashes.

## The questions asked

| Question | Answer |
|---|---|
| Does a WhatsApp join work? | **Yes.** By link code and by 6-letter code. A second JOIN changes nothing. |
| Do the rules of `4ea9f21b8` still hold? | **Yes**, on all three. See below. |
| Do the new tests catch the fault? | **Yes.** All 5 fail on `main` without the fix, with 7 other WhatsApp tests that broke at the same time. |
| Which `main` was merged? | `615c97d73` (and `b162f8a29` before it). |
| What still fails there? | Two old WhatsApp tests. The cause of both is now known: they are faults in the tests, not in the product. |

## The change

The server-side call from WhatsApp now hands over an empty web request in place of nothing. `joinPlan` is the only plan or vote handler that reads it, and it finds no guest token. No other code in the API builds such a call by hand. Nothing from the incoming WhatsApp request is passed on, so it cannot carry a guest token into a join.

## The rules, tried on the merge

| Where | Tried | Result |
|---|---|---|
| WhatsApp | JOIN with the same first name as a web guest | The guest's place is untouched |
| WhatsApp | JOIN with the same first name as a name the organiser added | The name is untouched |
| WhatsApp, then web | A guest place with a vote in a browser, JOIN on WhatsApp, a vote as a member | The browser asks whose place it is. "Not mine" keeps both. "Mine" leaves one person and one vote, the member's |
| App and WhatsApp | Both joins at the same moment, 6 times | One member each time, both calls succeed |
| WhatsApp | The organiser sends JOIN to their own plan | Not added again |
| WhatsApp | Someone the organiser took off, and a full plan | Refused, nobody added |
| WhatsApp | The organiser lets people in | One request, not counted as in |
| Web | Guest page and Plans tests | All pass |
| App | Plan tests, and joining by code through the API | All pass |

## Findings

1. [major, old] `apps/api/src/modules/whatsapp/adapters.ts:189`. Someone the organiser invited from a crew sends JOIN and is told "You're already in the Dinner plan", but they stay "invited" and are not counted. A vote then counts them. On a plan that is already decided there is no vote to do that (read in the code, not run). The web page handles this case: it saves their yes. The same happens on the commit before `4ea9f21b8`, so this branch did not cause it. Fix: when the join says "invited" and they are not waiting in line, save them as in, as is already done for "out". Do it as its own small job.
2. [minor, old] `services/whatsapp/src/flows/user.ts:178`. Someone who must wait for the organiser is told "You're not in that plan yet. Open the invite link from your crew to join." Their request was sent, and the reply does not say so. Fix: a reply that says the organiser has to let them in.
3. [minor, old] The same line. Someone who sends JOIN for a copy of a plan they are already on gets the same reply. Nothing is changed and nobody is told why. Fix: say they are on the first plan, and to open the copy in the app.
4. [minor, old, test only] `apps/api/src/modules/whatsapp/test/webhook.test.ts:58`. It counts every waiting WhatsApp job in the database, not only its own. An earlier test file leaves one behind. Fix: count only the job for this message.
5. [minor, old, test only] `apps/api/src/modules/whatsapp/test/order-and-crash.test.ts:113`. It reads the newest day's cost. `review-fixes.test.ts:224` moves the clock on 25 hours, which leaves a row for tomorrow with no cost. When that file runs first, this test fails. Fix: read the row for the test's own day.
6. [minor, words only] `.handover/pxwajoin.md`, "Known limits". It says a person joining a copied plan would be told they wait to be let in. The real reply is the one in finding 2.

Also seen, a matter of words: someone the organiser took off is told the plan "has ended".

## What still fails, and why

| Test | This branch | `main` without it | Before `4ea9f21b8` | Alone on a fresh database |
|---|---|---|---|---|
| `webhook.test.ts`, "stores each event once, sealed" | Fails, 3 of 3 runs | Fails | Fails | Passes |
| `order-and-crash.test.ts`, "keeps the delivery and cost rows" | Fails, 1 of 3 runs | Fails | Fails | Passes |

Both causes were checked on fresh databases. With one waiting job put in first, the webhook test fails alone in the same way. With a row for tomorrow put in first, the cost test fails alone in the same way.

## Tests run

Local database stack, all 140 migrations. Each module used its own settings and its own database. The databases were copies of one built by `apps/api/scripts/test-db.sh`.

API modules:
- whatsapp, run 1: `Test Files  2 failed | 7 passed (9)`, `Tests  2 failed | 76 passed (78)`
- whatsapp, run 2: `Test Files  1 failed | 8 passed (9)`, `Tests  1 failed | 77 passed (78)`
- whatsapp, run 3, on `615c97d73`: `Test Files  1 failed | 8 passed (9)`, `Tests  1 failed | 77 passed (78)`
- whatsapp offline, with the real SQL: `Test Files  4 passed (4)`, `Tests  29 passed (29)`
- ask: `Test Files  14 passed (14)`, `Tests  117 passed (117)`
- takes: `Test Files  11 passed (11)`, `Tests  143 passed (143)`
- seen: `Test Files  2 passed (2)`, `Tests  20 passed (20)`
- advisory: `Test Files  3 passed (3)`, `Tests  39 passed (39)`
- consents: `Test Files  1 passed (1)`, `Tests  31 passed (31)`
- editorial: `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- freshness: `Test Files  2 passed (2)`, `Tests  20 passed (20)`

API plans, `test/contract/plan*`, in three parts (27 files, 501 tests):
- `Test Files  9 passed (9)`, `Tests  169 passed (169)`
- `Test Files  9 passed (9)`, `Tests  193 passed (193)`
- `Test Files  9 passed (9)`, `Tests  139 passed (139)`

API guests and auth, `test/guests` and `test/auth`, in two parts (14 files, 269 tests):
- `Test Files  7 passed (7)`, `Tests  118 passed (118)`
- `Test Files  7 passed (7)`, `Tests  151 passed (151)`
- `guest-place.test.ts` again on `615c97d73`: `Test Files  1 passed (1)`, `Tests  41 passed (41)`

Web and phone, on `615c97d73`:
- Web guest pages: `Test Files  35 passed (35)`, `Tests  390 passed (390)`
- Web plans: `Test Files  19 passed (19)`, `Tests  590 passed (590)`
- Phone plans: `Test Files  12 passed (12)`, `Tests  158 passed | 2 skipped (160)`

Type checks: API, web and phone clean on `615c97d73`. Contracts, `services/whatsapp` and `services/notify` clean on `b162f8a29`. Lint of the WhatsApp module: clean.

To compare:
- `main` at `b162f8a29` with the new test file but not the fix: `Tests  13 failed | 65 passed (78)`
- The commit before `4ea9f21b8`: `Tests  2 failed | 71 passed (73)`
- The reviewer's own 12 tries on the merge: all as in the table above. Not kept in the repository.

## Not checked

- A real WhatsApp message. The tests use the repository's stand-in.
- A real browser or a real phone.
- The other API test folders, and the full tests of the other packages.
