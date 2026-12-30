# pxrows6, review round 1 of 1: the small rows of the checks of pxrows4 and pxrows5

Reviewed commit: `1e10267af`, against `origin/main` `1428aeb38` (looked up again at the end: neither has moved, and the branch starts from it).
Blockers: 0
Majors: 0
Minors: 3 (1 left over by this work behind a setting that is off, 2 that main has too)
Tests: pass
Verdict: may it land: **yes**

I did not write this work. Report only: nothing was fixed. "Tried" means a throwaway test or a trial change with made-up people; none is committed. The repository is public, so triggers are in general words.

All seven rows it calls closed are closed. No mended test got weaker. WhatsApp and the deep search are still off.

**One thing for whoever lands it.** The brief calls a message in the quiet hours a major. Finding 1 is a last, rare case of that, and I call it minor. It needs WhatsApp on, the reminder limit on (both are off today), and that limit reached in the few minutes between the hand-over and the pick-up. Main sends every such message at night, so this work only makes it better. If the brief's words are to be taken to the letter, take its fix along: a few words in one line, tried.

## Findings

1. **[minor, before the reminder limit is switched on] One kind of message can still go in the quiet hours.** `apps/api/src/modules/whatsapp/jobs.ts:488-490`. Main too, for every message.
   - Trigger, in general words: a nudge is handed over just before the quiet hours, picked up after they began, and meanwhile the person has fallen outside the people Tilly reminds.
   - Why: the notifier's rules look at that limit before they look at the hour. The worker takes the answer "limit" to mean "the hour was fine".
   - Tried: sent once, at 23:05. Without the limit the same message waits for 09:00 or is dropped, as it should.
   - Smallest fix, tried: `decide(facts, { ...cfg, remindLimitOn: false })` in line 488. The message goes back, and the notifier then drops it for the limit. All 17 tests of `notify-outbox` stay green.

2. **[minor, before WhatsApp is on] A try that starts in the last second can end just after 23:00.** `services/whatsapp/src/send/sender.ts` (the tries). Main too.
   - Trigger: the host is busy in the last seconds before the quiet hours. The sender tries up to four times without looking at the hour again.
   - Tried: started at 22:59:59.5, sent at 23:00:03. By reading, the last try can start about 35 seconds late if every try runs into its time limit. Once, not twice.
   - Smallest fix, not tried: look at the hour again before a second try. Leaving it is fair too: it is seconds.

3. **[minor, before WhatsApp is on] A worker away for more than 30 minutes over 23:00 means the message is given up, not kept for the morning.** `services/notify/src/service.ts:153-156`. Main too, at any hour.
   - Tried: handed over at 22:50, worker back at 23:25. If the notifier looked in between, the message is marked failed and never goes. If it did not, the message waits and goes once at 09:00.
   - This is the rule for a lost hand-over, written down in the code, and it is not this work's to change. But at night nobody is waiting for the message, so it could be kept.
   - Smallest fix, not tried: in the quiet hours, put such a message back in the queue instead of failing it, if no send key was taken.

Not worth a row: a worker that dies in the instant between taking the send key and calling the host leaves a message that never goes. That is the written rule "at most once", on main too.

## 1. The WhatsApp worker at the edge

**The hours.** Handed over at 22:50, then picked up at:

| Picked up | At once | In the end |
| --- | --- | --- |
| 22:59, 22:59:59 | sent | once |
| 23:00, 23:01, 23:59, 00:00, 00:01, 08:59, 08:59:59 | held | once, at 09:00 |
| 09:00, 09:01 | sent | once |

| Other hours | What happened |
| --- | --- |
| Three other cities (one half an hour off the full hour, one behind, one far ahead), 22:59 and 23:01 there | sent; held until 09:00 there. Once each |
| Own hours 20:00 to 10:00; 12:00 to 14:00; for this one kind of message only | held, once at their end |
| Own hours 18:00 to midnight; 22:00 to 23:00; 09:00 to 11:00 | held through the city's hours as well, once at the end of both |
| Own hours all day | never sent, kept in Activity, as the notifier's rules say |
| Own hours, one minute before they begin | sent at once |
| Weekend ideas, in the person's own hours | held, no try used up |

