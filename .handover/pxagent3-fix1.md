# pxagent3-fix1: a stop holds for the venue, kept words are read first, failed is not told

Status: finished
Kind: fix, repair of `.review/pxagent3-r1.md` round 1. Model and effort: the ones the brief set (the name is left out of the repository; the effort is medium by the brief, the session cannot read its own setting).
Base: `origin/claude/pxagent3-build-8g36y3` at `93c08cefb`. The branch name does not follow decision 146: please rename it when you land it.
The booking switch stays off. Only made-up venues and the stand-in sender were used. No database step, no phone or web file, no WhatsApp service file.

Short names below: SM = `services/agents/src/booking/state-machine.ts`, ST = `services/agents/src/booking/status.ts`, and files named alone, such as `store.ts`, are in `apps/api/src/modules/bookings/agent/`.

## List 1: every place that sends a venue anything

Every message of the booking agent goes through one door. Right before each one the executor asks for the facts again (`services/agents/src/booking/executor.ts:84`, `:85`), from `demoFacts` (`store.ts:140`). It asks there for: the venue's stop (new: from any group, and by number), words nobody has read (new), and the staff pause. The machine counts the six messages in `Step.send` just before. So the columns "stop", "pause" and "messages left" are **yes for every row of the agent**. Only the quiet hours differ.

| What goes | Where | Set off by | Stop | Pause and unread words | Messages left | Quiet hours |
| --- | --- | --- | --- | --- | --- | --- |
| The request, at the tap | SM:1755; `routes.ts:237` | tap | yes | yes, the tap is refused | yes | yes, waits for 9:00 |
| The request that waited for 9:00 | SM:1962; `jobs.ts:120` | timer | yes | yes, waits | yes | yes |
| The one reminder | SM:1980; `jobs.ts:120` | timer | yes | yes, waits | yes | no: 20 minutes after the request, as before |
| Answer to a question of the venue | SM:2231; `jobs.ts:231` | the venue wrote | yes | yes | yes | no: they just wrote, as before |
| "Please say YES or NO" | SM:2252; `jobs.ts:231` | the venue wrote | yes | yes | yes | no: the same |
| Yes to another time | SM:1419; `routes.ts:254` | tap | yes, refused before the tap is used | yes, the same | yes | no: a tap |
| No to another time (a note) | SM:1428; `routes.ts:244` | tap | yes | yes, the note waits | yes | no: a tap |
| Withdraw (a note) | SM:1471; `routes.ts:268` | tap | yes | yes, waits | yes | no: a tap |
| Another table is taken (a note) | SM:1482, SM:1471; `handover.ts:80` | tap | yes | yes, waits | yes | no: a tap |
| Plan called off, or the account is gone (a note) | SM:1471; `handover.ts:63` | tap, or the clean-up job | yes | yes, waits | yes | no: at that moment, as before |
| A made-up venue is taken away (a note) | SM:1471; `made-up-venues.ts:216` | staff script | yes | yes | yes | no |
| Cancel a table | SM:1526; `routes.ts:280` | tap | yes | yes, waits | yes | yes, and 2 hours before the table |
| Hard stop (a note, or the offer released) | SM:2010, SM:2012; `jobs.ts:155` | timer, also with the desk | yes | yes, waits | yes | on time: no. Late: **yes, new** |
| An offer that lapses (a note) | SM:2031 | timer | yes | yes, waits | yes | on time: no. Late: **yes, new** |
| The request was already over when the sender took it (a note) | SM:1770 | the sender's answer | yes | yes, waits | yes | at a tap: no. Late timer: yes |
| A note that waited, or is sent again | SM:1177 (`tellLate`), SM:1856 (`onNoteTimer`) | timer | yes | yes; kept words are read first (`jobs.ts:111`) | the same message, counted once | **yes, new** |
| Release, confirm or keep a hold; change a table; running late; the organiser's own answer | SM:1262, 1284, 1465, 1681, 2090, 1546, 1579, 1440 | the API has no way in to these yet | yes | yes | yes | their own rules |

Outside the agent:

