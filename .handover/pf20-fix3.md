# pf20-fix3

Status: finished

Model and effort: Opus, effort medium, as the brief asked.

Branch `claude/pf20-fix3-4oxzai`: `claude/pf20-fix2-ygybux`, with `main` at `e6318315` (pfjobs) merged in, then the fixes. The round 2 check is copied to `.review/pf20-c1.md`.

In short: an event that is cancelled or postponed can no longer send "It's on" or "The plan changed", by push or WhatsApp. The merge settles cleanly.

## The merge

The tip of fix 2 already held most of `main` and had settled the four conflicts. So this merge had no text conflicts. Each file was compared with "How to settle the merge":

| File | Result |
| --- | --- |
| `STATUS.md` | Fix 2 had put pf20 first. Moved: `main`'s entries first, then pf20. Nothing of `main`'s is lost. (`main` has no pfjobs entry in this file.) |
| `TodayRowsView.tsx` (phone) | `main`'s file plus the two edits, exactly |
| `TodayRows.tsx` (web) | The four import lines, exactly |
| `docs/store/eas-release.md` | The branch's three bullets, with pf21's `EXPO_PUBLIC_U1=fixtures` words in the third |

## How each finding was closed

| Finding | State | What changed | Test |
| --- | --- | --- | --- |
| 1 major: "It's on" over a called-off event | Closed | `services/notify/src/policy.ts`: `plan_locked` and `plan_place_changed` are held when the winning event is cancelled or postponed. The check sits before the channel is picked, so it covers push and WhatsApp. Who may win a vote is unchanged. | `producers.test.ts`, in "no reminder for a called-off event", on the database: both held when cancelled or postponed, both still sent when scheduled or sold out. `policy.test.ts`: held on push and on WhatsApp. With `main`'s policy file the new `policy.test.ts` cases fail. |
| 2: `why.test.tsx` | Closed | Fix 2 had already set `TONIGHTLY_ENV` to `test`. The test now also checks the "Example data" line. | itself |
| 3: Tilly's table size | Closed | `tillyBookingSuggest` uses `goingCount` | `pb5-tilly-booking.test.ts`: 3 members and 2 guests give 5 |
| 4: compiled files | Closed | The four files in `services/whatsapp/evals` are removed; the tests now read the `.ts` files | WhatsApp people tests |
| 5: "Example data" line | Closed | On web `/trending/[placeId]`, and on all eight `/u1` screens of the phone (`U1Page`) | `why.test.tsx`, `u1.test.tsx` |
| 6: `u1` fixture's second lock | Closed before this session | Fix 2 already asks for a dev build or the exact preview marker, written out in full. Nothing to change. | none added |
| 8: clumsy line on Today | Closed | A failed row now says "Places open now didn't load." | `pf21-states.test.ts` |
| 9: "How was it?" after a called-off event | Closed | Not queued, and dropped at delivery if already queued. The phone's reminder list no longer shows it. | `producers.test.ts`, `policy.test.ts`, phone `logic.test.ts` |

Left: finding 7. It needs no code: put the API live before the web app.

## Tests run

Only the tests of what changed and those beside it, as the brief asks, plus the full database (pgTAP) set. The full suites were not run.

| Tests | Count lines |
| --- | --- |
| Database (pgTAP), all | `Files=63, Tests=5336` `Result: PASS` |
| notify (policy, plan-cap, templates, api-written-types) | `Test Files  4 passed (4)` `Tests  162 passed (162)` |
| notify, database (producers, al-producers, delivery, plan-cap) | `Test Files  4 passed (4)` `Tests  85 passed (85)` |
| whatsapp (people) | `Test Files  6 passed (6)` `Tests  234 passed (234)` |
| API (pb5-tilly-booking) | `Test Files  1 passed (1)` `Tests  14 passed (14)` |
| API WhatsApp, database (notify-outbox, plan-flow) | `Test Files  2 passed (2)` `Tests  4 passed (4)` |
| contracts, all | `Test Files  21 passed (21)` `Tests  305 passed (305)` |
| web (trending, Today, made-up gate) | `Test Files  4 passed (4)` `Tests  32 passed (32)` |
| phone (u1, night logic and screens, Today states, made-up gate, store build) | `Test Files  6 passed (6)` `Tests  164 passed (164)` |
| First screens | `58 measured, 0 over 300.0 KB; biggest /plans/[id]/booking at 299.3 KB` |

Typecheck and lint: clean in contracts, notify, whatsapp, api, web and mobile.

## Done when, line by line

The brief has no "Done when" list. These are its task lines.

| Line | Done |
| --- | --- |
| Start from fix 2, merge the current `main` | Yes |
| Read the round 2 check and copy it in | Yes |
| Settle the four conflicts as written | Yes |
| Fix 1, push and WhatsApp, with a test beside the reminder one | Yes |
| Do not change who may win a vote | Yes, not touched |
| Fix 2 | Yes |
| Minors 3, 4, 5, 6, 8, 9 | Yes; 6 was already done |
| Tests, typecheck, lint, first screens | Yes, above |

## Known limits

- People get no message in place of "It's on". They see the event is off when they open the plan. The check suggests "X was cancelled. Check your plan." as better; that needs new words and a new message type.
- The organiser's "Check the result" is also held, because it is the same message type (`plan_locked`).
- If the organiser moves a plan to a new date while its winning event is off, "The plan changed" is held too. The chat line about the new date is still posted.
- A message already handed to the WhatsApp worker before the event is called off still goes.
- The WhatsApp worker also has a plan-wide "It's on" job that does not pass this check. Nothing in the product queues it today, only tests. Do not start using it without the same check.
- Someone who votes late on WhatsApp gets the reply "Voting has closed. It's on at X." By reading, that reply does not look at the event's status.
- On the phone's `/u1` screens the "Example data" line and the page each leave room for the top of the screen, so there is a gap between them. Preview builds only, not seen on a phone.
- Fix 2's other limits and its open findings 7, 9 and 10 still stand (`.handover/pf20-fix2.md`).
- Not run: a real phone or app build, a real WhatsApp number, browser end-to-end tests, GitHub Actions.

## What is left

- Land the branch. `main` had not moved past `e6318315` at the last look.
- For Nilay: may an event that is cancelled or postponed win a vote at all?

## Founder said

Nothing.
