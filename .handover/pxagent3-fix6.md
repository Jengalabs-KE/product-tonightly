# pxagent3-fix6: an everyday word waits for the desk, and does not shut the venue

Status: finished
Kind: fix, after `.review/pxagent3-r6.md` (copied in, read whole). Model and effort: the ones the brief set (the name is left out of the repository).
Base: `39af63275` joined with `origin/main` at `780db35d6`, no clash. The branch name does not follow decision 146: please rename it when you land it.
The booking switch stays off. Made-up venues and a pretend reader only. No model call, nothing sent, no migration, no new package.
The founder's yes (orders 324 and 336) is taken from the brief; it is not in this repository.

## What changed

**Major 1** (`services/agents/src/booking/reply.ts`, `readReply`). Words that the cleaner takes out never make a stop by themselves. If they may be one and the reader cannot see them, the reply goes to the desk at once and no reader is asked. If the reader can see other such words, it is asked: a stop it finds counts, all else waits for the desk.

**Major 2** (the same file, `readReplyByRules`). "Stop by", "stop over", "stop looking" and the like are no stop by the fixed rules, whatever stands beside them. The reader is asked. If it finds no stop and a word of the stop list stands there, the reply waits for the desk. A near fault of the same kind is mended too: "us", "me", "this" or "here" later in such a sentence made it a stop at once.

**Minors**
- 1, done: a headline, a question that starts with the word, and a place to stop that was on no list no longer shut the venue. The headline is read; the other two wait for the desk.
- 2, done: the sentences in `DESIGN.md` and above `mayAskToStop` say what the code does.
- 3, a row: some plain answers still wait. New row in `docs/OPEN-ITEMS.md`, beside the one of pxagent3-fix5.
- 4, done: `scripts/db-start.sh` no longer stops when the local network does not exist yet. One line changed. Its network part was run by itself, both ways: the old one stops, the new one makes the network.

## The counts

305 replies of my own (`reply-desk.fixtures.ts`): 121 with a stop, 184 without; English, Swahili and mixed. All were written and pushed before any change to the code (265, then 40 more). They aim at the two majors, so the rates are worse than in everyday use. The checker's 437 are on no branch; these follow their kinds as the report tells them, with its five odd forms (very long, our own marks, hidden text, a guest's name, odd letters) as tests. "Held" is a stop, or unread so that nothing goes.

| Stops held, of 121 | Main | Before (`39af63275`) | Now |
| --- | --- | --- | --- |
| Good reader | 65 | 121 (118 stop, 3 unread) | **121** (84 stop, 37 unread) |
| Half an answer, 11 kinds | 47 each | 121 each | **121 each** |
| No reader: the day's limit is used up | 47 | 121 | **121** (13 stop, 108 unread) |
| No reader: down | 69 | 121 | **121** |
| A clean answer that is wrong | 47 | 90 | 90 |

| Plain answers, of 184, good reader | Main | Before | Now |
| --- | --- | --- | --- |
| Read right | 83 | 68 | **72** |
| Venue shut by a word that is no stop | 60 | 114 | **0** |
| Wait for the desk | 0 | 2 | 112 |
| Read as something else | 41 | 0 | 0 |

By kind, now (good reader):

| Kind | Number | Shut: main | Shut: before | Shut: now | Read: main | Read: before | Read: now |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Major 1, a line taken out beside an everyday word | 60 | 0 | 57 | **0** | 21 | 1 | 1 |
| Major 2, opens with "stop by" and the like | 50 | 50 | 47 | **0** | 0 | 3 | 3 |
| Minor 1, three more openings | 10 | 10 | 10 | **0** | 0 | 0 | 4 |
| Ordinary answers | 64 | 0 | 0 | **0** | 62 | 64 | 64 |

With no reader none of the 184 shuts the venue either (main 60, before 114).

The 320 replies of the fifth repair, run again: all 121 stops are held in every row, as before; 183 of 199 plain answers are read and 16 wait, as before; none shuts the venue. With a wrong reader 74 are held, as before.

