# pxagent3-fix5: the reader is asked first, everyday phrases are read, and a later stop counts at once

Status: finished
Kind: fix, after `.review/pxagent3-r5.md` (copied in, read whole). Model and effort: the ones the brief set (the name is left out of the repository; the session cannot read its own effort setting).
Base: `882dcd20e` joined with `origin/main` at `14a90f3ab`, no clash. The branch name does not follow decision 146: please rename it when you land it.
The booking switch stays off. Made-up venues and a pretend reader only. No model call, nothing sent, no database step, no new package.

**To check before landing:** the brief ties this repair to Nilay's yes to list 170. I found no record of that yes in the repository. I took the brief itself as the go-ahead, as the fourth repair did with list 158.

## What changed

**Major 1** (`services/agents/src/booking/reply.ts`). When the reader can see the whole reply it is asked first, whatever the first word is. If it finds no stop, the desk rule looks again. Everyday words that are no stop (when the kitchen ends, enough seats, money that should not be sent, and a few more) are on a closed list, and then the reader's answer counts. All else waits for the desk.

**Major 2** (the same file, and a small option in `guardrails/untrusted.ts`; web pages are cleaned as before). The everyday phrases that the cleaner takes out are shown to the reader, from a closed list. Every answer counts but a yes, which waits for the desk. An answer also waits when other words in the reply are about us, our messages or an end for good. Words to a machine are still taken out.

**Major 3.** A reply that opens with "stop" in another sense counts as a stop at once when its other words may ask for one. A reply with a link to unsubscribe and such words is not believed when the reader sees no stop: it waits for the desk.

**Minor 1, closed.** A booking that ended before the venue's words were read still says that the venue wrote back, also when they are read later (`store.ts`, `wroteForScreen`).
**Minor 3, closed.** After the desk's own yes, later words of the venue are mentioned; those from before are not.
Minor 2 needs no row, as the check says.

## The counts

320 replies of my own (`reply-own.fixtures.ts`): 121 with a stop, 199 without; English, Swahili and mixed. The first 274 were pushed before any change to the code. The other 46, the "second set", were written before the change too, and pushed with it. "Held" is a stop, or unread so that nothing goes.

| Stops held, of 121 | Main | Before (`882dcd20e`) | Now |
| --- | --- | --- | --- |
| Good reader | 40 | 121 (97 stop, 24 unread) | **121** (108 stop, 13 unread) |
| Half an answer, cut off after the kind | 22 | 121 | **121** |
| Empty answer | 22 | 121 | **121** |
| No reader | 22 | 121 (38 stop, 83 unread) | **121** (26 stop, 95 unread) |
| A reader that never finds a stop | 22 | 64 | 74 |

The tests run all 11 kinds of half answer of the older net over all 121: none is lost.

| Plain answers, of 199, good reader | Main | Before | Now |
| --- | --- | --- | --- |
| Read right | 113 | 90 | **183** |
| Venue shut by a word that is no stop | 17 | 46 | **0** |
| Wait for the desk | 0 | 63 | 16 |
| Read as something else | 69 | 0 | 0 |
| Read right with no reader | 79 | 15 | 15 |

- 8 of the 16 that wait are a yes beside a phrase of major 2: held back on purpose.
- By kind, now: major 1, 45 of 46 read; major 2, 44 of 44; "stop" in another sense, 14 of 14; ordinary, 59 of 59; second set, 21 of 28, 7 wait.
- The second set was not used to make the lists. On its first run 21 were read, 6 waited and 1 shut the venue, by a spelling fault in an older list. I mended that fault, so its "0 shut" is not fully unseen.
- With a good reader, 2 plain answers that main reads right wait here. None shuts the venue.
- The older net: 85 of 85 plain answers read, as before; no stop of it is lost.

## Tests

Red first, the new tests on the old code:

```
agents reply-own:                    Tests  91 failed | 62 passed (153)
API, the three new tests:            Tests  2 failed | 1 passed | 84 skipped (87)
```

Those that pass on the old code are the guards: stops held, ordinary answers, and a venue that never wrote.

At the end, on the final code. Each API line ran on its own fresh local database (all 172 migrations):

```
services/agents, whole:                      Test Files  66 passed (66)   Tests  3727 passed (3727)
API pxagent3-stop-and-unread:                Test Files  1 passed (1)     Tests  87 passed (87)
API pxagent3-venue-told, pb5-tilly-booking:  Test Files  2 passed (2)     Tests  53 passed (53)
API pf25-booking-handoffs:                   Test Files  1 passed (1)     Tests  38 passed (38)
made-up venues (tests/fake-venues):          Test Files  1 passed (1)     Tests  58 passed (58)
```

Types: clean for `services/agents` and `apps/api`. Lint: clean for all of `services/agents` and for the changed API files. No older test was changed.
Not run: the other API files that name a booking, notify, SQL, admin, web and phone tests. None of their files changed.

## Done when, line by line

- 1, major 1: yes.
- 2, major 2: yes, only a yes is held back, plus the few replies with words about us.
- 3, major 3: yes.
- 4, minors 1 and 3: yes, both mended.
- At least 300 replies beside main's result, counts here: yes, 320.
- Each new test red without its change, older ones none weaker: yes, but for the guards named above.
- Pushed: yes. No test runs any more: yes. The local database is stopped.

## Known limits

1. Only a pretend reader was used. A stop in words that no list knows rests on the reader alone. If it reads cleanly and wrong, 47 of my 121 are lost (before: 57). One of these was a stop at once before and is now lost to such a reader; main also stops at once on 3 that are lost here. Row in docs/OPEN-ITEMS.md: a host must first find every stop of the test set.
2. With no reader, 12 stops that counted at once now stay unread. Nothing goes to the venue either way.
3. The lists of everyday phrases are closed. A phrase that is not on them waits for a person, and the venue waits with it until staff have a button. New row, and the older row "round 2, minor 6".
4. The screen words were checked in tests, not by eye.

## Left

Land it, after the check named at the top.

## Founder said

Nothing was typed in this session.
