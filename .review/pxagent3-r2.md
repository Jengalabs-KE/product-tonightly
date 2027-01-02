# pxagent3: a stop holds for the venue, and failed is not told. Check of the repair, round 2 of 2

Reviewed commit: `b0756dd8b` (branch of `pxagent3-fix1`), against `93c08cefb` and `origin/main` at `c54ae9121`. It joins with main without a clash.
Blockers: 0
Majors: 5 (all five are on main too; none is new)
Minors: 7 (five are new, two are not)
Tests: pass
Verdict: may it land: **no**. Majors 1 to 4 are small. All four repairs were tried together and work. Major 5 needs a word from the owner.

If the orchestrator would rather land first and repair after: in all I tried, this branch was never worse than main on a major, and it is better in many cases. The booking switch is off. But the hand-over says "a stop holds for the venue", and that is not yet true.

The checker did not write the code. Made-up data and a pretend host only, on a local throw-away database built from all 169 migrations. The booking switch stayed off. Nothing was sent.
"Seen" means run through the real routes and worker, or through the booking machine with a pretend host. "Read" means from the code only.

## In short

- Majors 1 to 3 and minors 1 to 7 of round 1 are closed for the triggers written there. (Seen)
- A stop still gets past in four ways: while it is being read, in words the fixed rules take for another answer, when no reading host is allowed, and after a check-in.
- No message went twice. (Seen: 6 rounds, four workers, a tap at the same time, each timer copied three times: 1 note each.)
- Nothing is held for ever: a note that waits is given up at the table's time, and the person hears it. In one case a waiting note is lost (minor 1).

## 1. Round 1, by its triggers

| Finding | Closed? |
| --- | --- |
| Major 1, a stop in another group's request | Yes, for a stop that has been read |
| Major 2, a stop in other words during a pause | Yes, when the reader gets to see the words. See majors 2 and 3 |
| Major 3, "We told them" after a failed note | Yes, also after the desk took over |
| Minors 1, 2, 4, 5, 6 | Yes |
| Minor 3, the quiet hours | Yes, as the brief set the rule. The first note of a timer that is on time still goes at night: a row for the owner exists |
| Minor 7, the missing test | Yes. With the rule taken out, 2 tests go red |

## 2. Is the list of places that send whole?

Yes for the agent: each message goes through one door, and the facts are asked again right before it. What the door asks is not whole:

| A stop said... | Does anything still go? |
| --- | --- |
| in this request, plain word | No (Seen) |
| in another group's request, plain word | No (Seen) |
| during a pause, plain word or words only the reader knows | No (Seen) |
| in other words, reader up | **Yes**, if the fixed rules know some of the words (major 2) |
| in other words, reader down for a while | No, all waits (Seen) |
| in other words, no reading host allowed | **Yes** (major 3) |
| just before the send, still being read | **Yes** (major 1) |
| after the group checked in | **Yes** (major 4) |

## 3. Every place that says the venue was told

| The host... | What the booking says |
| --- | --- |
| fails at once, for good | "Not told" (Seen, three states) |
| fails for a moment, then works | "Not told yet", then told (Seen) |
| fails for a moment, four times | "Not told" (Seen) |
| takes it, and it comes back as failed later | "Not told", also after the plan is called off (Seen) |
| takes a cancel and never answers | "Not told yet. Call them." (Seen) |
| takes a note and never answers | **"The venue was told"** (major 5) |

The list misses one place: the Activity row for a yes the desk did not confirm in time (minor 4).

## Majors

**1. major. A stop that is still being read does not count yet. (Seen)**
- Where: `apps/api/src/modules/bookings/agent/jobs.ts:252` and `:291`.
- Trigger: the venue's stop needs the reader. While it is read, another group's message goes out. The reader may take 8 seconds a host.
- Why: the reply is stored and read in one database step, so nobody else sees it until the reading is done.
- Main too: yes (Seen).
- Smallest fix: store the reply in a step of its own first. Then it counts as unread at once, and all others wait.
- Tried: yes. The other group's note waits, then does not go, and the booking says "not told".