On the first run of the change 2 of my 50 "stop by" replies still shut the venue. That was the near fault named under major 2. So its "0" is not fully unseen.

## Older tests that were changed

Each holds a stop that is meant. Each now asks for "stop or unread" in place of "stop". None guarded a plain answer. No other older test changed.

The 13 that the report speaks of (major 1). In all of them the words that ask for the stop stand in a line that the cleaner takes out, so no reader sees them and only the wide list could tell:
- `stop-beside.test.ts`, "words that no reader sees", 4: a refusal, a yes and a deposit with the stop on the next line, and one that wants neither calls nor messages.
- `stop-words.test.ts`, the group "emptied", 4: a stop alone, a stop said twice, one after a refusal, one after a question. That no reader is asked is still tested.
- `reply-net.test.ts`, "with no reader", 5: a yes or a refusal with a wish for no calls and no messages (4), and one that says a further message is blocked.

Nine for major 2, as the report foresaw: `reply-own.test.ts`, "major 3", the group `STOP_LATER`: ten replies in one test, and one of them was still green. They open with "stop" in another sense and ask for a stop later. They asked for a stop by the fixed rules; they now ask for "stop or unread", with a reader that reads wrong, which is the hard case.

One API test, which the report had not tried: `pxagent3-stop-and-unread.test.ts`, "a stop beside another answer", the row with words that the cleaner takes out. It now expects unread and the desk asked. That no note, answer or nudge goes is still tested, unchanged.

## Tests

Red first, the new tests on the old reader:

```
agents reply-desk:                              Tests  120 failed | 60 passed (180)
API, two new tests and the changed row:         Tests  3 failed | 86 skipped (89)
```

The 60 that pass on the old reader are guards: stops held, ordinary answers, and a few plain answers that were not shut before.

At the end, on the final code. Each API line ran on its own fresh local database (all 175 migrations):

```
services/agents, whole:                      Test Files  69 passed (69)   Tests  3997 passed (3997)
API pxagent3-stop-and-unread:                Test Files  1 passed (1)     Tests  89 passed (89)
API pxagent3-venue-told, pb5-tilly-booking:  Test Files  2 passed (2)     Tests  53 passed (53)
API pf25-booking-handoffs:                   Test Files  1 passed (1)     Tests  38 passed (38)
made-up venues (tests/fake-venues):          Test Files  1 passed (1)     Tests  58 passed (58)
```

Types: clean for `services/agents` and `apps/api`. Lint: clean for the booking folder and the changed API file.
Not run: the other API files, SQL, admin, web and phone tests. None of their files changed.

## Done when, line by line

- 1, major 1: yes. It waits for the desk, and the screen says that our team is checking (API test).
- 2, major 2: yes, with the same API test for the screen.
- 3, the minors: 1, 2 and 4 done, 3 is a row.
- No stop lost with a good reader, half an answer or no reader: yes, in both sets.
- 300 of my own beside main's counts: yes, 305.
- Plain answers read, no fewer than now: yes, 72 (68 before), and 183 (183 before).
- Each new test red without its change: yes, but for the guards named above.
- Counts here, pushed, and no test runs any more: yes. The local database is stopped.

## Known limits

1. More replies wait for a person: 112 of my 184 plain answers, nearly all of the two kinds. Each keeps the venue waiting for every group until staff have a button (row "round 2, minor 6"). That button matters more now.
2. A real stop in a line that the cleaner takes out also waits for a person: 37 of my 121 (3 before). Nothing goes to the venue meanwhile. Some of these also hold a stop in words that the reader could have seen; it is not asked when only the hidden part is on the list.
3. Of the major 1 kind, main reads 21 of 60 right and this reads 1. Main does not hold all stops of that kind.
4. Only a pretend reader was used. A stop in words that no list knows rests on the reader alone: if it reads cleanly and wrong, 31 of my 121 are lost, as before. Row "pxagent3-fix3".

## Left

The one check after this repair, then landing.

## Founder said

Nothing was typed in this session.
