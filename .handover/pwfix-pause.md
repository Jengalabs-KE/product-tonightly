# pwfix-pause

Status: finished

Ran as: the model the brief set, effort medium. Branch: `pwfix-pause-l985ok`, from origin/main.

## What was wrong

Blocker B1 of `.review/pwalk15-r1.md`: staff could pause Tilly in the console and it showed "paused", but only the console read `agent_pauses`. Ask, picks and booking carried on.

## What changed

One database function, `private.agent_pauses_on`, says whether a pause covers an agent, a venue or a city now. Each agent asks it where it does its work, every time. Nothing is kept in memory, so a pause or a lift counts from the next request. People read "off for now". They never see the reason staff typed.

| Paused | What stops | What people see |
| --- | --- | --- |
| Everything | All of the rows below | The lines below |
| finder | Ask in the app, Ask by voice, a guest's Ask on a plan link. Nothing is read, searched or counted against their day | "Tilly is off for now. You can still search our places and events." |
| suggest | Tilly's picks for a plan, "Let Tilly pick", and an offer made before the pause | "Tilly is off for now. Pick a place yourself, or try again later." |
| booking (or one venue, or a city) | New requests, sending, taking a venue's other time, the follow-up | "Booking with Tilly is off for now. Message or call the venue yourself." |
| take_helper | Take drafts | "Help with writing is off for now." |
| extraction | Reading submissions, web search inside Ask, the model reader in discovery | The form is filled in by hand; Ask says it used only our places |
| plan_manager | Plans in a one-to-one WhatsApp chat | "Tilly is off for now, so nothing in your plan has changed." |

A city pause also stops Ask, picks, drafts and reading for that city.

Bookings already with a venue when the pause starts:

- A venue's reply is kept and our desk is asked to look. The agent reads it once the pause is lifted.
- A venue's STOP is obeyed at once. The hard stop still runs.
- The organiser can still withdraw, cancel or say no to another time. No closing note goes to the venue while paused.

New files: migration `20261224070300_pwfix_pause_01_agent_pauses_on.sql`, `apps/api/src/lib/agent-pause.ts`, and the tests below. The console's Agents page now describes what the switches do.

## Tests run

Failed first: the new tests were run with the old source put back, then with the fix.

| New tests | Old source | With the fix |
| --- | --- | --- |
| Booking (`apps/api/test/integration/pwfix-pause-booking.test.ts`) | 10 failed, 2 passed | 12 passed |
| Ask, picks, drafts, voice, reading (`ask/test/pause.test.ts`) | 15 failed, 1 passed | 16 passed |
| Guest's Ask (`guest-pitch-ask.test.ts`, 2 new) | 2 failed | 2 passed |
| WhatsApp worker (`whatsapp/test/pause.test.ts`) | 2 failed | 2 passed |
| WhatsApp plan flow (`services/whatsapp/test/people/pause.test.ts`) | 2 failed, 1 passed | 3 passed |
| Finder, web reading off (`finder.test.ts`, 1 new) | 1 failed | 1 passed |
| Discovery reader (`tests/test_pause.py`, 3 of 5 on Postgres) | 5 failed | 5 passed |

The four that pass on the old source guard what must keep working: another agent's pause changes nothing, and a STOP or a no is always taken. The migration test (`pwfix_pause_test.sql`) was not run without the migration.

Changed files and their neighbours, with the fix:

```
API booking (pwfix-pause, pb5, pf25, pxagent)   Test Files  4 passed (4)    Tests  98 passed (98)
API ask module                                  Test Files  17 passed (17)  Tests  141 passed (141)
API guests, plans, picks wiring, route table    Test Files  14 passed (14)  Tests  214 passed (214)
API submissions                                 Test Files  1 passed (1)    Tests  17 passed (17)
API whatsapp                                    Test Files  11 passed (11)  Tests  84 passed (84)
API whatsapp, offline                           Test Files  4 passed | 1 skipped (5)  Tests  28 passed | 9 skipped (37)
services/whatsapp people                        Test Files  7 passed (7)    Tests  237 passed (237)
services/agents finder, booking, guardrails     Test Files  9 passed (9)    Tests  1454 passed (1454)
services/agents cost map, finder neighbours     Test Files  5 passed (5)    Tests  114 passed (114)
services/discovery (5 files, with Postgres)     217 passed
```

Database tests: `pwfix_pause_test` 13 ok, `pb5_demo_booking_agent_test` 21 ok, `001_coverage_test` 1913 ok, `015_b09_api_test` 35 ok, `b22_whatsapp_test` 111 ok; none failed. The migration was applied twice in a row with no error.

Type checks: api, admin, agents and the WhatsApp service all pass. Lint passes on the changed files of all four. The full suite was not run, as the brief asks.

## Done when

- Pausing everything, or one agent, really stops it and says it is off for now: done for every agent that runs today. Moderation is the exception, see below.
- `agent_pauses` is read where the work is done: done.
- A test that failed first for each: done, table above.
- Tests of changed files and neighbours: done.
- Database tests of changed packages: done for the new step and the four suites named above, not for the whole folder.
- Type checks: done.
- New database step from 20261224070300 up, safe to run twice: done.
- This hand-over: done.

## Known limits

- **Apply the migration before the new API, WhatsApp worker or discovery code starts.** Without the function, those requests fail.
- Pausing moderation changes nothing. No moderation agent runs yet; the automatic holds on Takes are safety rules and stay on. The console page now says so.
- Plan timers and deadlines in the app are plain rules, not an agent, so they go on.
- An Ask already being answered when the pause starts finishes, which takes a few seconds.
- A paused venue stops booking only. Ask can still show the place.
- A quiet venue's follow-up waits, but the organiser is still told "no reply" on time.
- Discovery still fetches pages and reads them by rules while extraction is paused. Only the model reader stops.
- The list of places Tilly can book still shows while paused; asking for one is refused with the line above.

## What is left

A review, then landing by the orchestrator.
