# stack-i-build

Status: finished

Ran as: the model and effort the brief set (effort high). The name is left out, so that no vendor name goes into the repository.

Base: `origin/main` at `b474be546`. Kind: build-plus.

## Result

All five pieces are in, one squashed commit each, in the order given. The full record is `.handover/stack-i.md`: clashes, every count, what was not run and the verdict.

**Verdict: ready for the merge session.**

## Founder said

Nothing typed in this session.

## What changed

- Five pieces, then one commit: status and these notes.
- One clash that Git did not show: joined as they were, the API would not have started with none of the WhatsApp settings. Settled, both sides kept.
- One database step, `20261224070600`, made safe to run twice.

## Tests run

```
pgTAP, all                 75 files, 5846 ok, 0 not ok
WhatsApp service           Test Files  30 passed (30)   Tests  882 passed (882)
API whatsapp               Test Files  12 passed (12)   Tests  112 passed (112)
API whatsapp offline       Test Files  6 passed (6)     Tests  53 passed (53)
tester-codes.test.ts       Test Files  1 passed (1)     Tests  39 passed (39)
API guests, bookings, etc. Test Files  22 passed (22)   Tests  387 passed (387)
API integration, scenarios Test Files  27 passed (27)   Tests  332 passed | 9 expected fail (341)
API plans, places, sign-in Test Files  31 passed (31)   Tests  485 passed (485)
API advisory               Test Files  3 passed (3)     Tests  39 passed (39)
API ask                    Test Files  18 passed (18)   Tests  145 passed (145)
Web                        Test Files  220 passed (220) Tests  2901 passed (2901)
Web venue pages            Test Files  8 passed (8)     Tests  81 passed (81)
Phone, in two halves       Test Files  82 passed (82)   Tests  1165 passed (1165)
                           Test Files  81 passed (81)   Tests  1342 passed | 2 skipped (1344)
Phone, real API            Test Files  2 passed (2)     Tests  7 passed (7)
Contracts                  Test Files  30 passed (30)   Tests  378 passed (378)
Agents                     Test Files  58 passed (58)   Tests  2747 passed (2747)
Shared parts, web          Test Files  31 passed (31)   Tests  1405 passed (1405)
Shared parts, phone        Test Files  27 passed (27)   Tests  1367 passed (1367)
test-staging.sh            223 ok, 0 FAIL
Monitoring test.sh         Result: 91 passed, 0 failed
test-backup.sh             Result: 100 passed, 0 failed
test-restore-shm.sh        Result: 17 passed, 0 failed
Web first-screen check     67 measured, 0 over 300.0 KB; plan page 298.8 KB
Type checks, lint          no errors
```

The web, phone, agents and shared-part suites were run whole, because pieces 1 and 5 touch many of their parts. The API was run in the parts named, not whole.

## Done when

- One squashed commit for each piece, in the order given: yes.
- Only each branch's own changes: yes.
- Database step after main's last, safe to run twice: yes. Three runs on a filled database; no data changed.
- Every clash settled and listed: yes, in `.handover/stack-i.md`.
- With none of the WhatsApp settings the API starts, venue pages work and show nothing about claims or WhatsApp: yes. Tried with the built API and web app.
- Every `STATUS.md` and `docs/OPEN-ITEMS.md` entry kept: yes, compared line by line.
- No model or vendor names in commit messages or notes: yes.
- Parties and other switches unchanged, nothing loaded: yes.
- Tests, with database and WhatsApp tests and `tester-codes.test.ts`: yes.
- Failures main also has: one, the WhatsApp service build.
- `.handover/stack-i.md` with a verdict: yes.

## Known limits

- Not tried on a phone. The signed-in venue pages were not opened in a browser on the joined code; their API calls were made directly.
- `test-backup.sh` picks its ports with `ss`. On a machine without `ss` it can take a port that is in use and fail.
- `scripts/db-start.sh` still fails on a new machine until its network is made by hand. Not changed.
- The branch name was given to this session. It names a vendor, so rename it when it lands.

## What is left

1. Land this: database first, then API, then web and phone.
2. The points under "To know at landing" in `.handover/stack-i.md`.
