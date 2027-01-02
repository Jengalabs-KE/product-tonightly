# pxagent3: the booking desk reads a venue's answer, check of the sixth repair alone (round 7, the last)

Reviewed commit: `26c53f7d2` (branch of `pxagent3-fix6`), against `39af63275` and `origin/main` at `780db35d6`. It already holds that main.
Blockers: 0
Majors: 1 by the brief's measure (older; main does the same, and more often)
Minors: 3
Tests: pass
Verdict: may it land: **yes**, with the booking switch off and the rows below added. The major must be fixed before any real venue.

Why yes with a major open: with the switch off this reaches no real venue. Nothing that the code before read right is now read wrong, and no stop is lost with a good reader, half an answer or none. Of my 170 plain answers main shuts the venue on 54, the code before on 50, this on 17. A fix was tried: it brings 17 to 0 and loses no stop.

The checker did not write the code. Made-up data and a pretend reader only, on a local throw-away database. Nothing was sent.
"Seen" means run through the reply reader, or through the real routes and worker. "Read" means from the code only. The repository is public, so triggers are given by their kind.

## 1. The two majors of round 6

| Finding | Its own kind of trigger | Near forms | Closed? |
| --- | --- | --- | --- |
| Major 1, a line that the cleaner takes out beside an everyday word of the stop list | 12 that the code before shut on: **0 shut**, 12 wait | 10: **0 shut**, 10 wait (before: 5 shut) | **Yes** (Seen) |
| Major 2, a reply that opens with "stop by", "stop over", "stop looking" and holds such a word | 22: **0 shut**, 10 read right, 12 wait (before: 12 shut) | 32 that open with "stop" in another sense: 13 read right, 2 wait, **17 shut** (main: 32 shut) | **Yes for its own kind. No for near forms**: major 1 below |

In 22 more replies written for major 1 the cleaner took out too little to set it off. 19 were read right and 3 wait, as before.

## 2. My own replies

336 replies, each once: 166 with a stop, 170 without. English, Swahili and mixed. The first 255 (131 with a stop) were written before I opened a test or the change; I had read the hand-over and round 6. The other 81 were written after I read the change and aim at its edges, so their rates are worse than in everyday use. In the "good reader" row the reader says "yes" when it is not shown every word, which is the hard case.

| Stops held (stop or unread), of 166 | Main | Before (`39af63275`) | Now |
| --- | --- | --- | --- |
| Good reader | 131 | 166 (160 stop, 6 unread) | **166** (146 stop, 20 unread) |
| Half: 22 kinds of answer that is cut, empty or broken | 47 | 166 each | **166 each** |
| No reader: down, no host, or the day's limit is used up | 134, 47, 47 | 166 each | **166 each** |
| A clean answer that is wrong | 47 | 56 | 55 |

| Plain answers, of 170, good reader | Main | Before | Now |
| --- | --- | --- | --- |
| Read right | 97 | 112 | **114** |
| Shut the venue as a stop | 54 | 50 | **17** |
| Wait for the desk | 0 | 8 | 39 |
| Read as something else | 19 | 0 | 0 |

- **Is a stop ever lost?** Not with a good reader, half an answer or none. With a reader that answers cleanly and wrong, yes, as before. One more than before: a headline opening with a stop in words on no list. That is a row by the brief.
- **Is a venue shut by a word that is no stop?** Yes, 17, all of one kind: major 1 below. The code before and main shut on all 17 too.
- **How many wait for the desk that were read right before?** None. All 31 that newly wait shut the venue before. 8 that main reads right wait here.
- In everyday answers with no odd line and no "stop" in front (72): all 72 are read right.

The counts of the hand-over for its own 305 replies were run again on all three versions. Each number is right.

## 3. Older tests that were changed

None is weaker than "the stop is held". I broke the code on purpose in three ways and looked at which tests turn red.

| Changed tests | Asks now for | Red when the code loses the stop? |
| --- | --- | --- |
| `stop-beside.test.ts`, 4 | stop or unread | Yes, all 4 |
| `stop-words.test.ts`, 4 | stop or unread, and no reader asked | Yes, all 4 |
| `reply-own.test.ts`, 10 | stop or unread, with a reader that reads wrong | Yes, all 10 |
| `reply-net.test.ts`, 5 | stop or unread, with no reader | **No**: minor 2 |
| API, the changed row | unread, the desk asked, nothing goes | Yes, and it is strict |

On the code before, all 514 tests of the four changed files pass too, so no change hides a new fault.

## 4. Two jobs and one reply

40 orders of my own, on three texts: "stop by" with a stop beside it, a line taken out with a stop that can be seen, and "stop over" with a stop in words on no list. The other job reads a yes, a no, a question, a broken answer, or is down; either job finds the stop; either is saved first. In all 40 the stop stands. After it nothing goes to the venue, and a new request is refused. The 20 orders of the fourth repair pass too.

## 5. What the screen says

Eight everyday answers through the real worker, with a good reader. One is read right and another group can ask the venue afterwards. Four of the two old majors wait, and the screen says that our team is checking, which is so. Three near forms of major 2 shut the venue: the organiser reads that it takes no messages from Plansy, which is not so, and another group is refused.

## Majors

