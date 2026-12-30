# pxagent3-fix3: a venue's stop is never read as something else and never lost

Status: finished
Kind: fix, the one more repair allowed by the owner (list 136), after `.review/pxagent3-r3.md` (copied in, read whole). Model and effort: the ones the brief set (the name is left out of the repository; the effort is medium by the brief, the session cannot read its own setting).
Base: `a4754256b`, joined with `origin/main` at `c4c1100`, without a clash. The branch name does not follow decision 146: please rename it when you land it.
The booking switch stays off. Made-up venues and a pretend reader only. No model call, nothing sent, no database step, no new package.

## What changed

**Major 1, closed.** `services/agents/src/booking/reply.ts`. The question is turned round. For each answer the fixed rules have a closed list of words. They read a reply only when every word of it is on that list. This holds for a yes, a no, "full", a question, another time, the waiting list and a deposit. One other word, and the reader gets the reply. So no list of stop words has to be complete.

- A line that the cleaner took out counts as something written. If it may ask us to stop, it is a stop. If not, the reader still looks for a stop in the rest; without one, the reply stays unread for the desk. The same holds for a reply that is too long to show.
- No reader, or the daily cap is used up: the reply stays unread.
- The older booking agent (`agent.ts`) hands an unread reply to an open request to a person. It no longer writes back to the venue.

**Major 2, closed.** `keepReading` in `apps/api/src/modules/bookings/agent/venue-word.ts`. A stored stop is never replaced. The job that comes second with another reading is told that it is a stop, so its booking obeys it too.

**Minor 1, closed.** A yes that asks for a message and no call is no stop any more. It stays unread for the desk. The venue still waits until then (row "minor 6" of round 2, made longer).

**Minor 2, closed.** While a reader has another group's reply, a new request is refused with "Tilly can't message this venue just now. Try again in a minute." When words wait longer, or nobody can read them, the older sentence stands.

**Minor 3, closed.** The test holds the timers and withdraws the request first. It passes at every hour.

Changed words: only the one new sentence of minor 2.

## What it costs: plain answers that now need one reading more

Counted over the 625 made-up replies of the repository (300, 300 and 25), before and after:

| | Before | Now |
| --- | --- | --- |
| Read by the fixed rules | 193 | 147 |
| Of these, read wrongly | 11 | 0 |

So 46 replies go to the reader that did not before. 35 of them were read right: that is the cost, about 6 in 100. The other 11 were read wrongly. In the table of 96 replies, 6 plain answers go to the reader now.

## The replies

- The 28 replies of the review are on no branch, and the report gives only their kind. So they could not be run. I wrote 28 new ones of the same kind: a refusal, and a stop in words that are not on the list. The report's second kind, the line taken out, has its own table.
- The 96 of `stop-words.test.ts`: all pass.
- New in `stop-beside.test.ts`: those 28, then 62 more beside every kind of answer, 10 with a line taken out, and 4 that want no call. English, Swahili and mixed. A test holds that the list of stop words knows none of the 90.
- Each of the 90 stops is also put before, after and under each of the 90 answers. The rules read none as an answer.
- The pretend reader is honest: it says "stop" only when it is shown the words that ask for it.

## Tests

Red first, new tests on the old code:

```
agents stop-beside + stop-words + 300 replies:   Tests  114 failed | 127 passed (241)
API pxagent3-stop-and-unread, whole old code:    Tests  11 failed | 40 passed (51)
API, only the old rules and the old keepReading: Tests  8 failed | 4 passed | 39 skipped (51)
300 replies, "what the rules read is right":     Tests  2 failed | 22 passed (24)
```

New tests that are green on the old code, on purpose:

- Agents, 11: two that check the table itself, two stops that already counted, and seven plain answers that must stay free.
- API, 4 in the third run: "NO then STOP", "YES then STOP", "NO first, STOP at the same moment" and "two jobs, no then stop". The later stop won before as well.

At the end, on the final code. Each API part ran on its own fresh database, built from all 171 migrations:

```
services/agents, whole (booking, cost map, cost-map script):  Test Files  64 passed (64)   Tests  3430 passed (3430)
services/notify, whole:                                       Test Files  18 passed (18)   Tests  292 passed (292)
API, booking tests, part 1:                                   Test Files  19 passed (19)   Tests  377 passed (377)
API, booking tests, part 2:                                   Test Files  19 passed (19)   Tests  543 passed | 2 expected fail (545)
API, booking tests, part 3:                                   Test Files  19 passed (19)   Tests  358 passed (358)
API cost map:                                                 Test Files  1 passed (1)     Tests  1 passed (1)
made-up venues (tests/fake-venues):                           Test Files  1 passed (1)     Tests  58 passed (58)
```

The three parts are the 57 API test files that name a booking. The 2 "expected fail" are older. Types and lint: clean for `services/agents`, `services/notify` and `apps/api`.

Between 12:00 and 13:00: the session ran at another hour, so the test's clock was set to agree with the database's, as it does in that hour.

```
the old test of minor 3:            Tests  1 failed | 38 skipped (39)
the whole file as it is now:        Tests  1 failed | 50 passed (51)
the one that failed, hour mended:   Tests  4 passed | 47 skipped (51)
```

The one failure was the trick's own: that test counts hours back from noon, and the clock stood at 14:50. With its "7am" set to a true early hour it passes.

Older tests that changed:

- `stop-words.test.ts`: six replies lost the mark "read by the rules alone". Their right answer is the same.
- `venue-replies-300.test.ts`: the list of known wrong readings is empty now (it had two). One new test: what the rules read is always right.
- `pxagent3-stop-and-unread.test.ts`: two refusals now also check the words. Minor 3 as above.

Not run: SQL, admin, web and phone tests, and API files that do not name a booking. None of their files changed.

## Done when, line by line

- Major 1 closed with tests: yes. The review's own 28 replies could not be had; see above.
- Major 2 closed with tests, both orders, also at the same moment: yes.
- Minors 1, 2 and 3 closed: yes.
- The counts are here: yes.
- Rows true: yes. One row longer, one row new.
- Pushed: yes. No test runs any more: yes. The local database is stopped.

## Known limits

1. The tests prove that a stop reaches the reader. They do not prove that a real host reads it right. This is the new row: it must be done before any real venue.
2. More replies now wait when the reader is down, and staff still have no button to mark words as read (minor 6 of round 2).
3. A line taken out that is no stop also shuts the venue until the desk has looked. Before, the venue was asked for YES or NO.
4. A reply that starts with "stop" is still a stop at once, also "Stop worrying, the table is yours". Older, and on the safe side for the venue.
5. "In a minute" is said for the first minute only. If the reader is then found to be down, the older sentence comes.

## Left

Land it. Nothing else is open in this piece.

## Founder said

Nothing was typed in this session.