**2. major. The fixed rules take some stops for another answer, so the reader never sees them. (Seen)**
- Where: `services/agents/src/booking/reply.ts:36` to `:73`, and `:189`.
- Trigger: the venue asks for no more messages in a reply that also holds a refusal, "fully booked" or a question. English and Swahili. 5 of 7 made-up replies. A sixth was emptied by the cleaner and counted as "unclear" with nobody having read it.
- Result: another group's message goes. For the question and the emptied one, the same venue also got an answer back.
- Main too: yes (Seen).
- Smallest fix: words that may ask to stop are left to the reader. If the cleaner leaves nothing of them, count them as a stop.
- Tried: yes. All 7 are obeyed, and all 3202 agents tests stay green. The word list needs more care than my trial.

**3. major. With no reading host allowed, a stop in other words is marked as read. (Seen)**
- Where: `apps/api/src/modules/bookings/agent/jobs.ts:258`.
- Trigger: no host may read booking replies, the request is open, and the stop is not in the fixed words.
- Result: the venue gets the YES or NO question. The words then count as read, so other groups' notes and new requests go too. The hand-over and its open item say it is one question only.
- Main too: yes (Seen).
- Smallest fix: treat it like a reader that is down (take `fresh` out). Nothing goes, and the desk is asked.
- Tried: yes. One older test must change with it: "asks the venue for YES or NO instead of losing a reply it cannot read" in `pb5-tilly-booking.test.ts`. It holds the older rule.

**4. major. The first reply after a check-in is dropped, also a stop. (Seen)**
- Where: `apps/api/src/modules/bookings/agent/jobs.ts:233`.
- Trigger: the group checked in, which moves the booking outside the agent. Then the venue says stop. The plain word is enough.
- Result: the reply is not stored at all, and another group's message goes.
- Main too: yes (Seen).
- Smallest fix: when the first look only settles the booking, look once more. One line.
- Tried: yes. The stop is stored and obeyed.
- The check-in itself was put in by hand, as its route writes it.

**5. major by the brief's measure; a choice for the owner. "The venue was told" when the host took the note and never said that it arrived. (Seen)**
- Where: `services/agents/src/booking/state-machine.ts:966` (`venueTold`), `apps/api/src/modules/bookings/agent/plan-moved.ts:99`.
- Trigger: a withdraw, and a host that gives no word after it took the note. A day later it still says "told".
- Why it is a choice: "handed over is told" is a rule that many tests hold, and round 1 let it pass. A cancel is stricter: it counts only when it is delivered.
- Main too: yes (Read).
- Smallest fix: use the cancel's rule for every note. It needs a line for "sent, not seen yet".
- Tried: only the condition. 115 older tests go red, because they expect "told" at once.

## Minors