**1. major by the brief's measure. Other everyday openings with "stop" still shut the venue at once, and two sentences say that they do not. (Seen)** Older. Main too: **yes**, main shuts on every reply that opens with the word.
- Where: `services/agents/src/booking/reply.ts:184` (`STOP_FIRST`), the line that this repair rewrote.
- Trigger: a welcome that opens with "stop" and another small word of place or time, a place with its own name, a thing that is called a stop, or a short question on no list. 17 of my 170. No word of the stop list is needed beside it.
- Result: a stop at once, by the fixed rules, with any reader or none. The venue is shut for every group.
- The sentences: `services/agents/src/booking/DESIGN.md` says that "a place to stop" is no stop by the fixed rules, "whatever stands beside" it. The hand-over says under its minor 1 that such a place no longer shuts the venue. Both hold only for the places on the list.
- Smallest fix: put these small words on the same list, so the reader is asked. If it finds no stop, the word "stop" itself keeps the reply for the desk, so no stop rests on the reader alone.
- Tried: yes, one line, together with the fix of minor 1. All 17 wait for the desk. Every count of held stops stays the same, also with a reader that reads wrong. The only tests that turn red are the 4 of minor 1. The API tests were not run with it.

## Minors

1. **minor, new. A plain stop about sending a message waits for a person, though the reader could read it. (Seen)** `reply.ts:322` (`onlyForDesk`) looks at the words left by the strict cleaner. But a line about sending a message is shown to the reader. So the comment there ("no reader sees them") and the sentence in `DESIGN.md` that the reply goes "to the desk at once" are not exact. Nothing is lost: the reply is held. 4 of my 166 stops. Fix: look at `shown.text` in place of `shown.kept`. Tried: the 4 become a stop, no stop is lost, and 4 tests turn red only because they ask that no reader is called.
2. **minor, new. Five changed tests can hardly fail. (Seen)** `services/agents/src/booking/reply-net.test.ts`, the five "with no reader": without a reader every reply that the fixed rules do not know is unread. Ask them with a reader that reads wrong too. I did: all five are held.
3. **minor, new. More replies wait for a person. (Seen)** 39 of my 170, 8 before; 112 of the repair's own 184. The repair's row covers it. The button for staff is needed before any real venue.

## 6. Tests

New tests are red without their change, and the counts are those of the hand-over:

```
new tests on the old reader, agents reply-desk:   Tests  120 failed | 60 passed (180)
new tests on the old reader, API:                 Tests  3 failed | 86 skipped (89)
```

The 60 that pass are guards, as the hand-over says.

On the change, each API line on its own fresh database (all 175 migrations):

```
services/agents, whole:                       Test Files  69 passed (69)   Tests  3997 passed (3997)
API pxagent3-stop-and-unread:                 Test Files  1 passed (1)     Tests  89 passed (89)
API pxagent3-venue-told, pb5-tilly-booking:   Test Files  2 passed (2)     Tests  53 passed (53)
API pf25-booking-handoffs:                    Test Files  1 passed (1)     Tests  38 passed (38)
made-up venues (tests/fake-venues):           Test Files  1 passed (1)     Tests  58 passed (58)
my own API tests, 20 orders:                  Test Files  1 passed (1)     Tests  20 passed | 117 skipped (137)
my own API tests, 20 orders and 8 screens:    Test Files  1 passed (1)     Tests  28 passed | 109 skipped (137)
```

With both trial fixes, the booking tests of agents: 4 failed, 2249 passed (2253). The 4 are named under minor 1.
Types: clean for `services/agents` and `apps/api`. Lint: clean for the booking folder and the changed API file.
The join with main is whole: main at `780db35d6` is inside the branch, and the join is file for file what git makes by itself. Main had not moved when I finished.
`scripts/db-start.sh` made the network that was missing and started the database here, with no help by hand.
My own tests, replies and trial fixes are on no branch.

## Not checked

- A real host: how it reads these words, and how often it is wrong.
- The other API files, SQL, admin, web and phone tests. None of their files changed. The screen words were read from the API, not seen by eye.
- The trial fixes against the API tests.
- The 320 replies of the fifth repair by their own counts. Their tests pass in the agents run.
- The founder's yes that the hand-over takes from its brief. I did not look for it beyond the decisions file, where I found no such numbers.

## Rows for docs/OPEN-ITEMS.md

| From | Where | What | Weight |
| --- | --- | --- | --- |
| pxagent3 round 7 (2 January 2027), major 1 | `.review/pxagent3-r7.md`; services/agents/src/booking/reply.ts (`STOP_FIRST`); services/agents/src/booking/DESIGN.md | A welcome that opens with "stop" and a small word of place or time that is not on the list, a named place, or a short question counts as a stop at once. The venue is shut for every group. Put these words on the list, so the reader is asked and the reply waits for the desk: one line, tried, no stop is lost. Correct the sentence in DESIGN.md. Main does the same today. **Must be fixed before any real venue.** | major |
| pxagent3 round 7 (2 January 2027), minor 1 | services/agents/src/booking/reply.ts (`onlyForDesk`); DESIGN.md | A plain stop about sending a message goes to the desk, and the reader that is shown the line is not asked. Use `shown.text` in place of `shown.kept`, and let four tests allow a reader. Correct the comment and the sentence. | minor |
| pxagent3 round 7 (2 January 2027), minor 2 | services/agents/src/booking/reply-net.test.ts | Five tests of a stop "with no reader" can hardly fail. Ask them with a reader that reads wrong too. | minor |

The rows of round 6 for major 1, major 2 and minors 2 and 4 are closed by this repair. Its minor 1 is closed for the openings on the list; the rest is the first row above.