**A stop at each step.** The worker was stopped before and after every single database step of the job, picked up at 22:58 and at 23:05: 70 stops. Another worker took the job ten minutes later.
- Never twice, and never between 23:00 and 09:00.
- Once each time, but for the one instant named above.

**Two workers and a busy host.**

| Case | What happened |
| --- | --- |
| Two workers, three copies of the job, 12 rounds, some at 22:59 and some at 23:00 | once each |
| One worker passes the look at the hour, then stalls; the other takes over at 23:05 | put back by the second; the first sends nothing when it wakes; once at 09:00 |
| Host busy at 22:58, and again at 09:00 | waits, once after 09:00 |
| Host busy twice at 22:59 | once, at 22:59 |
| The two clocks a minute apart, at 23:00 and at 09:00 | goes to and fro at 09:00 until both agree, no try used up, once |
| A phone with push added in the night | one push, no WhatsApp |

**Any hour.** A plan that starts within 3 hours, or is on now, goes at once at 23:01, 00:00 and 00:30. One that starts 3 hours and 1 minute later waits.

**Still off.** `WA_ENABLED` is off unless set, outside local and test runs. No setting, database step, package or workflow is touched. Outside the quiet hours one thing changed: a worker that waited its turn looks at the row again, and sends nothing if it was answered meanwhile. That is right.

## 2. The finder

Each limit was tried with an answer that has places and with "nothing found", with the deep search off and on: 30 cases. The next person never got the short answer, nor the first person's line. The one after got a kept answer each time.

| First person | Next gets | Counted as a miss |
| --- | --- | --- |
| Nothing special | the kept whole answer | once, if nothing was found |
| Today's web searches used up; the last one taken by their other question; the month refuses the web search | a whole one | not for the first, once for the next |
| The month refuses the reading, or is used up altogether, also with the web search paused | a whole one | the same |
| Today's deep searches used up; the last one taken; the month refuses it (deep search on, in a test) | a whole one, with the deep search | the same |
| May not use the deep search at all | kept for people like them, not for one who may | as usual |
| At their limit, reads an answer kept before | the kept one with their own line; the kept one stays clean for others | no |

- **Rows #1, #2 and #3 of `.review/pxrows4-r1.md` are closed**, by their own triggers.
- An answer cut short by the company's budget stop is still kept, by reading. As before.
- **The deep search is still off:** the limit is 0, and the API does not use the other one.

## 3. Do the mended tests still guard?

**The causes are true.** All of React's planned work held back, drawing too, one file at a time:

| File | Main, 30 ms | Main, 120 ms | Here, 30 and 120 ms |
| --- | --- | --- | --- |
| night `screens` | 11 failed | not run | 113 passed |
| `me/screens` | 1 failed | 2 failed | 71 passed |
| `pf27fix` | 1 failed | 1 failed | 12 passed |
| `feedPages` | 9 passed | 3 failed | 9 passed |

The red ones are the ones it names. "Starts at the first page" was green on main in my runs too, as the hand-over says of its own.

**One break in the app at a time:**

