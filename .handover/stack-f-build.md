# stack-f-build

Status: finished

Ran as: the model and effort the brief set (effort high). The name is left out, so that no vendor name goes into the repository.

Base: `origin/main` at `d81b4a092`, still main's last commit when this ended. Kind: build-plus.

## Result

All six pieces are in, one squashed commit each. The full record is `.handover/stack-f.md`: every clash, every count, what was not run and the verdict.

**Verdict: ready for the merge session.**

## Founder said

Nothing typed in this session.

## What changed

- Six pieces, then one commit: status, open items, one test, these notes.
- Three database steps: `20261224070000`, `070100`, `070200`. One would have stopped on a second run and no longer does.
- One clash in meaning settled: the shared bill names someone who left the plan, until they ask to be deleted.
- Seven party faults added to `docs/OPEN-ITEMS.md` as open majors, dated 24 December.

## Tests run

```
pgTAP, all                 74 files, 5829 ok, 0 not ok
WhatsApp service           Test Files  29 passed (29)   Tests  878 passed (878)
API whatsapp               Test Files  11 passed (11)   Tests  97 passed (97)
API whatsapp offline       Test Files  5 passed (5)     Tests  38 passed (38)
API sign-in and guests     Test Files  24 passed (24)   Tests  364 passed (364)
API contract part          Test Files  17 passed (17)   Tests  269 passed (269)
API integration part       Test Files  27 passed (27)   Tests  264 passed | 9 expected fail (273)
API takes                  Test Files  11 passed (11)   Tests  154 passed (154)
API ask                    Test Files  17 passed (17)   Tests  129 passed (129)
API consents               Test Files  1 passed (1)     Tests  31 passed (31)
Phone sign-up, Me          Test Files  1 failed | 17 passed (18)   Tests  1 failed | 317 passed (318)
  the same, again          Test Files  18 passed (18)   Tests  318 passed (318)
Phone shell, Plus, place   Test Files  37 passed (37)   Tests  526 passed (526)
Phone, real API            Test Files  1 failed | 1 passed (2)     Tests  1 failed | 6 passed (7)
  after the test's fix     Test Files  2 passed (2)     Tests  7 passed (7)
Web pages                  Test Files  71 passed (71)   Tests  940 passed (940)
Web consumer               Test Files  75 passed (75)   Tests  1230 passed (1230)
Console test:db            Test Files  10 passed (10)   Tests  250 passed (250)
Ranking test:db            Test Files  10 passed (10)   Tests  139 passed (139)
Ranking SQL                total 299 checks, 0 failed, 0 files with problems
Contracts                  Test Files  29 passed (29)   Tests  376 passed (376)
Fixtures                   Test Files  2 passed (2)     Tests  38 passed (38)
Events package             Test Files  5 passed (5)     Tests  125 passed (125)
Web first-screen check     66 measured, 0 over 300.0 KB; plan page 298.3 KB
Type checks, lint          no errors
```

## Done when

- One squashed commit for each piece, in the order given: yes.
- Database steps numbered after main's last, in order, each safe to run twice: yes. Three runs on a filled copy of main; no old value changed.
- Clashes settled keeping both sides, and listed: yes.
- Every `STATUS.md` and `docs/OPEN-ITEMS.md` entry kept: yes, compared line by line.
- No model or vendor names in commit messages or notes: yes.
- No age question anywhere: yes. The one that piece 2 still carried is out.
- Tests, with database and WhatsApp tests: yes, for the changed parts and those beside them. The full suite was not run, by the rule of 22 December.
- Failures main also has: one, the WhatsApp service build.
- The seven party faults added: yes.
- `.handover/stack-f.md` with a verdict: yes.

## Known limits

- Not walked in a browser or on a phone. Nothing on staging.
- One phone test failed once on a busy machine and passed every time after. Details in `.handover/stack-f.md`.
- The branch name was given to this session. It names a vendor, so rename it when it lands.

## What is left

1. Land this: database first, then API, then web and phone.
2. The points under "To know at landing" in `.handover/stack-f.md`.
