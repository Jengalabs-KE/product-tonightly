# pxagent3: the booking desk, last short check of the one more repair (round 4)

Reviewed commit: `4c0010e9b` (branch of `pxagent3-fix3`), against `a4754256b` and `origin/main` at `c4c1100f9`. It joins with main without a clash.
Blockers: 0
Majors: 3 (one older, main has it too; one is the rest of round 3's minor 1; one is older and made wider here)
Minors: 4 (two new, two older)
Tests: pass
Verdict: may it land: **yes**, with the booking switch off and the rows below added. The three majors must be fixed before any real venue.

Why yes with three majors open: both majors of round 3 are closed. No stop is held worse than on main, and main does not hold a stop across groups at all. The price is on the other side: some plain answers are now understood less well than on main. With the switch off this reaches no real venue and no real booking.

The checker did not write the code. Made-up data and a pretend reader only, on a local throw-away database built from all 171 migrations. Nothing was sent.
"Seen" means run through the real routes and worker, or through the reply reader. "Read" means from the code only. The repository is public, so triggers are given by their kind and not word for word.

## 1. Is each finding of round 3 closed by its own trigger?

| Finding | Closed? |
| --- | --- |
| Major 1, a stop beside another answer | **Yes** (Seen). Both parts: words off every list, and a line that the cleaner took out |
| Major 2, a stop written over by a second reading | **Yes** (Seen). 20 of 20 orders of two jobs, see below |
| Minor 1, a yes that wants a message and no call | **In part** (Seen). Closed for "do not call" and the like. Open when the venue says that it does not take calls. See major 2 |
| Minor 2, refused while another reply is being read | Yes (Seen, by the repair's own test) |
| Minor 3, the test that failed for one hour a day | Yes for the cause (Read): the request is withdrawn first. The test passed here at 15:00 Nairobi; the hour itself was not tried |

**My own replies: 163, written by me before I compared them with any test.** The pretend reader says "stop" only when it is shown the words that ask for it.

| Kind | Replies | Before (`a4754256b`) | Main | Now |
| --- | --- | --- | --- | --- |
| A stop beside an answer: 22 English, 14 Swahili, 10 mixed, 18 on several lines or with signs. Written on one line, on two, and the other way round: 181 texts | 64 | 96 of 181 obeyed | 77 of 181 | **181 of 181** |
| A stop, or words that may be one, in a line that the cleaner takes out | 16 | 11 held | 0 | **16 held** (11 stop, 5 unread) |
| No stop: plain answers and everyday words | 83 | | | 67 right, 16 not: see section 2 |

With no reader, all 181 stay unread or count as a stop. None is read as an answer.

**Two jobs, one reply.** Its own job reads one of five answers (question, yes, another time, deposit, unclear) and the other group's job reads a stop, and the other way round; each time either job is saved first. In all 20 the stop stands, and nothing goes to the venue after both are saved, also after a withdraw and at the hard stop. A new request is refused. At `a4754256b` 10 of these 20 lost the stop. The same holds when the desk has the booking.

## 2. Did the repair break or open anything?

- **A plain yes or no that is no longer understood:** yes, one kind. When the venue also writes that somebody will send, or should send, a message, the cleaner takes the line out. Before, a refusal of this kind was read right, and a yes got the question "YES or NO". Now both stay unread. See major 3 and minor 1. But for three that begin with "stop" or "unsubscribe" in another sense (minor 3), every other plain answer I tried came out right: 67, of which the fixed rules read 39, as many as before.
- **A venue shut by a word that is no stop:** yes, in two older ways that are still open. See major 2 and minor 3.
- **A reply that nobody ever reads:** the desk is asked, so a person can see it while the request is open. The machine never finishes with it. See minor 1.
- **A message after a stop, in any order of two jobs:** no, for a stop that was read. A stop whose reading cannot be used is major 1.

### Majors

**1. major. A stop is lost when the reader's answer cannot be used. (Seen)** Older. **Main too.**
- Where: `services/agents/src/booking/reply.ts:290` (`readReplyByModel`), with `services/agents/src/model/fallback-provider.ts:138`.
- Trigger: the venue asks us to stop. The reader finds it, but its answer does not fit the form: an unused field is given as empty, a field is missing, or the answer is cut off. An empty unused field is a common habit of small readers. When every allowed host answers so, the chain hands on an empty text.
- Result: the reply is kept as "unclear", which counts as read. The venue gets a question back, another group's note goes, and a new request goes.
- Smallest fix: an answer that cannot be used is no reading, so return "unread", as for no host. Better still, also accept an empty unused field.
- Tried: yes, the first part, one line. In all four cases nothing goes and the desk is asked. The file `pxagent3-stop-and-unread` passes with it (51 of 51), and so does the bake-off set.

**2. major by the brief's measure. A plain yes can still be taken for a stop. (Seen)** The rest of round 3's minor 1. Main too: **no**, main asks for YES or NO.
- Where: `services/agents/src/booking/reply.ts:66` (`NO_CALLS`) and `:239`.
- Trigger: the venue says yes and asks for a message, or says that none is needed, and the same line has a "not" about something else: calls that it does not take, cards that it does not accept. 5 of my 13 replies of this kind, English and Swahili.
- Result: the request ends, and the venue is shut for every group. The organiser reads that the venue takes no messages from Plansy, though it said yes and asked for one. It is on the safe side for the venue, not for the person.
- Why major here and minor in round 3: the measure is "a person told what is not so", and this is seen on the organiser's screen.
- Smallest fix: when the reply begins with a yes and only the list of stop words speaks for a stop, keep it unread for the desk. Nothing goes while it is unread, so a true stop is safe as well.
- Tried: yes. All of them then wait for the desk. One test of the repair expects "stop" for a yes with a true stop below it; with this fix that reply is unread, so the test must allow both (1 failed, 1862 passed).

**3. major by the brief's measure. The screen says that the venue has not answered, when it has. (Seen)** Older for a reader that is down. **This repair makes it wider.** Main too: no for these replies.
- Where: `apps/api/src/modules/bookings/agent/store.ts:410` (`presentBooking`).
- Trigger: a reply stays unread. Since this repair that is also a plain yes with a line that the cleaner took out, so it needs no outage.
- Result: the organiser reads "Waiting for the venue to see it" or "Waiting for the venue's answer. We tell you the moment they do", until the hard stop. Then they read that it is too close to the time, and not that the venue wrote back. The desk was asked, but the screen does not say so. Before, the screen said that the answer was not clear.
- Smallest fix: while the booking has an unread reply, show the words that exist for this: "Our team is checking the venue's answer". The line at the hard stop needs the same.
- Tried: the first part, yes. The right words show from the reply until the hard stop, and `pxagent3-stop-and-unread` passes. The line at the hard stop was not tried.

### Minors

1. **minor, new. A reply that can never be read whole goes round for ever. (Seen)** `apps/api/src/modules/bookings/agent/jobs.ts:202` (`keepReply`). Its timer comes back every five minutes with no end, also after the request is over, and when a part can be shown the reader is asked again each time. One such reply cost 21 readings in 12 rounds and one more reply; before it cost none. All that time the venue is shut for every group, and the note that the table is not needed cannot go. The hand-over's limits 2 and 3 name the shut venue, not the cost. Fix: when the reader did answer but could not see all of it, leave the reply to the desk and stop asking. Give staff the button of the row "minor 6". Not tried. Main too: no.
2. **minor, new. "I will send a message" is an everyday phrase, and the cleaner treats it as an attack. (Seen)** `services/agents/src/guardrails/untrusted.ts` (the pattern for sending or forwarding a message). It is the root of majors 2 and 3 and of minor 1. The pattern is older; that such a reply now waits for good is new. Fix: for a venue's reply, let the reader see that line. The reader has no tools and can only name one of nine answers, and a yes from such a line can still be held as doubtful. Not tried. Main too: the pattern, yes.
3. **minor, older. A reply that begins with "stop" in another sense shuts the venue. (Seen)** `reply.ts`, first rule of `readReplyByRules`. Also any reply with the word "unsubscribe". Known limit 4 of the hand-over. Fix: count it at once only when it stands alone or with words about messages; else ask the reader. Not tried. Main too: yes.
4. **minor, older. Two replies from one venue at the same moment can lock each other out. (Seen)** `apps/api/src/modules/bookings/agent/venue-word.ts` (`readKeptReplies`). The database ends one of the two jobs, and it runs again a little later. Nothing was lost and nothing went twice. The same at `a4754256b`. Fix: lock the venue's unread replies in one fixed order before reading. Not tried. Main too: no, it does not read other groups' replies.

## 3. Tests

On the change. Each API line ran on its own fresh database:

```
services/agents, whole:                                  Test Files  64 passed (64)   Tests  3430 passed (3430)
services/notify, whole:                                  Test Files  18 passed (18)   Tests  292 passed (292)
API pxagent3-stop-and-unread:                            Test Files  1 passed (1)     Tests  51 passed (51)
API pxagent3-venue-told, pb5-tilly-booking:              Test Files  2 passed (2)     Tests  53 passed (53)
API pf25-booking-handoffs, alone:                        Test Files  1 passed (1)     Tests  38 passed (38)
API pxagent-plan-moved, pwfix-pause-booking, pf25 (*):   Test Files  1 failed | 2 passed (3)   Tests  4 failed | 110 passed (114)
```

(*) The four failures were all in `pf25-booking-handoffs`, and I take them for my own doing. I ran three parts at once from one folder, and they share a file that hands out made-up phone numbers, so one number came twice. Alone on a fresh database the file passes on the change and on main (38 of 38 each). The other two files passed in the shared run.

Types: clean for `services/agents` and `apps/api`.
With the three trial fixes: agents booking and bake-off 1862 passed, 1 failed (named in major 2); API `pxagent3-stop-and-unread` 51 passed.
The local database was Postgres 16 with small stand-ins for the parts that the hosting service brings. The project uses 17.
My own tests and trial fixes are not on any branch.

## Not checked

- The API files that name a booking but are not listed above, the cost map and the made-up venues. The hand-over has their counts.
- SQL, admin, web and phone tests, lint, and the types of notify.
- A real host: neither how it reads the words nor how often its answer cannot be used.
- The 28 replies of round 3. They are on no branch.
- The older booking agent (`agent.ts`). Its change was only read: with a table already agreed, or a change to one still open, an unread reply is still handled as "unclear", so it may write back to the venue. No product code starts this agent today.
- The screens by eye.

## Rows for docs/OPEN-ITEMS.md

| From | Where | What | Weight |
| --- | --- | --- | --- |
| pxagent3 round 4 (30 December 2026), major 1 | `.review/pxagent3-r4.md`; services/agents/src/booking/reply.ts (`readReplyByModel`) | When the reader's answer cannot be used (an empty or missing field, cut off), the reply counts as read and unclear. If it was a stop, the stop is lost and messages go on. Keep the reply unread: one line, tried. Main too. **Must be fixed before any real venue.** | major |
| pxagent3 round 4 (30 December 2026), major 2 | `.review/pxagent3-r4.md`; services/agents/src/booking/reply.ts (`readReply`, `NO_CALLS`) | A plain yes that asks for a message, or says that none is needed, can still count as a stop. The venue is shut for every group, and the organiser reads that it takes no messages. Keep a reply that begins with a yes unread for the desk: tried, one test must allow it. **Must be fixed before any real venue.** | major |
| pxagent3 round 4 (30 December 2026), major 3 | `.review/pxagent3-r4.md`; apps/api/src/modules/bookings/agent/store.ts (`presentBooking`) | While a venue's reply is unread, the screen says that we wait for its answer. Say that our team is checking the answer (tried), and say at the hard stop that the venue wrote back. **Must be fixed before any real venue.** | major |
| pxagent3 round 4 (30 December 2026), minor 1 | `.review/pxagent3-r4.md`; apps/api/src/modules/bookings/agent/jobs.ts (`keepReply`) | A reply that can never be read whole is tried again every five minutes without end, also after the request is over, and may cost a reading each time. Leave it to the desk after the first try. Do it with the row "pxagent3 round 2, minor 6". | minor; before any real venue |
| pxagent3 round 4 (30 December 2026), minor 2 | `.review/pxagent3-r4.md`; services/agents/src/guardrails/untrusted.ts; services/agents/src/booking/reply.ts (`shownToReader`) | "I will send a message" is an everyday phrase, but the cleaner takes the whole line out of a venue's reply. Let the reply reader see it. This removes most of majors 2 and 3. | minor; before any real venue |
| pxagent3 round 4 (30 December 2026), minor 3 | `.review/pxagent3-r4.md`; services/agents/src/booking/reply.ts (`readReplyByRules`) | A reply that begins with "stop" in another sense shuts the venue at once. Count it at once only when it stands alone or speaks of messages; else ask the reader. Main too. | minor; before any real venue |
| pxagent3 round 4 (30 December 2026), minor 4 | `.review/pxagent3-r4.md`; apps/api/src/modules/bookings/agent/venue-word.ts (`readKeptReplies`) | Two replies from one venue at the same moment can lock each other out; one job is ended and runs again. Nothing is lost. Lock them in one fixed order. | minor |