1. **minor, new. A note that waits is lost when the plan is called off. (Seen)** `apps/api/src/modules/plans/close.ts:59`. The person withdraws while the note must wait, then calls the plan off. All timers stop, and the request is already over, so nothing starts the note again. The booking says "We tell them as soon as we can" for good. Fix: leave the note's timers running. Tried: yes, the note goes once after the lift. Main: no note after a pause, and it says "told".
2. **minor, new. A message fails for a moment, then the venue stops in another group's request: the booking still says that it went. (Seen)** `state-machine.ts:1969`. Three lines: "nudged the venue once", "asked the venue to confirm", "Tilly said yes to..., waiting for the venue to get it". The last one stays until the hard stop. Fix: give the message up there, as for any failed one. Not tried.
3. **minor, new. A request that waits for 9am and then for unread words says nothing. (Seen)** `jobs.ts:139`. After 9 the screen still says "Venues get requests from 9am. Tilly sends it then." A pause does tell the person. They hear it only 2 hours before the table. Fix: the same Activity row and line as for a pause. Not tried.
4. **minor. "We let the table go" in Activity, though the venue was not told. (Seen)** `services/notify/src/templates.ts:285`, `jobs.ts:162`. The desk has a yes, time runs out, and the note cannot go. The booking itself says "not told yet". Fix: other words when the note has not gone. Not tried. Main too.
5. **minor, new. Two ways of writing one number are not matched. (Seen)** `venue-word.ts:21` and `:36`. A number with both the country code and "(0)", and one with neither. The stop then holds for one of the two places. Made-up venues have no number, and the opt-in route saves numbers in one form. Fix: one common form before comparing. Not tried.
6. **minor, new, on the safe side. Words nobody can read shut the venue for every group, and staff cannot open it again. (Seen)** `venue-word.ts`. With no reading host, a "thanks" after a note is enough. No console button marks words as read, though the hand-over says "until a person looks". After 90 days the words are deleted and can never be read. Fix: a button on the desk page, and list bookings that are over. Not tried.
7. **minor. Staff can open a venue again after a stop kept by the agent. (Read)** `apps/api/src/modules/whatsapp/routes.ts:285`. This route refuses after a stop the WhatsApp side knows. It does not look at the agent's. The new opt-in then counts as later than the stop. Fix: ask the agent's record too. It belongs to the open row about the two stop lists. Not tried.

## 4. The new waiting

| Tried (all Seen) | Result |
| --- | --- |
| Reader down until the table's time | Note given up, "not told", one Activity row, no timer left |
| Reader back after a while | The words are read first, then the note goes or not |
| Four workers and a tap at once, the note's timer three times, the kept words three times, the hard stop: 6 rounds | 1 note each, no error |
| The same with the repairs of majors 1 to 4 in place: 6 rounds | 1 note each, no error |
| Two groups at one venue, words unread at both, three workers | 1 note each, no error |
| Plan called off while the note waits | **The note is lost** (minor 1) |

## 5. Tests

New tests on the old code (`93c08cefb`), as the hand-over says:

```
agents venue-told:                                  Tests  10 failed | 273 passed (283)
API pxagent3-stop-and-unread + pxagent-plan-moved:  Test Files  2 failed (2)   Tests  17 failed | 52 passed (69)
```

On the change:

```
agents, all:                                        Test Files  62 passed (62)   Tests  3202 passed (3202)
API pxagent3-stop-and-unread, pxagent3-venue-told:  Test Files  2 passed (2)     Tests  53 passed (53)
API plan-moved, bookings-self (two), pwfix-pause:   Test Files  4 passed (4)     Tests  117 passed (117)
API pb5-tilly-booking, pt4-venue-guard:             Test Files  2 passed (2)     Tests  28 passed (28)
API pf25-booking-handoffs, pxneworg:                Test Files  2 passed (2)     Tests  49 passed (49)
API plans-cancel, plans-handover, plans-restore:    Test Files  3 passed (3)     Tests  56 passed (56)
```

With my trial repairs of majors 1 to 4 and minor 1 (taken out again):

```
agents, all:                                        Test Files  62 passed (62)   Tests  3202 passed (3202)
API, eight files of the above:                      Test Files  1 failed | 7 passed (8)   Tests  1 failed | 211 passed (212)
```

The one that fails is the older rule named in major 3.

Types: clean for `services/agents` and `apps/api`. Older tests: none weaker. One changed, because the brief changed its rule (a late note at night). Three new tests are green on the old code on purpose, as the hand-over says.

My trial tests and repairs are not on any branch.

## Not checked

- The other API tests, SQL, admin, web and phone tests, and lint. The builder ran 121 API files; I ran 13.
- The screens by eye.
- A real host. Its failures were put in by hand.
- A stop or a pause that is saved in the same instant as a send. No order can be promised there.
- Holds, changes to a table and running late: the API has no way in to these yet.
- The WhatsApp service's own messages to a venue. It has its own stop list; a row exists.
- A stop older than 24 months. Bookings are deleted then, and the stop goes with them. Read only.

## Rows for docs/OPEN-ITEMS.md

