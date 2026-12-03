# Booking agent: design (B29)

Status: part 1 of 3 done (2 Dec 2026). Part 1 is the rules as code. Parts 2 and 3 put them on the gateway
and the API. This note says what part 1 built, how it reads `plan/03` section 8, and exactly what parts 2
and 3 do, so each fits one guarded run.

## What part 1 built

| File | What it is |
| --- | --- |
| `state-machine.ts` | The 24 states of 8.2, the transition table, the timers of 8.3 as data, the retry and budget limits of 8.4, the reply rules of 8.5 and the after-confirmation rules of 8.6, in one pure function. |
| `rules.ts` | The 8.1 checks as pure functions: the approval, the venue's opt-in, the 2-hour lead, quiet hours (and the pilot's desk hours, `plan/12` K6 and K24), attempts, pauses, one attempt and one hold per Plan, and `guardSend`, the last check before each message. |
| `state-machine.test.ts`, `rules.test.ts` | A test for every row of the table from every state it lists, every illegal (state, event) pair, every timer on a fake clock, every 8.1 rule passing and failing, and a seeded random walk. |
| `tests/fake-venues/venues.json` | 40 made-up venues, each a script of replies with the answer the reader should give. |
| `tests/fake-venues/venues.test.ts` | Checks the 40 load, every 8.5 answer appears at least twice, and replays each script through the machine to its outcome. |

### The function

```ts
next(booking, event, now, config = PLAN03_RULES) -> { outcome, booking, actions, reason? }
```

- **Pure.** No I/O, no clock reads, no randomness. The input booking is never changed; a new one is returned.
- **Outcomes.** `moved` (the state changed: write one `booking_events` row), `stayed` (allowed, same state, something
  changed: a reminder, a resend), `ignored` (a repeat or a stale input: change nothing), `refused` (an illegal event, or a
  failed rule; the booking comes back unchanged).
- **Actions** the caller performs, in the order given: `send`, `schedule_timer`, `cancel_timer`, `hand_to_desk`,
  `replan`, `notify_organiser`, `offer_self_route`, `record_opt_out`, `flag_venue_ops`, `log_refusal`.
- **Every `send` carries an approval ID** and says which approval action covers it (`coveredBy`). A new tap covers the
  request, a counter-offer acceptance, a change, a cancel, running late and an organiser's own answer. The request's own
  tap covers the messages 8.5 and 8.6 put "inside the approved request": the one follow-up, the one-word confirmation,
  answers from the approved details, a size change of 1 or 2, and the closing or release notes. `next` throws if a send
  ever lacks an approval, and a test walks 400 random runs to check it.
- **A "covered" send goes through the gate without a new tap (rule for part 2).** The request's approval is spent when
  the request is sent (`useApproval` marks it used once). A covered send (`coveredBy: 'booking_send'` with a
  `sequence` above 1, not the request) is therefore not run through `useApproval` again. The executor checks that the
  request's approval row exists, belongs to this booking and organiser, and was spent for the request's key; it runs
  `guardSend` as for every send; and it writes the `agent_actions` row with `coveredBy` and the spent approval ID. A
  covered send with no spent request approval behind it is refused. Part 2 done when: a covered send with no spent
  request approval is refused, and every covered send has an `agent_actions` row naming `coveredBy`.
- **Every outbound message is retried, not only the request.** Any message after the request that fails (temporary
  failure: 10 s, 60 s, 5 min under the same key; permanent failure or a `failed` status: at once) is tracked in
  `pendingSends` until a delivered or read status. After the last try the organiser is told (`send_failed`, or
  `venue_not_told` for a cancel) with call-yourself. A cancel keeps `venueNotTold` until it is delivered.
- **Waiting always has a reply timer.** Every entry into `waiting` (a venue question answered, the organiser's answer,
  the desk handing back) starts a fresh 45-minute window, capped by the hard stop, that ends in `no_reply` with options.
- **Size changes are measured from the size the organiser last tapped** (`tappedPartySize`), so +1 repeated cannot pass
  the limit of 2 without a tap.
- **After confirmation, a venue reply answers one open message (fix2).** A change, a size note or a running-late note
  opens an ask (`openAsk`: kind, key, and the confirmed and tapped sizes before it). The venue's next reply answers it
  and closes it; so does the 45-minute `ask_window` timer, or the message failing for good. Only one ask is open at a
  time: a second change is refused (`change_already_open`), running late is refused with call-yourself, and a size
  note waits (`ask_open`); size notes stack. A no to a size note or change puts both sizes back; a no to running late
  goes to the organiser and the desk; the table stands. An unanswered change is never applied by a later reply. With
  nothing open, only a button no or a no at 0.90 or more cancels the table; a less sure no goes to the desk.