- **The desk** sends nothing through us. Taking over and closing a booking are database actions that write no message. A person rings the venue.
- **The person's own route** (call, message, walk in) opens their own phone. We send nothing.
- **The WhatsApp gateway** (`apps/api/src/modules/whatsapp/jobs.ts:362`) is a second way to a venue. It asks its own stop list and the quiet hours. It does not know a stop kept by the agent. It was not ours to change: row in `docs/OPEN-ITEMS.md`.

## List 2: every place that says the venue was told, asked or knows

| What it says | Where | What it rests on |
| --- | --- | --- |
| "The venue was told you no longer need the table." | ST:175 | The note's own state is `sent` (`venueTold`, SM:966). A failed status takes it back, now also after the desk took over |
| "The venue was told." (a cancelled table) | ST:182 | The cancel was delivered, or the person says they told them |
| "The venue has not been told yet..." / "The venue has not been told..." | ST:45, 46, used at 176, 182, 207 | The same note: waiting, or not going |
| "The venue never got the request..." | ST:176 | The request came back as failed or never went |
| "We told them you don't need the table." | `plan-moved.ts:101` | Messages that went out. **New:** one with status `failed` does not count, and a note that has not gone gives the "not told" line first (`:94`) |
| "We asked <place> for a table..." | `plan-moved.ts:97`, `:104` | The booking's state. Limit 1 below |
| "Tilly asked the venue" (step), "Tilly asked for a table" | ST:65, ST:89 | A message was sent and the state. Limit 1 below |
| "The venue saw it" (step) | ST, step `seen` | A read or delivered status |
| "Tilly nudged the venue once" | ST:103 | The reminder went out. **New:** not said when it came back as failed, or did not go |
| "Tilly asked the venue to confirm in one word" | ST:108 | The question went out. **New:** not said when it came back as failed |
| "Tilly said yes to <time>" | ST, `counter_offered` | The acceptance is on its way; a failed one opens the offer again |
| Activity: "said yes, but your plan changed after we asked", "replied, but..." | `services/notify/src/templates.ts:287`, `:288` | The venue wrote, so it had the request |
| Activity: "takes no messages from us" | `templates.ts`, `desk_venue_stop` | The venue's own stop |
| Activity: "Request not sent", "Request not sent yet" | `templates.ts:289` and below | The request did not go |
| Record "send:... done" for staff | `store.ts:290` | Handed to the sender; the message row holds what became of it |

## What changed

**Major 1, closed.** New file `venue-word.ts`. `venueWord` finds a stop in any booking at that place, or at a place with the same number (0712... and +254712... are one number). It is asked before each event and again right before each send. A START after the stop frees the venue. The agent itself does not know a START; the venue's opt-in row does, and that is what is read.

**Major 2, closed.** A reply the rules cannot read stays marked as unread, and unread words may be a stop. Before a timer's message goes, all unread words of that venue are read, also those of a request that is over and of another group. While they cannot be read, nothing goes to that venue: timers wait 5 minutes and try again, a tap gets the "call the venue yourself" answer or its note waits, and the desk is asked. With the desk holding the booking, or the plan called off, the words are still read.

**Major 3, closed.** A failed message is not told, in the plan's line and in the booking, also when it fails after the desk took over. The same for a failed reminder or question; a failed question or answer goes to the desk.

**Minors.**

1. Closed. Open desk requests count as "wanted again", for a late note, the hard stop and a withdraw.
2. Closed. When a note starts to wait on a request with no answer yet, the desk is asked. After a take-over the hard stop still sends it. The queue shows the booking; the reason is in the staff log.
3. Closed as the brief says; see "For the owner".
4. Closed. The plan's line says "not told yet" or "not told".
5. Closed with words that exist: one Activity row "Booking changed", which opens the booking, where the "not told" line is. Only when the booking had promised it. No row when the plan is over, or has a newer booking.
6. Closed. A withdraw says nothing to the venue when the plan has a table there. The change is in the agent's own withdraw route, so the own-booking route did not need one.
7. Closed. The test counts every hand-over to the sender, so a second one is seen. It is green on the old code too: the code was right, only the test was missing.

## For the owner

**One rule for the quiet hours (minor 3).** A "not needed" note that is late, or is sent again, goes from 9:00 to 21:00 only. Outside those hours it waits for 9:00 if that is before the table. If not, it does not go and the booking says "not told". "Late" is: it waited, or its timer ran more than 15 minutes late. A note at the moment the person taps goes at once, also at night.

