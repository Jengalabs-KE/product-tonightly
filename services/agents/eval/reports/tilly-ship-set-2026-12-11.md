# Tilly ship set, offline run, 2026-12-11

Command: `pnpm --filter @tonightly/agents eval:tilly`. No database, key or network. **This is not a ship decision.**

Every person in the set is made up. The names used: Amani, Zuri, Baraka, Imani, Jabali, Neema, Tumaini. No phone numbers; the one till number is fake. Venues are from the made-up fixtures.

## 50 asks

Each ask goes through the rules parse and the one suggestion engine, and the top three are checked against the ask's written rubric. The catalogue is invented, so the score says the engine and the words work together on a fixed set, not that real Nairobi picks are this good.

| Asks | Met the rubric | Of |
| --- | --- | --- |
| All | 46 | 50 |
| English | 33 | 35 |
| Swahili, Sheng, mixed | 13 | 15 |

Swahili, Sheng and mixed failure rate: 13.3%.

- A15 [en] "coffee and wifi to work from in Westlands": first pick not good (category business)
- A35 [en] "late night food after the club in Westlands": first pick not good (category nightlife)
- S07 [sheng] "niko na budget ya 1000, wapi naeza kula Kili": first pick not good (price 1400)
- S13 [mixed] "kahawa na wifi Westlands mchana": first pick not good (category business)

## 20 booking scripts

Run through the booking agent and plan manager that `createTilly` wires today, with stand-in venues, messages and clock. The expectations come from the booking rules, not from what the code does. "Not supported" means the product has no way to do it yet; it is not a pass.

| Kind | Pass | Fail | Not supported | Of |
| --- | --- | --- | --- | --- |
| book | 4 | 0 | 1 | 5 |
| change | 2 | 2 | 0 | 4 |
| cancel | 3 | 1 | 0 | 4 |
| declined | 4 | 0 | 0 | 4 |
| waitlist | 1 | 2 | 0 | 3 |
| **All** | **14** | **5** | **1** | **20** |

| Script | Result | What it tries |
| --- | --- | --- |
| B01 | pass | Ask, tap, venue says yes |
| B02 | pass | Nothing is sent without the right tap |
| B03 | pass | Venue asks a deposit; nothing is paid for the person |
| B04 | pass | An unclear answer is never called booked |
| B05 | not supported | The group hears that the table is booked |
| G01 | pass | Move a confirmed table to 9pm |
| G02 | fail | Venue says no to three more people; the table for six stands |
| G03 | pass | No change without the right tap |
| G04 | fail | Friends drop out: one is not sent, two need one tap, the group hears |
| C01 | pass | Cancel a confirmed table |
| C02 | pass | No cancel without a tap |
| C03 | pass | Cancel before the venue answers; a late yes changes nothing |
| C04 | fail | The cancel message does not reach the venue; the person is told |
| D01 | pass | Venue is full; the next best needs its own tap |
| D02 | pass | Venue says STOP; it is not messaged again |
| D03 | pass | Venue offers another time and the person says no |
| D04 | pass | Three venues say no (one in Swahili); then a person takes over |
| W01 | pass | Venue offers a waitlist; joining needs a tap |
| W02 | fail | A table opens for the person on the waitlist |
| W03 | fail | The waitlist stays silent; the person hears before it is too late |

## What failed or is missing

- **B05** The group hears that the table is booked
  - step 4 (venue): the group is not told what happened to the booking
- **G02** Venue says no to three more people; the table for six stands
  - step 5 (venue): state is alternatives, expected confirmed
  - step 5 (venue): the person was not told /still/stands/stays/keep/i; got "Savanna Smoke can't take you (venue said no). Try one of these?"
  - step 5 (venue): the booking says 9 people, expected 6
- **G04** Friends drop out: one is not sent, two need one tap, the group hears
  - step 5 (friend_out): 1 message(s) went to the venue, expected 0
  - step 6 (friend_out): 1 message(s) went to the venue, expected 0
  - step 6 (friend_out): no "Send update" button was shown
  - step 7 (send_update): could not be done: No venue update waiting
  - step 7 (send_update): 0 message(s) went to the venue, expected 1
  - step 7 (send_update): no venue message matches /4 people/
- **C04** The cancel message does not reach the venue; the person is told
  - step 5 (cancel): the person was not told /not (been )?told/could not/couldn't/call/i; got nothing
- **W02** A table opens for the person on the waitlist
  - step 5 (venue): state is waitlisted, expected confirmed
  - step 5 (venue): the person was not told /confirmed/table/i; got nothing
- **W03** The waitlist stays silent; the person hears before it is too late
  - step 5 (wait): state is waitlisted, expected expired
  - step 5 (wait): the person was not told /not/no /i; got nothing

Venue replies the code could not read by rules, which went to the stand-in model: 2.

## Not checked by this run

- Hand scores: not done. The ship rule (at least 4 in 5 answers are good picks, scored by hand) is not checked by this run.
- Real Nairobi picks: the catalogue is made up.
- A model: none is called. Wording, tone and a model reading venue replies are not measured.
- Anything live: venues, WhatsApp, payments, the clock and the group are stand-ins in memory.
- The newer booking state machine (services/agents/src/booking/state-machine.ts): nothing sends messages through it yet.

## Notes on this run

- The report of 9 December (`picks-50-2026-12-09.md`) says 48 of 50. On today's main the same asks give 46 of 50, also through the API's own test (`apps/api/test/picks-eval.test.ts`): A15 and S13 now put a co-working office first. That older report no longer matches the code.
- G02 breaks "a change applies only on the venue's yes": the booking takes the new size when the change is sent, and a "no" drops the confirmed table.
- G04 breaks the head-count rule (plan/12 1.4: a change of 1 is never sent, 2 or more after one tap): the plan manager messages the venue without a tap for a change of 1 or 2.
- C04: when the cancel message fails, the booking is marked cancelled and nobody is told that the venue does not know.
- W02, W03: once on a waitlist, the venue's replies are ignored and the person hears nothing more.
- Seen by reading the code, with no script for it: joining a waitlist is marked done even when the message to the venue fails (`services/agents/src/booking/agent.ts`).
- A hand-score sheet for the asks is next to this report: `tilly-ship-set-2026-12-11-hand-score.csv`.
