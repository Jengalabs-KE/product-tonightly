# pxblock-rev: review of blocking a person, round 1

Status: finished
Ran as: opus, effort high. Branch: `claude/pxblock-rev-review-ccv7rc`. Report: `.review/pxblock-r1.md`.

**Result: may it land: no.** 0 blockers, 3 majors, 5 minors.
- Major 1: the line that says how a plan was decided still shows a first name across a block, in a plan somebody else runs.
- Major 2: a bill still shows the payer's phone number across a block, in a plan somebody else runs.
- Major 3, words only: the hand-over and the store checklist say a first name stays visible in the list of who is in it. Main already hides it.

## What changed
Only `.review/pxblock-r1.md` and this file. No code, no other document.

## Tests run
All on a private join of 9fced21b5 with main 0aa3865ff, on a throw-away database with all 169 steps in order.

```
Database rules (pgTAP), all 78 files     5944 ok, 0 not ok
API contract tests, all 91 files         407 + 427 + 445 passed, 0 failed
API, parties, guests, worker, privacy    Test Files 23 passed (23)  Tests 396 passed (396)
API, scenarios, weekly, sign-in          Test Files 37 passed (37)  Tests 538 passed | 9 expected fail (547)
API, Takes                               Test Files 11 passed (11)  Tests 155 passed (155)
API, Seen                                Test Files 2 passed (2)    Tests 20 passed (20)
API, own tests                           Test Files 26 passed (26)  Tests 333 passed (333)
Messages, unit                           Test Files 18 passed (18)  Tests 292 passed (292)
Messages, database                       Test Files 10 passed (10)  Tests 132 passed (132)
Cost map (services/agents)               Test Files 2 passed (2)    Tests 61 passed (61)
Phone app, part 1                        Test Files 61 passed (61)  Tests 853 passed (853)
Phone app, part 2                        Test Files 3 failed | 58 passed (61)  Tests 3 failed | 945 passed (948)
Phone app, part 2, the 3 files alone     Test Files 3 passed (3)    Tests 60 passed (60), three times
Phone app, part 3                        Test Files 61 passed (61)  Tests 1016 passed | 2 skipped (1018)
Store listing, age rating, old name      Test Files 1 failed | 2 passed (3)  Tests 1 failed | 86 passed (87)
```
- The 3 red phone tests wait on the clock and were red on a very busy machine. They pass alone. The branch does not touch them.
- The 1 red name test is main's own (minor 8 in the report).
- Type checks and lint: clean in `apps/api`, `apps/mobile` and `services/notify`.

## Done when
- The report is pushed: yes, with this commit.
- No test runs any more: yes. The private copies and the throw-away database are taken away.

## Known limits
- No real phone, no browser, no real push or WhatsApp. No full CI run.
- The build's "failing first" counts were not run again.

## Founder said
Nothing.

## What is left
- Fix majors 1 to 3, or get Nilay's word that 1 or 2 may stay as listed limits. Then a round on the changed lines only.
- Put the five minor rows of the report into `docs/OPEN-ITEMS.md`.
- At landing: rename the build branch (decision 146), and look at the three database step numbers again. They are free today.

## Line for STATUS.md
pxblock round 1 (28 Dec): not yet. 3 majors, 5 minors, no conflict with main; `.review/pxblock-r1.md`.