Your choice, left as it was: the hard stop runs 2 hours before the table. When it is on time, its first note goes also at night (a table at 23:30: the note goes at 21:30). Row in `docs/OPEN-ITEMS.md`.

## Changed words

No new sentence was written. These existing ones now show in more places:

| When | Before | Now |
| --- | --- | --- |
| Plan moved, the note waits | "If you don't need the table, withdraw the request." | "The venue has not been told yet. We tell them as soon as we can. Call them if they expect you." |
| Plan moved, the note failed or will not go | "We told them you don't need the table." | "The venue has not been told. Call them if they expect you." |
| The reminder failed | "Tilly nudged the venue once" | "No answer from the venue yet. Wait a little longer, try another place, or call them." |
| The YES or NO question failed | "...Tilly asked the venue to confirm in one word." | "A person reads unclear answers. You hear from us soon." |
| A promised note is given up | nothing in Activity | "Booking changed" |
| A tap while the venue's words are unread | the tap went through | the existing "venue is off" answer |

## Tests

Red first: new tests on the old code (`93c08cefb`).

```
API pxagent3-stop-and-unread:        Tests  15 failed | 1 passed (16)
API plan-moved, the new ones:        Tests  2 failed | 51 skipped (53)
agents venue-told:                   Tests  10 failed | 273 passed (283)
```

Three new tests are green on the old code, on purpose. They hold what must stay: places with another number do not share a stop; a note at the tap goes at night; minor 7.

At the end, on the final code, each API part on its own fresh database built from all 169 migrations:

```
services/agents, whole:              Test Files  62 passed (62)   Tests  3202 passed (3202)
API, booking and plan tests, part 1: Test Files  30 passed (30)   Tests  539 passed (539)
API, booking and plan tests, part 2: Test Files  31 passed (31)   Tests  567 passed (567)
API, booking and plan tests, part 3: Test Files  30 passed (30)   Tests  504 passed (504)
API, booking and plan tests, part 4: Test Files  30 passed (30)   Tests  460 passed | 2 expected fail (462)
made-up venues (tests/fake-venues):  Test Files  1 passed (1)     Tests  58 passed (58)
```

The four parts are the 121 API test files that name a booking or a plan. The 2 "expected fail" are older tests marked so (`scenarios/sc-05`). The made-up venues tests ran just before the last small change, which does not touch them. Types and lint: clean for `services/agents` and `apps/api`.

One older test changed, because the brief changed its rule: "lifted at night with the table before the opening" expected the note to go; it now expects "not told". No other older test line was changed or taken out.

Not run: SQL, admin, web and phone tests, and the API files that name neither. None of their files changed.

## The join with `origin/claude/pxtrue1-fix1-pnni4g`

`git merge-tree` of this branch and that one: no clash (exit 0). With the joined `plan-moved.ts` and its test in place: `Tests 54 passed (54)`, types clean. The joined files were taken out again; no merge is on this branch.

## Done when, line by line

- Majors 1 to 3 closed with tests: yes.
- Minors 1 to 7 closed with tests: yes.
- Both lists and the counts are here: yes.
- Changed words listed: yes.
- Pushed: yes. No test runs any more: yes.

## Known limits (rows in `docs/OPEN-ITEMS.md`)

1. The request itself can come back as failed after 45 minutes, or while the desk has the booking. Then the booking still says "asked". No line says "told".
2. With no reading host allowed at all, a new reply to an open request counts as unclear and gets one YES or NO question. That is an older rule with its own test, so it stays. A stop in unusual words would get that one question. A reply kept during a pause does not follow this rule: it stays unread and nothing goes.
3. The desk's queue does not list bookings that are over. An unread reply to one shows only through another open request at that venue.
4. The WhatsApp gateway and the agent keep separate stops.
5. If a reply can never be read, the venue gets nothing until a person looks. That is the safe side.
6. A pause or a stop in the same instant as a send was not tried.

## Left

The next check (2 of 2). The old row for major 3 is out of `docs/OPEN-ITEMS.md`; five rows are new.

## Founder said

Nothing was typed in this session.
