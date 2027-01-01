# pxagent3-fix4: no stop is lost to a broken reading, a plain yes is a yes, and the screen says what is so

Status: finished
Kind: fix, the one extra repair, after `.review/pxagent3-r4.md` (copied in, read whole). Model and effort: the ones the brief set (the name is left out of the repository; the session cannot read its own effort setting).
Base: `4c0010e9b` joined with `origin/main` at `f6747b16b`. One clash, in STATUS.md only; both entries were kept. The branch name does not follow decision 146: please rename it when you land it.
The booking switch stays off. Made-up venues and a pretend reader only. No model call, nothing sent, no database step, no new package.

**To check before landing:** the brief ties this repair to Nilay's yes to list 158. I found no record of that yes in the repository. I took the brief itself as the go-ahead.

## What changed

**Major 1, closed.** `services/agents/src/booking/reply.ts`. A reader's answer that cannot be used is no reading: the reply stays unread, nothing goes, and it is tried again. A stop counts however broken the rest is, also when the answer was cut off after it. An unused field that is empty is no fault. The older booking agent no longer writes back about an open change on such a reply.

**Major 2, closed.** The reader now sees a line about sending a message. If the line is an everyday one (a closed list), the reader's answer counts in full. If not, only a stop counts, and all else stays unread as before. A "not" about calls or cards in the same line is no stop any more.

**Major 3, closed.** While words of the venue wait, the booking says "Our team is checking the venue's answer". This also holds while staff have paused the agent. At the hard stop it says "The venue wrote back, but our team could not check the answer in time. Nothing is booked. Call them, or walk in." A booking that shows something else that is true (a deposit, a question, another time, a booked table) keeps it, and says that there is more.

**Minors, all four closed.**

1. A reply that no reader can see whole costs one reading. It is then left to a person and still counts as unread. The missing staff button is still the row "round 2, minor 6".
2. See major 2.
3. "Stop worrying", "stop at the gate" and the foot of a newsletter go to the reader. Every other reply that begins with "stop" is still a stop at once.
4. All replies of a venue are read first and then saved in one fixed order.

**New words on screen or in a notice:** the hard stop line above, "The venue also wrote something that our team is still checking.", and one Activity notice, "Check your table: (venue) wrote back, but our desk could not check the answer in time. Nothing is booked. Call them, or walk in." This notice now also goes to an organiser whose booking was not taken over by the desk; before, they got none.

## The table, before and after

The net is `services/agents/src/booking/reply-net.fixtures.ts`. It was pushed before any change to the code. The replies are my own, of the same kinds as the check's; the check's own are on no branch. The honest reader says "stop" only when it is shown the words that ask for it.

| Kind | Texts | Main | Before (`4c0010e9b`) | Now |
| --- | --- | --- | --- | --- |
| 64 stops beside an answer, three ways each, honest reader | 192 | 84 held | 192 (all stop) | **192 (all stop)** |
| The same, no reader | 192 | 5 | 192 | **192** |
| 16 stops in a line that the cleaner takes out, honest reader | 16 | 0 | 16 (6 stop, 10 unread) | **16 (14 stop, 2 unread)** |
| The same, a reader that never finds a stop | 16 | 0 | 16 | **16** |
| All 208, the reader's answer cannot be used, 11 ways | 208 each | 5 each | 21 each | **208 each** |
| Plain answers read right | 85 | 64 | 58 | **85** |
| - of these, nothing special | 56 | 56 | 56 | 56 |
| - a word about sending a message | 12 | 5 | 0 | 12 |
| - no calls, or a "not" about something else | 11 | 1 | 0 | 11 |
| - "stop" or "unsubscribe" in another sense | 6 | 2 | 2 | 6 |
| Two jobs, one reply, 20 orders | 20 | not run | 20 | **20** |

"Held" means that it counts as a stop or stays unread. The fixed rules still read 36 of the 56 by themselves, as before (main: 38).

I tuned the everyday list with the net and with about 30 more plain replies, so 85 of 85 is not a promise for real ones. A line that is not on the list waits for the desk; it is never guessed.

**Where the two work against each other, the stop wins:**

- "Yes. Do not send a message, just come" still counts as a stop.
- A yes with an unusual line about sending a message waits for the desk.
- A few replies that code took for a stop at once now go to the reader first, because the same words can be harmless. If the reader sees no stop in them, they stay unread. With no reader they stay unread too.

## Tests

Red first, the new tests on the old code:

```
agents reply-net + stop-beside + booking:   Tests  69 failed | 250 passed (319)
notify templates:                           Tests  1 failed | 32 passed (33)
API pxagent3-fix4, majors and minors:       Tests  13 failed | 71 skipped (84)
API, the 20 orders:                         Tests  20 passed | 64 skipped (84)
```

The 20 orders and the stops with a reader that works are green on the old code on purpose: they are the net.

At the end, on the final code. The API parts ran on the project's own local stack (Postgres 17), each on its own fresh database built from all 172 migrations:

```
services/agents, whole:              Test Files  65 passed (65)   Tests  3574 passed (3574)
services/notify, whole:              Test Files  18 passed (18)   Tests  292 passed (292)
API, booking tests, part 1:          Test Files  15 passed (15)   Tests  355 passed (355)
API, booking tests, part 2:          Test Files  15 passed (15)   Tests  372 passed (372)
API, booking tests, part 3:          Test Files  15 passed (15)   Tests  315 passed | 2 expected fail (317)
API, booking tests, part 4:          Test Files  15 passed (15)   Tests  280 passed (280)
made-up venues (tests/fake-venues):  Test Files  1 passed (1)     Tests  58 passed (58)
cost-map check script:               exit 0
```

The four parts are the 60 API test files that name a booking, with the cost-map test among them. The 2 "expected fail" are older. Types and lint: clean for `services/agents`, `services/notify` and `apps/api`.

Older tests that changed:

- `stop-beside.test.ts`: four replies that ask for a message and no call were expected to wait for the desk. They are now a yes, and still wait when there is no reader. This is major 2.
- `pxagent3-stop-and-unread.test.ts`: one of those four stood in a table of unread replies. A line for a machine stands there now, and the yes has its own test.
- `templates.test.ts`: the new notice was added.

Not run: SQL, admin, web and phone tests, and API files that do not name a booking. None of their files changed.

## Done when, line by line

- 1, major 1: yes.
- 2, major 2: yes, and no stop of the net is lost.
- 3, major 3: yes, also at the hard stop.
- 4, the four minors: yes. What is left of minor 1 is a true row.
- The table before and after, and the counts, are here: yes.
- Pushed: yes. No test runs any more: yes. The local database is stopped.

## Known limits

1. Only a pretend reader was used. How a real host reads these replies is not known. The row "must be done before any real venue" now names the net too.
2. A reader whose answer can never be used is asked again every five minutes without end. No stop is lost, but it costs readings. New row.
3. A reply left to a person still shuts the venue for every group until staff have a button.
4. The screens were checked by their words in tests, not by eye.

## Left

Land it, after the check named at the top.

## Founder said

Nothing was typed in this session.