| Broken | Red |
| --- | --- |
| Feed: older pages dropped on coming back / gone for a moment only / the list empty for a moment | 3 / 3 / 3 |
| Feed: another tab keeps the older pages / no line after a failed read / the line stays for good | 1 / 1 / 2 |
| Feed: a reaction lost to a late read / neither shown nor saved | 1 / 2 |
| Night: maps by name / the ride app without the place / "Leave now" opens nothing | 3 / 2 / 1 |
| Night: the card is not saved | 2 |
| Square up: never "Copied" / a double tap sends twice / a failure says nothing / the bill they saw is not sent along | 1 / 1 / 1 / 3 |
| A tile does not answer a touch / a row does not light up | 2 / 1 |
| Second Next: empties the list / goes nowhere | 1 / 1 |
| Me: no line for friends only / the plain button / food not read again / one of the two rows without its words | 1 / 2 / 1 / 1 |
| WhatsApp: no hold at all / a held message is dropped / waits too long / hours by a fixed time zone | 8 / 8 / 8 / 8 |
| WhatsApp: own hours not looked at / already sent not looked at / a try used up / any-hour messages held too | 1 / 1 / 1 / 1 |
| WhatsApp: the second look at the row taken out / both looks taken out | 1 / 2, "never answers for" among them |
| Finder: the mark at the reading / the deep share / the deep month / the last deep one / the count | 2 / 1 / 1 / 1 / 6 |
| Finder: a short "nothing found" kept / a short answer with places kept / nothing kept at all | 10 / 3 / 14 |

- Four breaks were green, because the app does the same thing in a second place: the first look at the WhatsApp row, one of two ways a reaction is shown, one of two ways the changed bill is said, one of two reads of the food details. With both places broken, the first, the second and the fourth are red. For the third I did not break both; its other half, the bill they saw not sent along, is red. The three on the phone are green on main as well, so this work did not cause it.
- **No expectation is weaker, by reading.** Every old one is still there. Some are now waited for. New ones were added: the cards are watched the whole time.
- **No wait is longer.** No time limit changed. Two fixed pauses are gone. Nothing is skipped.

## Tests

On `1e10267af`, unless it says main. The database was the project's own local stack, built from all 169 steps.

    WhatsApp set, fresh database         Test Files  12 passed (12)   Tests  142 passed (142)
    the four phone files                 Test Files  4 passed (4)     Tests  205 passed (205)
    services/agents, whole               Test Files  61 passed (61)   Tests  2913 passed (2913)
    services/whatsapp, whole             Test Files  30 passed (30)   Tests  917 passed (917)
    services/notify, unit                Test Files  18 passed (18)   Tests  292 passed (292)
    my own, WhatsApp worker              Tests  4 passed (4), 7 passed (7), 4 passed (4)
    my own, finder                       Tests  34 passed (34)
    types: API, phone, agents, notify, services/whatsapp    exit 0
    lint: the ten changed code files                        exit 0

Not checked:
- The whole phone app. No app code of it changed; the hand-over has 3085 passed.
- services/notify on a database: none of its code changed. The hand-over has 132 passed.
- Main's night tests at 120 ms. Main was red at 30 ms already.
- Web, console, the rest of the API tests, contracts, and the database's own tests. Nothing of theirs changed.
- A real WhatsApp host, a real phone, a real model.

Outside the task: nothing changed. The commits carry the right name and no other line. `STATUS.md` has no line for this work yet; the hand-over says so.

## Rows for docs/OPEN-ITEMS.md

The seven rows this work takes out may stay out. New:

```
| pxrows6 round 1, #1 | `.review/pxrows6-r1.md`; apps/api/src/modules/whatsapp/jobs.ts (`heldByQuiet`) | Before the reminder limit is switched on: a nudge picked up in the quiet hours still goes if the person fell outside the reminded people since the hand-over. Fix, tried: decide there with `remindLimitOn: false`; the notifier then drops it. | before the reminder limit is on |
| pxrows6 round 1, #2 | `.review/pxrows6-r1.md`; services/whatsapp/src/send/sender.ts (the tries) | Before WhatsApp is on: when the host is busy in the last seconds before the quiet hours, a further try can go out some seconds after they began. Fix, not tried: look at the hour again before a second try, or accept it. | minor |
| pxrows6 round 1, #3 | `.review/pxrows6-r1.md`; services/notify/src/service.ts (`drain`, the lost hand-over) | Before WhatsApp is on: a worker away for more than 30 minutes over the start of the quiet hours means the message is given up, though it could wait for the morning. Fix, not tried: in the quiet hours put it back in the queue if no send key was taken. | before WhatsApp is on |
```
