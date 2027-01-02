# pxagent3-chk7: the booking desk, the last check

Status: finished
Kind: review, report only. Model and effort: the ones the brief set (the name is left out of the repository).
Reviewed: `26c53f7d2` against `39af63275` and `origin/main` at `780db35d6`. The report is `.review/pxagent3-r7.md`.
The branch name does not follow decision 146: please rename it when you land it.

## The answer

May it land: **yes**, with the booking switch off. 0 blockers, 1 major, 3 minors.

- Both majors of round 6 are closed for their own kinds of trigger.
- No stop is lost with a good reader, half an answer or no reader (166 of 166 held).
- The major is older and main has it too: other everyday openings with "stop" still shut the venue, and two sentences say that they do not. One line mends it; it was tried. It must be done before any real venue.

## What changed

Two files: the report and this hand-over. No code.

## Tests run

```
services/agents, whole:                       Test Files  69 passed (69)   Tests  3997 passed (3997)
API pxagent3-stop-and-unread:                 Test Files  1 passed (1)     Tests  89 passed (89)
API pxagent3-venue-told, pb5-tilly-booking:   Test Files  2 passed (2)     Tests  53 passed (53)
API pf25-booking-handoffs:                    Test Files  1 passed (1)     Tests  38 passed (38)
made-up venues (tests/fake-venues):           Test Files  1 passed (1)     Tests  58 passed (58)
new tests on the old reader, agents:          Tests  120 failed | 60 passed (180)
new tests on the old reader, API:             Tests  3 failed | 86 skipped (89)
my own API tests (40 orders, 8 screens):      Tests  20 passed and 28 passed, in two runs
```

Types clean for `services/agents` and `apps/api`; lint clean for the booking folder and the changed API file.

## Done when, line by line

- 1, both majors by their own triggers and near forms: yes. 12 and 10 for the first, 22 and 32 for the second.
- 2, at least 250 replies of my own before I opened a test, half with a stop: yes, 255 (131 with a stop), and 81 more after I read the change.
- 3, older tests: none is weaker than "the stop is held". Five can hardly fail (minor 2).
- 4, two jobs and one reply: yes, 40 orders. The stop stands in all.
- 5, new tests red without their change, the join with main whole: yes.
- The report is pushed and no test runs any more: yes. The local database is stopped and my work copies are removed.

## Known limits

- Only a pretend reader was used.
- The two trial fixes ran together, against the booking tests of agents and my own replies, not against the API tests.
- I had read round 6 and the repair's hand-over before I wrote my replies, but no test and no code of the change.

## Left

The three rows at the end of the report go into `docs/OPEN-ITEMS.md` when it lands.

## Founder said

Nothing was typed in this session.
