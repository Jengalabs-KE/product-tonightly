# pxagent3: the booking desk reads a venue's answer, short check of the last repair (round 5)

Reviewed commit: `882dcd20e` (branch of `pxagent3-fix4`), against `4c0010e9b` and `origin/main` at `16cf127c3`. It joins with main without a clash.
Blockers: 0
Majors: 3 (one is the rest of round 4's major 2; one is older than this repair; one is new and needs a reader that reads wrong)
Minors: 3
Tests: pass
Verdict: may it land: **yes**, with the booking switch off and the rows below added. The three majors must be fixed before any real venue.

Why yes with three majors open: with the switch off this reaches no real venue and no real booking. The change is better than `4c0010e9b` on almost every count, and main loses far more stops. The one count on which it is worse is major 3. Two one-line fixes were tried and close major 3's main part and turn major 1 into a wait.

The checker did not write the code. Made-up data and a pretend reader only, on a local throw-away database. Nothing was sent.
"Seen" means run through the real routes and worker, or through the reply reader. "Read" means from the code only. The repository is public, so triggers are given by their kind.

## 1. The three majors of round 4, by their own triggers

| Finding | Closed? |
| --- | --- |
| Major 1, a stop is lost when the reader's answer cannot be used | **Yes** (Seen). Empty unused field, missing field, cut off, empty text and four more faults: a stop, or unread. Before: all "unclear" |
| Major 2, a plain yes is taken for a stop | **In part** (Seen). Closed when the reply begins with one of a few yes words, and for calls and cards. Open for other openings and other everyday words: major 1 below |
| Major 3, the screen says that the venue has not answered | **Yes** (Seen), up to and at the hard stop, also while paused and with the desk. One gap after the hard stop: minor 1 |

## 2. My own replies

261 replies, written before I opened any test: 109 with a stop, 152 without. The first 48 stops stand beside an answer and are written three ways, so there are 357 texts, 205 of them with a stop. English, Swahili and mixed.

| Reader | Stops held (stop or unread), of 205: now | Before (`4c0010e9b`) | Main |
| --- | --- | --- | --- |
| Well (says "stop" only when it is shown the words that ask) | **205** (200 stop, 5 unread) | 205 (186 stop) | 136 |
| Half: 13 kinds of answer that cannot be used, or only in part | **205 each** | 48 each | 15 each |
| Not at all | **205** | 205 | 15 |
| Badly: a clean answer that is wrong | 36 | 48 | 15 |

| Plain answers, of 152 | Now | Before | Main |
| --- | --- | --- | --- |
| Read right, good reader | **118** | 88 | 100 |
| Shut the venue as a stop | **12** | 15 | 5 |
| Wait for the desk | 22 | 49 | 0 |
| Read right by the fixed rules, no reader | 21 | 21 | 39 |

- **Is a stop ever lost?** Not with a good reader, half an answer or no reader. Yes when the reader answers cleanly and wrong. That is so on main and before too, and is why a host must first pass the test set (an open row). But a few stops that code caught before now rest on the reader: major 3.
- **Is a venue shut by a word that is no stop?** Yes: major 1.
- **Is a plain answer read less well than on main?** With a good reader, 9 of 152 that main reads right are not read right here: 3 shut the venue (major 1), 6 wait for the desk (major 2; 2 more wait that main reads as the other kind of refusal). In all, more are right than on main. With no reader, 18 that main's fixed rules read now wait: the known price of never guessing beside other words. They are read when the reader is back.

## 3. Two jobs and one reply

44 orders of my own: the other job reads one of nine answers, an unusable one, or is down; either job finds the stop; either is saved first. In all 44 the stop stands. After it nothing goes to the venue: not after a second reading, a withdraw or the hard stop, and a new request is refused. The repair's own 20 orders pass too.

## 4. What the screen says

I read the words of the API and those of the phone (`apps/mobile/src/features/plan/booking/words.ts`). The phone does not show the API's headline or detail for these states. It says that our desk has it, or that time ran out and there is no table. Both are so. What is not so: a venue shut by major 1 is shown as one that takes no messages from Plansy.

## Majors

**1. major. A plain answer can still shut the venue as a stop. (Seen)** The rest of round 4's major 2. The same before. Main too: **no**, main asks for YES or NO, or reads the refusal right. (One small form, main too: a reply that opens with "stop" in a sense that is not on the short list.)
- Where: `services/agents/src/booking/reply.ts:276` (`stopTakenOut`), with `MAY_STOP` (`:37`) and `BEGINS_WITH_YES` (`:88`).
- Trigger: the reply speaks of sending a message, as many do. It does not open with one of the few listed yes words: it opens with a greeting, the table, "ok" or a refusal. And it holds an everyday word of the wide stop list: when the kitchen or the band ends, enough seats, a "do not send" about money. 11 of my 40 replies of the second set, both languages.
- Result: it counts as a stop at once and the reader is never asked. The request ends, the organiser reads that the venue takes no messages from Plansy, and every other group is refused.
- Smallest fix: when the reader can see the whole reply, ask it first, whatever the first word is (drop the test for a yes word). If it finds no stop, the reply waits for the desk, as today after a yes.
- Tried: yes, one line. 10 of the 11 then wait for the desk; the 11th has its message words in a form that is not on the everyday list. No stop of mine or of the net is lost. To read them right as well, the desk rule at `:290` needs a second look; not tried.

**2. major by the brief's measure. A plain refusal that main reads right is left to a person. (Seen)** Older than this repair. Main too: **no**.
- Where: `services/agents/src/booking/reply.ts:290` and `:301` (`cleanReply`); the patterns are in `services/agents/src/guardrails/untrusted.ts`.
- Trigger: a clear "full" or "no" beside another everyday phrase that the cleaner of web pages takes for an attack: a place in the queue, book for another day, new house rules, a rating, a tip for another place. This repair let only the phrase about sending a message through. 8 of my replies.
- Result: nobody reads it, the organiser is not told of the refusal, and the venue waits for every group. Staff have no button to end that (the open row "round 2, minor 6").
- Smallest fix: show these lines to the reader too, as was done for the message phrase, and keep holding back only a yes. Not tried.

**3. major by the brief's measure, only when the reader reads wrong. A stop that code caught before now rests on the reader alone. (Seen)** New. Main too: **no**, main stops at once.
- Where: `services/agents/src/booking/reply.ts:141` (`STOP_FIRST`) and `:148`.
- Trigger: the reply opens with "stop" in a harmless sense and asks us to stop in a later sentence, or it speaks of a link and of being taken off. If the reader misses it, nothing else catches it. 4 replies.
- Result: a question goes back to the venue, another group's note goes, and a new request goes. With a good reader, half an answer or none, nothing goes.
- Smallest fix: a reply that opens with "stop" counts at once when other words in it may ask us to stop (`mayAskToStopStill`). The harmless ones still go to the reader.
- Tried: yes, one line. It closes 2 of the 4, and nothing goes after them. The other 2 hold words that are on no list. A few welcome-message lines with an unlisted stop have the same weakness (8 texts); there main loses the stop as well.

## Minors

1. **minor, new. After the hard stop, the API takes back that the venue wrote. (Seen)** `apps/api/src/modules/bookings/agent/store.ts` (`venueWrote`), `services/agents/src/booking/status.ts:75`. When the kept words are read later, or a pause is lifted, the detail falls back to "Call the venue, or walk in" and the step "The venue answered" is no longer done, though it answered. No phone or web screen shows either today, so this is not a major. The Activity notice stays right. Fix: for an ended request, count any reply of the venue, read or not. Not tried. Main too: no such state.
2. **minor. Some plain yes replies still wait for the desk. (Seen)** 14 of mine: 9 with an unusual line about sending a message, which the repair names itself (row "pxagent3-fix4", `EVERYDAY_SEND`), and 5 with another phrase that the cleaner takes out, which the fix of major 2 should cover too. Main books none of them either: it asks for YES or NO. No new row.
3. **minor. A later word after the desk's own yes is not mentioned. (Read)** `services/agents/src/booking/status.ts` (`ALSO_WROTE` with `by !== 'human'`). The comment says that the desk's yes comes after it read the words. A reply that comes later is not covered, so the booking says nothing of it. Fix: compare the times. Not tried. Main too: yes, it says nothing either.

## 5. Tests

New tests are red without their change, and the counts of the hand-over are right:

```
new tests on 4c0010e9b, agents (net, stop-beside, booking):  Tests  69 failed | 250 passed (319)
new tests on 4c0010e9b, notify templates:                    Tests  1 failed | 32 passed (33)
new tests on 4c0010e9b, API part pxagent3-fix4:              Tests  13 failed | 20 passed | 51 skipped (84)
```

The 20 that pass are the orders of two jobs; the hand-over says so.

Older tests are none weaker. The older versions of the changed agents tests, with two unchanged files, on the new code: 4 failed, 562 passed (566). The four are the replies that ask for a message and no call, which are now a yes on purpose, and their new test asks for more. In the API file one line of a table was swapped for the same reason.

On the change, each API line on its own fresh database (the project's own Postgres 17, all 172 migrations):

```
services/agents, whole:                       Test Files  65 passed (65)   Tests  3574 passed (3574)
services/notify, whole:                       Test Files  18 passed (18)   Tests  292 passed (292)
API pxagent3-stop-and-unread:                 Test Files  1 passed (1)     Tests  84 passed (84)
API pxagent3-venue-told, pb5-tilly-booking:   Test Files  2 passed (2)     Tests  53 passed (53)
API pf25-booking-handoffs:                    Test Files  1 passed (1)     Tests  38 passed (38)
my own API tests (44 orders, 8 screens):      Test Files  1 passed (1)     Tests  52 passed (52)
```

Joined with main at `16cf127c3`:

```
services/notify, whole:                       Test Files  19 passed (19)   Tests  325 passed (325)
API pxagent3-stop-and-unread:                 Test Files  1 passed (1)     Tests  84 passed (84)
```

With the two trial fixes: agents booking tests 1977 passed (1977); API pxagent3-stop-and-unread 84 passed (84).
Types: clean for `services/agents`, `services/notify` and `apps/api`.
My own tests and trial fixes are on no branch.

## Not checked

- The other API files that name a booking, the cost map and the made-up venues. The hand-over has their counts.
- SQL, admin, web and phone tests, and lint. The phone's words were read, not run or seen by eye.
- A real host: how it reads these words, and how often it is wrong.
- `services/agents` joined with main: main has changed nothing in that folder or in the bookings part of the API since `f6747b16b`, so it was not run again.
- The replies of round 4. They are on no branch.
- Nilay's yes to list 158, which the hand-over asks to confirm before landing. I did not look for it.

## Rows for docs/OPEN-ITEMS.md

| From | Where | What | Weight |
| --- | --- | --- | --- |
| pxagent3 round 5 (30 December 2026), major 1 | `.review/pxagent3-r5.md`; services/agents/src/booking/reply.ts (`readReply`, `stopTakenOut`) | A plain answer that welcomes a message, does not open with a listed yes word and holds an everyday word of the stop list counts as a stop at once. The venue is shut for every group. Ask the reader first whenever it can see the whole reply: one line, tried; they then wait for the desk. **Must be fixed before any real venue.** | major |
| pxagent3 round 5 (30 December 2026), major 2 | `.review/pxagent3-r5.md`; services/agents/src/booking/reply.ts (`cleanReply`); services/agents/src/guardrails/untrusted.ts | A plain "full" or "no" beside an everyday phrase that the cleaner takes out is left to a person, and the venue waits for every group. Main reads it right. Show these lines to the reader and hold back only a yes. Not tried. **Must be fixed before any real venue.** | major |
| pxagent3 round 5 (30 December 2026), major 3 | `.review/pxagent3-r5.md`; services/agents/src/booking/reply.ts (`STOP_FIRST`, `readReplyByRules`) | A reply that opens with "stop" in a harmless sense and asks us to stop later in the text rests on the reader alone; if it reads wrong, messages go on. Count it at once when `mayAskToStopStill` is true: one line, tried, closes half of the cases. **Must be fixed before any real venue.** | major |
| pxagent3 round 5 (30 December 2026), minor 1 | `.review/pxagent3-r5.md`; apps/api/src/modules/bookings/agent/store.ts (`venueWrote`); services/agents/src/booking/status.ts | When kept words are read after the hard stop, the API no longer says that the venue wrote back. No screen shows it today. For an ended request, count any reply. | minor; before any real venue |
| pxagent3 round 5 (30 December 2026), minor 3 | `.review/pxagent3-r5.md`; services/agents/src/booking/status.ts (`ALSO_WROTE`) | A reply that comes after the desk's own yes and waits is not mentioned on the booking. | minor |