- **The venue's latest word replaces the open offer (fix2).** A second OTHER_TIME in `counter_offered` replaces the
  counter, restarts its timers and tells the organiser again; an acceptance already sent for the old offer is dropped,
  so a late `delivered` for it confirms nothing. A second deposit ask with an amount replaces the stored amount
  (and goes to the desk if "I've paid" was tapped). An unread amount is stored as `null`, never 0.
- **A counter acceptance is checked and recoverable (fix2).** A tap after the hold ended is refused
  (`counter_hold_ended`); an offer for a time already past is read as Unclear. An acceptance that fails for good opens
  the offer again (a new tap works), restarts the hold for the time left (at least 5 minutes) and tells the desk. Any
  clear yes after the acceptance went out confirms it (the status webhook may be lost); any other reply goes to the
  desk. A hard stop with an open offer sends the venue the release note.
- **A cancel outside the 24-hour window** goes as the approved `venue_booking_closed` template. When it cannot go at
  all (STOP), the organiser taps "I told them" (`organiser_told_venue`) to clear `venueNotTold`.
- **Drafts do not block.** `checkOnePerPlan` skips a `draft` (nothing is at a venue).
- **The venue's words never enter the machine.** A reply arrives already read into one of the eight answers. Notices to
  the organiser point at the inbound message ID, so the app can quote it (`plan/03` section 4, layer 4).

### States (8.2) and how each is left

| State | Meaning (8.2, quoted) | Tracker shows (8.2) | Leaves by (rows below) |
| --- | --- | --- | --- |
| `draft` | Tilly prepared the request. | Ready to send | T01, T41 |
| `approved` | The tap is recorded. | Sending | T02, T04, T17, T32, T41 |
| `sending` | Handed to the gateway. | Sending | T05, T07, T08, T17, T32, T41 |
| `sent` | WhatsApp status webhooks. | Sent | T10, T11, T12, T14, T15, T17, T24, T25, T26, T27, T28, T29, T30, T31, T32, T41, T42 |
| `delivered` | WhatsApp status webhooks. | Sent | T11, T14, T15, T17, T24, T25, T26, T27, T28, T29, T30, T31, T32, T41, T42 |
| `read` | WhatsApp status webhooks. | Seen | T14, T15, T17, T24, T25, T26, T27, T28, T29, T30, T31, T32, T41, T42 |
| `waiting` | Waiting for the venue. | Usually replies in about N min | T15, T17, T24, T25, T26, T27, T28, T30, T31, T32, T41, T42 |
| `followed_up` | One follow-up sent. | Nudged the venue | T15, T17, T24, T25, T26, T27, T28, T29, T30, T31, T32, T41, T42 |
| `clarifying` | We asked the venue to confirm in one word. | Checking a detail | T17, T21, T24, T26, T27, T28, T29, T30, T31, T32, T41, T42 |
| `needs_info` | The venue asked a question we cannot answer from the approved details. | The venue asked: … | T17, T24, T25, T26, T27, T28, T31, T32, T38, T41, T42 |
| `counter_offered` | The venue offered another time. | They can do <time>. Take it? | T13, T17, T20, T27, T32, T37, T41 |
| `deposit_info` | The venue asks for a deposit. | Amount, payee, the venue's rule | T17, T18, T24, T27, T28, T32, T41, T42 |
| `human_review` | The desk is reading an unclear reply. | Our team is checking | T17, T32, T41, T43, T44, T45 |
| `confirmed` | A clear yes. Terminal until changed. | You're booked + code | T23, T35, T46, T47, T48 |
| `declined` | A clear no. Terminal. | Re-plan | terminal |
| `no_reply` | 45 minutes with no answer. | Options | T17, T24, T25, T26, T27, T28, T29, T30, T31, T32, T40, T41, T42 |
| `expired` | Hard stop reached. Terminal. | Options | terminal |
| `send_failed` | Could not send. | Options | T32, T41 |
| `withdrawn` | The user moved on before an answer. Terminal. | — | terminal |
| `cancelled_by_user` | After confirmation. Terminal. | — | terminal |
| `cancelled_by_venue` | After confirmation. Terminal. | — | terminal |
| `venue_opted_out` | The venue said stop. Terminal. | Options | terminal |
| `completed` | After the night. Terminal. | — | terminal |
| `no_show` | After the night. Terminal. | — | terminal |

### Every transition, against the plan

`(stays)` rows are allowed events that do not change the state. Any (state, event) pair not in this table is refused
and changes nothing. The tests run each row from every state it lists.

