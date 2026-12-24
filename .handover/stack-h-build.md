# stack-h-build

Status: finished

Ran as: the model and effort the brief set (effort high). The name is left out, so that no vendor name goes into the repository.

Base: `origin/main` at `1c6f4ed8b`, still main's last commit when this ended. Kind: build-plus.

## Result

All four pieces are in, one squashed commit each, in the order given. The full record is `.handover/stack-h.md`: where the pieces meet, every count, what was not run and the verdict.

**Verdict: ready for the merge session.**

## Founder said

Nothing typed in this session.

## What changed

- Four pieces, then one commit: status, open items, one line in a README, these notes.
- One database step, renumbered to `20261224070500`.
- No code clash. No product code was written here.
- Minors 1 and 2 of `.review/pxagent2-chk.md` added to `docs/OPEN-ITEMS.md`, dated 24 December.

## Tests run

```
pgTAP, all                 75 files, 5846 ok, 0 not ok
WhatsApp service           Test Files  30 passed (30)   Tests  882 passed (882)
API whatsapp               Test Files  12 passed (12)   Tests  108 passed (108)
API whatsapp offline       Test Files  5 passed (5)     Tests  39 passed (39)
API made-up venues, agent  Test Files  5 passed (5)     Tests  142 passed (142)
API own bookings, guard    Test Files  18 passed (18)   Tests  238 passed (238)
API plans, parties, demo   Test Files  9 passed (9)     Tests  162 passed (162)
  (in four parts)          Test Files  9 passed (9)     Tests  176 passed (176)
                           Test Files  9 passed (9)     Tests  148 passed (148)
                           Test Files  8 passed (8)     Tests  130 passed (130)
API admin, sign-in, worker Test Files  19 passed (19)   Tests  379 passed (379)
API listings, venue, people Test Files 12 passed (12)   Tests  181 passed (181)
Booking agent              Test Files  4 passed (4)     Tests  1284 passed (1284)
Notices                    Test Files  17 passed (17)   Tests  290 passed (290)
Notices test:db            Test Files  9 passed (9)     Tests  125 passed (125)
Console                    Test Files  24 passed (24)   Tests  228 passed (228)
Console test:db            Test Files  12 passed (12)   Tests  270 passed (270)
Contracts                  Test Files  30 passed (30)   Tests  378 passed (378)
Web                        Test Files  37 passed (37)   Tests  412 passed (412)
Phone                      Test Files  35 passed (35)   Tests  439 passed (439)
Web first-screen check     67 measured, 0 over 300.0 KB; plan page 298.4 KB
Type checks, lint          no errors
```

The plans group first ran as one long run. It was stopped before it gave a result and run again in four parts.

## Done when

- One squashed commit for each piece, in the order given: yes.
- Only each branch's own changes: yes. The code equals the checked branches line for line.
- Database step after main's last, safe to run twice: yes. Three runs on a filled copy of main; no data changed.
- Clashes settled and listed: yes. There were none in the code.
- Every `STATUS.md` and `docs/OPEN-ITEMS.md` entry kept: yes, compared line by line.
- The two minors added as open items: yes.
- No model or vendor names in commit messages or notes: yes.
- Parties and other switches unchanged, nothing loaded: yes.
- Tests, with database and WhatsApp tests: yes, for the changed parts and those beside them. The full suite was not run, by the rule of 22 December.
- Failures main also has: one, the WhatsApp service build.
- `.handover/stack-h.md` with a verdict: yes.

## Known limits

- Not walked in a browser or on a phone. Nothing on staging.
- No test takes the made-up venues away while the agent's new closing note is due. It was checked by reading only.
- `scripts/db-start.sh` still fails on a new machine with Docker 29 until its network is made by hand. Not changed.
- The branch name was given to this session. It names a vendor, so rename it when it lands.

## What is left

1. Land this: database first, then API, worker, WhatsApp, notices and console, then web and phone.
2. The points under "To know at landing" in `.handover/stack-h.md`.
