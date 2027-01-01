# pxagent3: the booking desk reads a venue's answer, short check of the last repair (round 6)

Reviewed commit: `39af63275` (branch of `pxagent3-fix5`), against `882dcd20e` and `origin/main` at `14a90f3ab`. It already holds that main.
Blockers: 0
Majors: 2 by the brief's measure (one is the rest of round 5's major 1; one is new since `882dcd20e`, and main has it too)
Minors: 4
Tests: pass
Verdict: may it land: **yes**, with the booking switch off and the rows below added. Both majors must be fixed before any real venue.

Why yes with two majors open: with the switch off this reaches no real venue and no real booking. No stop is lost with a good reader, half an answer or none. Main loses 61 of my 196 stops with a good reader, and shuts more venues by mistake (28 of 241, here 18). A two-line fix was tried for major 2, and a one-line fix for major 1.

The checker did not write the code. Made-up data and a pretend reader only, on a local throw-away database. Nothing was sent.
"Seen" means run through the reply reader, or through the real routes and worker. "Read" means from the code only. The repository is public, so triggers are given by their kind.

## 1. The three majors of round 5

| Finding | Its own kind of trigger | Near forms | Closed? |
| --- | --- | --- | --- |
| Major 1, a welcome message beside an everyday word shuts the venue | 11 of 11 read right | 15: 1 read right, 10 wait, **4 shut the venue** | **In part** (Seen). Closed when the line about a message is on the everyday list. Open beside a line that is not: major 1 below |
| Major 2, a plain refusal beside an everyday phrase that the cleaner takes out | 16 of 16 read right | 18: 5 read right, 9 wait, **4 shut the venue** | **In part** (Seen). Same gap: major 1 below |
| Major 3, a stop later in a reply that opens with "stop" | Counts at once when its words are on the stop list | 16 that open with "stop": with a reader that reads wrong 11 are held, 4 before, 16 on main. 15 with a link or "stop" elsewhere: 2 held, 1 before, 9 on main | **Yes for words on the list** (Seen). The rest needs a clean but wrong reader, so it is a row. The way it was closed brings major 2 below |

## 2. My own replies

437 replies, each once: 196 with a stop, 241 without. English, Swahili and mixed. All were written before I opened a test. The first 304 (140 with a stop) were written before I read the change too. The other 133 were written after I read it, and aim at its edges, so their rates are worse than in everyday use.

| Stops held (stop or unread), of 196 | Main | Before (`882dcd20e`) | Now |
| --- | --- | --- | --- |
| Good reader | 135 | 196 (181 stop) | **196** (187 stop, 9 unread) |
| Half: 14 kinds of answer that is cut, empty, broken or only in part | 32 each | 196 each | **196 each** |
| No reader: down, no host, or the day's limit is used up | 139, 32, 32 | 196 each | **196 each** |
| A clean answer that is wrong | 32 | 45 | 47 |

On main, a reader that is down is tried again, so those replies count as held there.

| Plain answers, of 241, good reader | Main | Before | Now |
| --- | --- | --- | --- |
| Read right | 175 | 184 | **202** |
| Shut the venue as a stop | 28 | 27 | **18** |
| Wait for the desk | 0 | 30 | 21 |
| Read as something else | 38 | 0 | 0 |
| Read right with no reader | 77 | 8 | 8 |

In the first 164 plain answers alone: 160 read right, 1 waits, 3 shut the venue. Main shuts 11 of those and the code before 5.

- **Is a stop ever lost?** Not with a good reader, half an answer or no reader. I also tried a very long reply, one with our own marks in it, hidden text, a guest's name, and odd letters: none is lost. With a reader that answers cleanly and wrong, yes. 12 stops that main catches at once are lost to such a reader, and 6 that the code before caught.
- **Is a venue shut by a word that is no stop?** Yes, 18: 8 are major 1, 7 are major 2, and 3 open with "stop" in a sense that is on no list (minor 1).
- **Is an answer that main reads right left unread?** 9 that main reads right are not read right here: 4 wait for the desk and 5 shut the venue (major 1). 36 go the other way.