| Id | From | Event | To | When | Plan line |
| --- | --- | --- | --- | --- | --- |
| T01 | `draft` | `approve` | `approved` | approval matches and every 8.1 check passes (send now, or queued for 09:00) | 8.2 approved: "The tap is recorded." |
| T02 | `approved` | `send_started` | `sending` | the request is handed to the gateway | 8.2 sending: "Handed to the gateway." |
| T03 | `approved` | `timer_fired` | `approved` | queued send at 09:00 and the 8.1 checks still pass: the request goes out | 8.1 row 4: "We'll send at 9:00am", and queue it |
| T04 | `approved` | `timer_fired` | `send_failed` | queued send at 09:00 but an 8.1 check now fails (paused, opted out, too close) | 8.1 "If it fails": do-it-yourself options |
| T05 | `sending` | `send_accepted` | `sent` | the gateway accepted the request | 8.2 sent: WhatsApp status webhooks |
| T06 | `sending` | `send_failed_temp` | `sending` | temporary failure with retries left (10 s, 60 s, 5 min) | 8.4 "Retry up to 3 times" |
| T07 | `sending` | `send_failed_temp` | `send_failed` | temporary failure after the third retry | 8.4 "Then send_failed." |
| T08 | `sending` | `send_failed_perm` | `send_failed` | permanent failure: no retry, venue flagged for ops | 8.4 permanent failure: "No retry. send_failed. Flag the venue for ops." |
| T09 | `sending` | `timer_fired` | `sending` | retry timer: resend under the same key | 8.4 temporary failure |
| T10 | `sent` | `message_status` | `delivered` | delivered status for the request | 8.2 sent / delivered / read |
| T11 | `sent`, `delivered` | `message_status` | `read` | read status for the request | 8.2 read: "Seen" |
| T12 | `sent`, `followed_up` | `message_status` | `send_failed` | failed status for the request before delivery (also when it arrives after the follow-up) | 8.2 send_failed: "Could not send." |
| T13 | `counter_offered` | `message_status` | `confirmed` | delivered status for the counter-offer acceptance | 8.5 OTHER_TIME: "On accept: send the acceptance; confirmed when it is delivered." |
| T14 | `sent`, `delivered`, `read` | `timer_fired` | `followed_up` | T1 reply window ends with no reply: one follow-up template | 8.3 T1: "Send one follow-up template. State followed_up." |
| T15 | `sent`, `delivered`, `read`, `waiting`, `followed_up` | `timer_fired` | `no_reply` | T2 (45 min from the first send) or the one keep-waiting extension ends | 8.3 T2: "State no_reply." |
| T16 | `sent` | `timer_fired` | `sent` | not delivered 5 min after sent: tell the organiser, timers keep running | 8.3 not delivered |
| T17 | `approved`, `sending`, `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `needs_info`, `counter_offered`, `deposit_info`, `human_review`, `no_reply` | `timer_fired` | `expired` | hard stop, 2 hours before the requested time | 8.3 hard stop: "Any waiting state becomes expired." |
| T18 | `deposit_info` | `timer_fired` | `human_review` | hard stop with "I've paid" tapped: the desk takes it, nothing is released | plan/12 2.3 and 2.5: deposit marked paid, no automatic release |
| T19 | `counter_offered` | `timer_fired` | `counter_offered` | counter reminder at 10 minutes | 8.3 counter-offer hold: "One reminder at 10 minutes." |
| T20 | `counter_offered` | `timer_fired` | `no_reply` | counter hold expires: the venue is asked to release it | 8.3 counter-offer hold: "state no_reply, with the same options" |
| T21 | `clarifying` | `timer_fired` | `human_review` | clarify window ends inside desk hours | 8.3 clarify: "human_review in desk hours" |
| T22 | `clarifying` | `timer_fired` | `clarifying` | clarify window ends outside desk hours: the organiser sees the venue's words | 8.3 clarify: "otherwise show the organiser the venue's words" |
| T23 | `confirmed` | `timer_fired` | `completed` | 3 hours after the booked time | 8.6: "3 hours after the booked time: completed" |
| T24 | `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `needs_info`, `no_reply`, `deposit_info` | `venue_reply` | `confirmed` | YES with confidence 0.90 or more and nothing changes the time, date or size | 8.5 YES: "confirmed" |
| T25 | `sent`, `delivered`, `read`, `waiting`, `followed_up`, `needs_info`, `no_reply` | `venue_reply` | `clarifying` | YES under 0.90, a bare "ok" to a follow-up, or Unclear: the first time | 8.5 YES, unsure / Unclear: "clarifying" |
| T26 | `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `needs_info`, `no_reply` | `venue_reply` | `human_review` | a second unclear reply | 8.5: "A second unclear reply goes to human_review." |
| T27 | `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `needs_info`, `no_reply`, `deposit_info`, `counter_offered` | `venue_reply` | `declined` | NO: a clear refusal or fully booked with no offer | 8.5 NO: "declined, then re-plan" |
| T28 | `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `needs_info`, `no_reply`, `deposit_info`, `counter_offered` | `venue_reply` | `counter_offered` | OTHER_TIME, or a yes that changes time, date or size; in `counter_offered` the latest offer replaces the open one, and an acceptance already sent for the old one counts for nothing | 8.5 OTHER_TIME: "counter_offered. Always the organiser's tap." |
| T29 | `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `no_reply` | `venue_reply` | `waiting` | NEEDS_INFO answerable from the approved details, rounds 1 and 2 | 8.5 NEEDS_INFO: "Answer alone only from the approved details … At most 2 rounds." |
| T30 | `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `needs_info`, `no_reply` | `venue_reply` | `needs_info` | NEEDS_INFO we cannot answer, or after 2 rounds: to the organiser | 8.5 NEEDS_INFO: "Anything else goes to the organiser." |
| T31 | `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `needs_info`, `no_reply` | `venue_reply` | `deposit_info` | DEPOSIT: the venue asks for money | 8.5 DEPOSIT: "deposit_info" |
| T32 | `approved`, `sending`, `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `needs_info`, `counter_offered`, `deposit_info`, `human_review`, `no_reply`, `send_failed` | `venue_reply` | `venue_opted_out` | STOP, in English or Swahili | 8.5 STOP: "venue_opted_out at once. Opt-out recorded. No further messages. Ops told." |
| T33 | `approved`, `sending`, `send_failed`, `confirmed`, `counter_offered`, `deposit_info`, `human_review`, `no_reply`, `declined`, `expired`, `withdrawn`, `cancelled_by_user`, `cancelled_by_venue`, `venue_opted_out`, `completed`, `no_show` | `venue_reply` | (stays) | a reply that does not move the state: noted and shown (by message ID) to the organiser or the desk; a STOP after the end is still recorded | 8.5 and 8.7; plan/03 section 4 layer 4: "Its words are shown to the organiser as a quote" |
| T35 | `confirmed` | `venue_reply` | `cancelled_by_venue` | NO after confirmation with no ask open, by button or at confidence 0.90 or more: the venue cancels. A no to an open ask answers that ask only; a less sure no is noted and goes to the desk | 8.6: "The venue cancels: cancelled_by_venue. Re-plan starts at once; the organiser is told first." |
| T36 | `counter_offered` | `accept_counter` | `counter_offered` | organiser's tap matches the offered time: the acceptance is sent | 8.5 OTHER_TIME: "Always the organiser's tap. On accept: send the acceptance" |
| T37 | `counter_offered` | `decline_counter` | `declined` | organiser says no to the other time | 8.2 declined: "Re-plan" |
| T38 | `needs_info` | `organiser_answer` | `waiting` | the organiser's answer, on a tap, is sent | 8.5 NEEDS_INFO: "Anything else goes to the organiser." |
| T39 | `deposit_info` | `deposit_paid` | `deposit_info` | the organiser paid the venue directly and tapped "I've paid" | 8.5 DEPOSIT: "the organiser pays the venue directly and taps I've paid" |
| T40 | `no_reply` | `keep_waiting` | `waiting` | once, and only if 30 more minutes still end 3 hours before the booking | 8.3 T2: "keep waiting once more for 30 minutes" |
| T41 | `draft`, `approved`, `sending`, `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `needs_info`, `counter_offered`, `deposit_info`, `human_review`, `no_reply`, `send_failed` | `withdraw` | `withdrawn` | the user or the Plan moved on before an answer (GD-5: released automatically) | 8.2 withdrawn: "The user moved on before an answer." |
| T42 | `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `needs_info`, `deposit_info`, `human_review`, `no_reply` | `user_reported_confirmed` | `confirmed` | the organiser says the venue said yes: confirmed_by user_reported | 8.5: "stored as confirmed_by: user_reported" |
| T43 | `human_review` | `desk_confirm` | `confirmed` | a person on the desk confirms | 8.5: "confirmed only by a venue's clear yes or a person on the desk" |
| T44 | `human_review` | `desk_decline` | `declined` | the desk reads it as a no | 8.2 declined |
| T45 | `human_review` | `desk_resume` | `waiting` | the desk hands it back to wait for the venue | 8.2 human_review: "The desk is reading an unclear reply." |
| T46 | `confirmed` | `cancel` | `cancelled_by_user` | organiser's cancel tap matches: the cancel message is sent | 8.6: "A tap, then a cancel message. cancelled_by_user." |
| T47 | `confirmed` | `venue_cancelled` | `cancelled_by_venue` | the venue cancels (by call, noted by the desk) | 8.6: "The venue cancels" |
| T48 | `confirmed` | `venue_reports_no_show` | `no_show` | after the booked time, the venue reports a no-show | 8.6: "unless the venue reported a no-show" |
| T49 | `confirmed` | `party_size_changed` | `confirmed` | size changes by 1 or 2 from the last tapped size: told inside the approved booking and opened as an ask (a venue no puts the size back); more: a draft for the tap; a size outside 1 to 40 is refused | 8.6 party size rows |
| T50 | `confirmed` | `change` | `confirmed` | organiser's change tap matches and no other ask is open (else `change_already_open`): the change request is sent and opened as an ask; applied only on the venue's yes to it | 8.6: "Party size changes by more than 2, or the time changes: A draft for the organiser's tap." |
| T51 | `confirmed` | `running_late` | `confirmed` | organiser's running-late tap matches and no other ask is open: the venue is told; a venue no goes to the organiser and the desk, the table stands | 8.6: "Running late over 15 minutes: A draft for the organiser's tap." |
| T58 | `confirmed` | `timer_fired` | `confirmed` | the ask window (45 minutes) ends with no answer: an unanswered change is not applied and the tapped size goes back | 8.6 change: a draft for the organiser's tap; applied only on the venue's yes |
| T59 | `counter_offered` | `venue_reply` | `confirmed` | a clear YES (0.90 or more) after the acceptance was sent: the reply proves delivery | 8.5 OTHER_TIME: "On accept: send the acceptance; confirmed when it is delivered." |
| T60 | `cancelled_by_user` | `organiser_told_venue` | `cancelled_by_user` | the organiser says they told the venue themselves: clears "venue not told" | 8.6: "A tap, then a cancel message. cancelled_by_user." |
| T52 | `withdrawn`, `expired` | `send_accepted` | (stays) | a request in flight went out after the booking ended: send the closing note | 8.3 hard stop: "Send the venue one no longer needed, thank you message" |
| T53 | every state | `timer_fired` | (stays) | a timer the state moved past, or one not due: ignored | 8.3: "If the state moved on, the timer does nothing." |
| T54 | `approved`, `sending`, `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `needs_info`, `counter_offered`, `deposit_info`, `human_review`, `confirmed`, `declined`, `no_reply`, `expired`, `send_failed`, `withdrawn`, `cancelled_by_user`, `cancelled_by_venue`, `venue_opted_out`, `completed`, `no_show` | `message_status` | (stays) | a status that does not move this state (late, repeated, another message): ignored | 8.4 duplicates |
| T55 | `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `needs_info`, `counter_offered`, `deposit_info`, `human_review`, `confirmed`, `declined`, `no_reply`, `expired`, `send_failed`, `withdrawn`, `cancelled_by_user`, `cancelled_by_venue`, `venue_opted_out`, `completed`, `no_show` | `send_accepted` | (stays) | a repeated acceptance (a retried unit of work): ignored | 8.4: "The gateway refuses a repeat." |
| T56 | `approved`, `sending`, `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `needs_info`, `counter_offered`, `deposit_info`, `human_review`, `confirmed`, `declined`, `no_reply`, `expired`, `send_failed`, `withdrawn`, `cancelled_by_user`, `cancelled_by_venue`, `venue_opted_out`, `completed`, `no_show` | `send_failed_temp` | (stays) | a temporary failure of a message after the request (cancel, change, acceptance, follow-up, closing note): retried like the request; after the third retry the organiser is told | 8.4 "Retry up to 3 times"; the organiser must not be told it is done when the venue was not |
| T57 | `approved`, `sending`, `sent`, `delivered`, `read`, `waiting`, `followed_up`, `clarifying`, `needs_info`, `counter_offered`, `deposit_info`, `human_review`, `confirmed`, `declined`, `no_reply`, `expired`, `send_failed`, `withdrawn`, `cancelled_by_user`, `cancelled_by_venue`, `venue_opted_out`, `completed`, `no_show` | `send_failed_perm` | (stays) | a permanent failure of a message after the request: no retry, the organiser is told, the venue is flagged for ops | 8.4 permanent failure: "No retry. … Flag the venue for ops." |