Leave a row out when its repair is made. The row of major 3 replaces the row "With no reading host allowed at all" that `pxagent3-fix1` added.

| From | Where | What | Weight |
| --- | --- | --- | --- |
| pxagent3 round 2, major 1 | `.review/pxagent3-r2.md`; apps/api/src/modules/bookings/agent/jobs.ts (`deliverDemo`, `booking.demo_delivery`) | A stop that is still being read does not count for other groups yet. Store the reply in a step of its own before it is read. On main too. **Must be fixed before any real venue.** | major |
| pxagent3 round 2, major 2 | `.review/pxagent3-r2.md`; services/agents/src/booking/reply.ts (`readReplyByRules`, `readReplyByModel`) | The fixed rules take some stops for a no or a question, so the reader never sees them. Leave words that may ask to stop to the reader. On main too. **Must be fixed before any real venue.** | major |
| pxagent3 round 2, major 3 | `.review/pxagent3-r2.md`; apps/api/src/modules/bookings/agent/jobs.ts (`deliverDemo`) | With no reading host allowed, a stop in other words is marked as read, and messages to that venue go on. Keep it as unread and ask the desk. An older test holds the old rule. On main too. **Must be fixed before any real venue.** | major |
| pxagent3 round 2, major 4 | `.review/pxagent3-r2.md`; apps/api/src/modules/bookings/agent/jobs.ts (`deliverDemo`, `lockById`) | The first reply after a check-in is dropped, also a stop. Look at the booking once more after it is settled. On main too. **Must be fixed before any real venue.** | major |
| pxagent3 round 2, major 5 | `.review/pxagent3-r2.md`; services/agents/src/booking/state-machine.ts (`venueTold`); apps/api/src/modules/bookings/agent/plan-moved.ts (`movedLine`) | "The venue was told" rests on the host taking the note, not on its arrival. A cancel waits for delivery. The owner chooses the rule and the words. On main too. | major; waits for the owner; before any real venue |
| pxagent3 round 2, minor 1 | `.review/pxagent3-r2.md`; apps/api/src/modules/plans/close.ts (`stopAllTimers`) | A note that waits is lost when the plan is called off, and the booking keeps saying "We tell them as soon as we can". Leave the note's timers running. | minor; before any real venue |
| pxagent3 round 2, minor 2 | `.review/pxagent3-r2.md`; services/agents/src/booking/state-machine.ts (`onTimer`, `send_retry`) | A nudge, question or yes that failed for a moment and may not go any more still reads as sent. Give it up like a failed one. | minor; before any real venue |
| pxagent3 round 2, minor 3 | `.review/pxagent3-r2.md`; apps/api/src/modules/bookings/agent/jobs.ts (`fireAgentTimer`) | A request held back by unread words after 9am does not tell the person. Use the row and line of a pause. | minor; before any real venue |
| pxagent3 round 2, minor 4 | `.review/pxagent3-r2.md`; services/notify/src/templates.ts (`desk_expired_yes`) | "We let the table go" shows in Activity also when the venue was not told. On main too. | minor; before any real venue |
| pxagent3 round 2, minor 5 | `.review/pxagent3-r2.md`; apps/api/src/modules/bookings/agent/venue-word.ts (`digits`, `sameVenue`) | A number with both the country code and "(0)", or with neither, is not matched, so a stop may miss a second place with the same number. | minor; before any real venue |
| pxagent3 round 2, minor 6 | `.review/pxagent3-r2.md`; apps/api/src/modules/bookings/agent/venue-word.ts; apps/admin/src/server/data.ts | Words that can never be read shut a venue for every group, and staff have no button to mark them as read. | minor; before any real venue |
| pxagent3 round 2, minor 7 | `.review/pxagent3-r2.md`; apps/api/src/modules/whatsapp/routes.ts (the opt-in recorded by staff) | It does not look at a stop kept by the booking agent, so it can open the venue again. Do it with the row about the two stop lists. | minor; before any real venue |