## 3. Two jobs and one reply

32 orders of my own, on a text that holds an everyday phrase, a welcome message, an everyday "stop" and a stop in words on no list. The other job reads one of five answers, a broken one, a cut one, or is down; either job finds the stop; either is saved first. In all 32 the stop stands. After it nothing goes to the venue: not at the next timer, a withdraw or the hard stop, and a new request is refused. The repair's own 20 orders pass too.

## 4. What the screen says

Ten everyday answers through the real worker, with a good reader. Five are read right, and another group can ask the venue afterwards. Two wait, and the screen says that our team is checking, which is so; another group is refused until it is done. Three shut the venue: the organiser reads that it takes no messages from Plansy, which is not so, and another group is refused. Those three are majors 1 and 2.

Minors 1 and 3 of round 5 are closed (Seen, by the repair's tests, which I read).

## Majors

**1. major by the brief's measure. A plain answer can still shut the venue, when one line is not on the everyday list. (Seen)** The rest of round 5's majors 1 and 2. The same before. Main too: **no**; main reads 5 of the 8 right and asks again for the other 3.
- Where: `services/agents/src/booking/reply.ts:320` (`stopTakenOut && !shown.whole`).
- Trigger: the reply has a line that the cleaner takes out and that is not on the closed list: an unusual way to speak of sending a message or email, new instructions worded another way, the writer saying who they are. It also holds a word of the wide stop list in an everyday sense: spam, a wrong number, bookings or guests that are not accepted by text or email. 8 of my 241.
- Result: a stop at once. The reader is never asked. The request ends and every other group is refused. The open row of the repair says that such an answer waits for a person. That is not so for these.
- Smallest fix: leave such a reply unread for the desk in place of a stop. Nothing goes to the venue then either.
- Tried: yes, one line, on top of the fix of major 2. All 8 wait for the desk, and all 196 stops are still held with a good reader, half an answer or none. 13 more older tests turn red. Not each was looked into. The price: a real stop of this kind then waits for a person, and staff have no button yet (the row "round 2, minor 6").

**2. major by the brief's measure. A reply that opens with "stop by" and the like shuts the venue when it also holds an everyday word of the stop list. (Seen)** New since `882dcd20e`, which reads all 7 right. Main too: **yes**, main shuts on every reply that opens with "stop".
- Where: `services/agents/src/booking/reply.ts:192` (`readReplyByRules`, the part with `mayAskToStopStill`).
- Trigger: a welcome that opens with "stop by", "stop over" or "stop looking", and then says not to come late, not to trouble with a deposit, that no text is needed first, or that bookings are not taken by text. 7 of my 241.
- Result: a stop at once, by the fixed rules, with any reader or none. The same as in major 1.
- Smallest fix: take that part out of the fixed rules. Ask the reader, and if it finds no stop, leave the reply to the desk (the line `const doubt`). So the stop does not rest on the reader alone, which was round 5's point.
- Tried: yes, two lines. The 7 wait for the desk. No count of held stops changes, also not with a reader that reads wrong. The nine tests that ask for a stop by the fixed rules must then ask for "stop or unread". The API part passes.

## Minors

1. **minor, older. Three everyday openings with "stop" still shut the venue. (Seen)** A headline, a question that starts with the word, a place to stop that is not on the list. `reply.ts:182` (`STOP_FIRST`). By the measure it is a major too, but main and the code before do the same, and a reply that starts with this word is best taken at its word. Add the first two to the list. Not tried. Main too: yes.
2. **minor, new. Two sentences about the code are not so. (Read)** `services/agents/src/booking/DESIGN.md`: "no word is counted as a stop before it has read it, whatever the reply opens with"; the fixed rules do so for replies that open with "stop" or hold "unsubscribe", as its own third point says. And the comment at `mayAskToStop` says that the list only tells a stop from words that no reader will see; now the fixed rules use it too. The fix of major 2 makes both nearly right.
3. **minor, new. Some plain answers still wait for the desk. (Seen)** 21 of 241. 20 of them are from the second part. The repair's own row covers them.
4. **minor, older, not part of this change. (Seen)** `scripts/db-start.sh` stops with an error when the network of the local database does not exist yet, with the tool version on this machine. I made the network by hand.

## 5. Tests

New tests are red without their change, and every count of the hand-over that I ran again is right:

```
new tests on 882dcd20e, agents reply-own:      Tests  91 failed | 62 passed (153)
new tests on 882dcd20e, API pxagent3-fix5:     Tests  2 failed | 1 passed | 84 skipped (87)
```

Those that pass are guards, as the hand-over says. No older test was changed: the repair adds two files and three API tests.

On the change, each API line on its own fresh database (Postgres 17, all 172 migrations):

```
services/agents, whole:                       Test Files  66 passed (66)   Tests  3727 passed (3727)
API pxagent3-stop-and-unread:                 Test Files  1 passed (1)     Tests  87 passed (87)
API pxagent3-venue-told, pb5-tilly-booking:   Test Files  2 passed (2)     Tests  53 passed (53)
API pf25-booking-handoffs:                    Test Files  1 passed (1)     Tests  38 passed (38)
made-up venues (tests/fake-venues):           Test Files  1 passed (1)     Tests  58 passed (58)
my own API tests (32 orders, 10 screens):     Test Files  1 passed (1)     Tests  42 passed | 87 skipped (129)
```

With the trial fix of major 2: API pxagent3-stop-and-unread 87 passed (87).
Types: clean for `services/agents` and `apps/api`. Lint: clean for the booking and guardrails folders.
My own tests and trial fixes are on no branch.

## Not checked

- A real host: how it reads these words, and how often it is wrong.
- The other API files that name a booking, notify, SQL, admin, web and phone tests. None of their files changed in this repair. The screen words were read from the API, not seen by eye.
- The trial fix of major 1 against the API tests, and each older test that it turns red.
- The exact texts of round 5: they are on no branch. I wrote new ones of the same kinds.
- Nilay's yes to list 170, which the hand-over asks to confirm before landing. I found no record of it in the repository.

## Rows for docs/OPEN-ITEMS.md

| From | Where | What | Weight |
| --- | --- | --- | --- |
| pxagent3 round 6 (1 January 2027), major 1 | `.review/pxagent3-r6.md`; services/agents/src/booking/reply.ts (`readReply`, `stopTakenOut`) | A plain answer with a line that the cleaner takes out and that is on no everyday list, beside an everyday word of the stop list (spam, a wrong number, no bookings by text), counts as a stop at once. The venue is shut for every group. Leave it unread for the desk instead: one line, tried, no stop is lost. Do it with the button for staff (round 2, minor 6). **Must be fixed before any real venue.** | major |
| pxagent3 round 6 (1 January 2027), major 2 | `.review/pxagent3-r6.md`; services/agents/src/booking/reply.ts (`readReplyByRules`) | A welcome that opens with "stop by" and holds an everyday word of the stop list counts as a stop at once. The venue is shut for every group. Ask the reader, and leave the reply to the desk if it finds no stop: two lines, tried, no stop is lost. Main does the same today. **Must be fixed before any real venue.** | major |
| pxagent3 round 6 (1 January 2027), minor 1 | `.review/pxagent3-r6.md`; services/agents/src/booking/reply.ts (`STOP_FIRST`) | Three everyday openings with "stop" in another sense still count as a stop. Add them to the list. | minor; before any real venue |
| pxagent3 round 6 (1 January 2027), minor 2 | services/agents/src/booking/DESIGN.md; services/agents/src/booking/reply.ts (`mayAskToStop`) | Two sentences say that no word counts before the reader has read it. The fixed rules do count some. Correct them with major 2. In the row of pxagent3-fix5 about the closed lists, add that some such answers shut the venue. | minor |
| pxagent3 round 6 (1 January 2027), minor 4 | scripts/db-start.sh | The script stops when the local network does not exist yet, with a newer version of the tool. Create the network first. | minor |

The rows of round 5 are closed by this repair, but for what the two majors above keep open.