### Timers (8.3), as data

Every timer is a `job_timers` row. The machine keeps the live ones on the booking; a cancelled timer is removed, and a
fire for a timer that is not live, or not yet due, is `ignored` (8.3: "If the state moved on, the timer does nothing").

| Kind | `job_timers.kind` | In the database check today | Due | Then | Plan line |
| --- | --- | --- | --- | --- | --- |
| `queued_send` | `booking_queued_send` | **no: needs a migration** | next 09:00 local (pilot: next desk-hours opening) | re-run the 8.1 context checks with fresh facts; send the request, or send_failed with do-it-yourself options | 8.1 row 4: "We'll send at 9:00am", and queue it, if that still leaves 2 hours. |
| `send_retry` | `booking_send_retry` | **no: needs a migration** | 10 s, then 60 s, then 5 min after each temporary failure | send the same message (the request, or any later one) again under the same key | 8.4 temporary failure: retry up to 3 times: after 10 seconds, 60 seconds, 5 minutes. |
| `reply_window` | `booking_followup` | yes | 20 min (peak: Thu to Sat 17:00-23:00, or a same-day request made after 16:00) or 30 min, from sent | one follow-up template; state followed_up | 8.3 T1: 20 minutes in peak, 30 minutes otherwise, measured from sent. Send one follow-up template. State followed_up. |
| `final_window` | `booking_noreply` | yes | 45 min from the first send | state no_reply; offer call yourself, message yourself, re-plan, or keep waiting once | 8.3 T2: 45 minutes from the first send. State no_reply. |
| `keep_waiting` | `booking_noreply` | yes | 30 min after the organiser taps Keep waiting | state no_reply again (no second extension) | 8.3 T2: keep waiting once more for 30 minutes if that still ends 3 hours before the booking time. |
| `hard_stop` | `booking_hardstop` | yes | requested time minus 2 hours | state expired; one "no longer needed, thank you" to a venue that never answered | 8.3 hard stop: 2 hours before the requested time. Any waiting state becomes expired. |
| `counter_reminder` | `booking_counter_reminder` | **no: needs a migration** | 10 min after the counter-offer | one reminder to the organiser | 8.3 counter-offer hold: one reminder at 10 minutes. |
| `counter_expiry` | `counter_expiry` | yes | 15 to 60 min after the counter-offer | tell the venue the guest could not confirm in time; state no_reply | 8.3 counter-offer hold: 15 minutes (or the venue's stated hold if longer, to a maximum of 60). |
| `clarify` | `booking_clarify` | **no: needs a migration** | 10 min after the clarifying question | human_review in desk hours; otherwise show the organiser the venue's words | 8.3 clarify: 10 minutes for the venue to answer a one-word confirmation. |
| `not_delivered` | `booking_not_delivered` | **no: needs a migration** | 5 min after sent | keep other timers; show "They may be offline" and the call option early | 8.3 not delivered: no delivered status 5 minutes after sent. |
| `ask_window` | `booking_ask_window` | **no: needs a migration** | 45 min after a change, size note or running-late note is sent | close the open ask; an unanswered change is not applied (the organiser is told, call yourself) | 8.6 change, size note and running late: the venue's next reply answers the open message; T2 length (45 minutes) for it to answer. |
| `complete` | `booking_complete` | **no: needs a migration** | booked time plus 3 hours | state completed | 8.6: 3 hours after the booked time, completed, unless the venue reported a no-show. |

### Numbers (8.4 to 8.6)

All in `LIMITS` in `state-machine.ts`: retries after 10 s, 60 s and 5 min; at most 6 messages a booking (a seventh goes
to the desk); YES needs confidence 0.90; 2 rounds of answers alone; size changes of 1 or 2 inside the booking;
completed 3 hours after the table; free-form only inside 24 hours of the venue's last reply.

## How part 1 reads the plan where it is silent

These are choices. Each has a test. Review 1 may overrule any of them; the change is one line each.

1. **`no_reply` still holds the venue.** The venue has our request and may still answer, so a new attempt for the Plan
   is refused until the old one is withdrawn (with its "no longer needed" note). `send_failed` does not hold it.
2. **T2 stops at the first reply.** The 45-minute window and the follow-up are cancelled by any venue reply. Every
   entry into `waiting` afterwards starts a fresh 45-minute window, capped by the hard stop (fix1).
3. **Hard stop covers `no_reply` too.** 8.3 says "any waiting state". The closing note goes only to a venue that never
   answered, as 8.3 says.
4. **A deposit marked paid is never released automatically** (`plan/12` 2.3 and 2.5): at the hard stop it goes to the
   desk, and `withdraw` with reason `plan_moved_on` is refused. The organiser can still withdraw by hand.
5. **STOP after confirmation keeps the table.** The opt-out is recorded, ops are told, the organiser is told; nothing
   more is sent to the venue: a later cancel or change gives the organiser the call-yourself route instead. STOP after
   the end is still recorded.
6. **A reply after we told the venue to release** (counter expiry) is shown, not acted on.
7. **A late acceptance by the gateway** (a request in flight when the booking was withdrawn or expired) sends the
   closing note once.
8. **Queued sends (8.1 row 4).** A tap lasts 30 minutes, but a queued request goes out at 09:00. So part 2 spends the
   approval at the tap (`useApproval`) in the same transaction as the queued `booking_messages` row (status null), and
   the 09:00 send goes out under that recorded approval, after `checkContext` re-checks pauses and opt-in with fresh facts.
9. **Clarify outside desk hours** shows the organiser the venue's words and keeps `clarifying`; the organiser can then
   report "they said yes" (`user_reported`), call, or re-plan.
10. **A size change of 1 or 2** is sent under the request's tap (8.6: "inside the approved booking").
11. **The hold** (`plan/12` 2.3, state `held`, standing approvals) is G8's, in `bookings/hold/`. Part 1 has no `held`
    state. `checkOnePerPlan` already refuses a second hold and a request beside a live hold. When G0 adds `held`,
    `handed_off` and `released` to `plan/03`, G8 adds rows; the table and its tests are built to take them.

## What parts 2 and 3 do

Both parts follow the repo rules: no GitHub Actions; lean local tests; no real venue, number or WhatsApp; no spend.

### The gateway already has a booking flow: one owner only

`services/whatsapp/src/flows/venue.ts` (B06, B22) runs its own booking timers and rules (`bookingTick`, a 15-minute
tap, "only a tap on Yes confirms"). Two machines on one booking would send twice and disagree. **Part 2 makes this
machine the only owner of booking state.** The gateway is the transport: it sends a template or free-form message
under a key, reports `send_accepted` and statuses, and hands over inbound venue messages. Part 2 calls the gateway's
send and inbound layers, not `requestBooking` or `bookingTick`. If that needs a change inside `services/whatsapp`, it is
B22's folder: part 2 asks the orchestrator for a one-line switch there, and does not edit it.

### Write order (bookings README and `supabase/README`)

One database transaction per event, with `update bookings ... where state_version = $loaded`:

1. `bookings` row (state, version, counters).
2. `booking_events`: one row for a `moved` outcome (`from_state`, `to_state`, `cause`, IDs only in `detail`), and
   one row for a `stayed` outcome too (same `from_state` and `to_state`, the event type in `detail`), so steps that
   change facts but not the state ("I've paid", the accept tap, a venue yes to a change, a size note, STOP on a
   confirmed table) leave a trail (8.7, r2 finding 10).
3. `booking_messages`: one row per `send` (outbound, `dedupe_key` = the action's `key`), and the inbound row
   (`wa_message_id`, `parsed_answer`, `parse_confidence`) for a reply.
4. `agent_actions`: one row per `send` with the approval ID, and one per `log_refusal`.
5. `audit_log` last.

Spend the approval only when `next` returns `moved` or `stayed` **and** the step produced the `send` the approval
was for. A step whose message was blocked inside the machine (STOP, the 24-hour window, the message budget) carries a
`log_refusal` action instead; its approval stays unspent. A `refused` outcome (a failed 8.1 check) leaves the
approval unspent, so the organiser can tap again after, say, a pause is lifted.

Timer IDs: the machine's timer ID is text (`<booking>:<kind>:<seq>`); `job_timers.id` is a uuid. Part 3 stores the
machine's ID in `job_timers.payload.timerId` and the worker passes that back in `timer_fired` (the uuid is never shown
to the machine). Guard refusals: when `guardSend` refuses a send the machine already counted (for example a pause
switched on mid-booking), the executor writes the refusal and feeds the machine `send_failed_perm` for that key, so
the organiser is told and sizes and asks are put back as for any message that fails for good. Plan/03 8.3 still says
"the worker checks the version": the plan owner is asked to amend it to this timer contract (r2 finding 16).

`job_timers`: `schedule_timer` inserts a row with `expected_version`. That value is the timer's own generation
(`timerSeq` when it was scheduled), not the booking's `state_version`: it does not change while the timer lives.
The worker passes the timer ID in `timer_fired` and `next` decides (a timer not in `booking.timers` is ignored).
**The worker must not compare `expected_version` with `state_version`**, or every status webhook would stale the
hard stop and the reply timers. `send_retry` rows carry the message `key` to send again; `cancel_timer` sets `fired_at` and
`result = 'cancelled'`. The approval is spent with `useApproval` (`modules/approvals/gate.ts`) in the same
transaction as the send row.

### Part 2: send and read on the gateway simulator (about 4 hours, Opus)

Goal: the machine drives real messages on the simulator. Every fake venue ends as its script says.

| File | What |
| --- | --- |
| `services/agents/src/booking/executor.ts` | Runs `next` for one event and performs its actions through ports (gateway, timers, desk, re-plan, notify, opt-out, log), in order. Runs `guardSend` before each send. An in-memory store for tests. |
| `services/agents/src/booking/read-reply.ts` | Maps a button payload, or `reply.ts`'s reading (rules, then tier L), to a `venue_reply` event: `yes`/`no`/`full`/`counter`/`deposit`/`question`/`stop`/`unclear` to the eight answers; `waitlist` to NO with a note; question fields to `asks`; a counter time onto the request's day. |
| `services/agents/src/booking/gateway-port.ts` | The port the executor sends through and the events it gets back. |
| `services/agents/src/booking/executor.test.ts`, `read-reply.test.ts` | Unit tests. |
| `tests/fake-venues/sim.test.ts` | Replays the 40 venues over the gateway simulator (signed webhooks from `services/whatsapp/src/sim/inbound.ts`), with recorded model answers. |
| `tests/fake-venues/README.md` | How to run the simulation. |
| `services/agents/src/index.ts` | Export the new machine under a namespace (`bookingMachine`), so it does not clash with the old `Booking` names. |

Done when:
- All 40 venues end in their `outcome` over the simulator (test: `sim.test.ts`).
- The reader gives the expected answer for at least 95% of the 48 scripted replies, and 100% for STOP and for every
  injection reply (test: `read-reply.test.ts` on the venue texts with recorded model answers).
- No message leaves without an approval, past a STOP, or over 6 a booking (test: the simulator's outbox, all 40).
- A repeated webhook and a repeated gateway acceptance change nothing (test).
- `agent.ts` is untouched and its tests still pass (the old doc-07 machine stays until part 3 swaps its callers).

### Part 3: routes, timers and the desk hand-off (about 4 hours, Opus; Fable reviews)

Goal: the API runs bookings end to end on the database, with timers and the desk.

| File | What |
| --- | --- |
| `apps/api/src/modules/bookings/routes.ts` | Create a booking (draft), the tap (`POST /bookings/:id/send` after `POST /approvals`), accept or decline a counter, answer a question, "I've paid", keep waiting, withdraw, cancel, change, running late, "they said yes", and the desk's confirm, decline and resume. Each route builds one event and calls the store. |
| `apps/api/src/modules/bookings/store.ts` | Loads a booking, runs the executor, writes in the order above in one transaction with the version check. |
| `apps/api/src/modules/bookings/jobs.ts` | The timer handlers: each fired `job_timers` row becomes a `timer_fired` event; `queued_send` loads fresh 8.1 facts first. |
| `apps/api/src/modules/bookings/desk.ts` | The desk hand-off: `hand_to_desk` creates a desk item; the desk's answer comes back as an event. |
| `apps/api/src/modules/bookings/*.test.ts` | Route, store and timer tests on the server's Postgres. |
| `apps/api/src/worker/handlers.ts` | One line per booking timer kind in `TIMER_JOBS` (the README already asks for this). |
| `supabase/migrations/<new>_b29_booking_agent.sql` | **New file, needs the owner's yes (B08 / G2):** the seven timer kinds marked "no" above, and `bookings.agent_memory jsonb` for the machine's counters (retries, rounds, counter, deposit, live timer IDs). |
| `apps/api/src/modules/bookings/README.md` | Updated. |

Two more writers and one index (r2 findings 12 and 13):
- **The desk's SQL function `private.admin_booking_resolve`** (B21, its owner) moves a booking to `confirmed`,
  `declined` or `needs_info` without `next()`. Part 3 changes the desk screen to call the machine instead
  (`desk_confirm`, `desk_decline`, and a new desk-to-`needs_info` row), with B21's yes. Until then the loader rebuilds
  `confirmed` from `bookings.confirmed_slot` and schedules `complete`, and `next` must never meet a `confirmed` booking
  with `confirmed` null (part 3 test). The bookings README line "Every state change goes through next()" is true only
  after that change.
- **The index `bookings_one_active_per_plan`** treats `draft` as active and `no_reply` as finished;
  `checkOnePerPlan` does the opposite. Part 3 withdraws a left-behind draft before it makes a new one, and refuses to
  wake a `no_reply` booking (keep waiting, a late venue yes) while a newer attempt is open. Which side is right for
  `no_reply` is a migration and needs the owner's yes.

Done when:
- A `stayed` step writes one `booking_events` row, and a blocked send writes a `log_refusal` row and leaves the
  approval unspent (test).
- A booking runs from tap to `confirmed` and to `expired` on the database, with every `job_timers` row fired or
  cancelled at the end (test).
- Two events for the same booking at once: one wins, the other retries on the new version (test).
- Each timer kind fires through the worker at its due time and does nothing once the state moved on (test).
- A send with no approval, an expired one, or one for other details is refused and logged, and nothing is sent (test).
- `hand_to_desk` creates a desk item, and the desk's confirm gives `confirmed_by = 'human'` (test).
- No route lets a person act on a booking that is not theirs (test: `mayApprove`).

### Not in B29

`bookings/self/` (G4: self routes, the sheet's answers, the log, check-in) and `bookings/hold/` (G8: hold, guards,
release, T25, swap). The live run on the Meta test number with a team phone playing the venue (B29's last step) waits
for the founder's Meta account.
