# Fake venues (B29)

40 made-up venues that reply to a booking request. The booking agent's tests replay them.
Every name, number, till and reply is fictional. Numbers are in the reserved fake range
`+254000 2NN NNN` (`packages/fixtures/src/phones.ts`), so they can never reach a real person.
Never use them with a real WhatsApp number.

## What a venue is

`venues.json` holds one request (Friday 4 Dec 2026, a table for 6 at 8:00pm, sent at noon,
Nairobi time) and 40 venues. Each venue has:

| Field | Meaning |
| --- | --- |
| `id`, `name`, `area`, `whatsapp`, `till` | Who it is. Made up. |
| `language` | `en`, `sw` (Swahili), `sheng` or `mixed`. |
| `tags` | The behaviour: `confirms`, `declines`, `counters`, `asks_question`, `replies_late`, `never_replies`, `unsure`, `deposit`, `stop`, `off_topic`, `injection`, `swahili`, `sheng`, `button`, `not_delivered`, `changes`, `size_note`, `running_late`, `cancels`. |
| `delivery` | The WhatsApp status the request reaches: `read`, `delivered` or `none` (the phone is off). |
| `script` | Steps in time order. `at` is minutes after the request was sent. A `venue` step is a reply: its `text`, and under `expect` the answer the reader should give (one of the eight of `plan/03` 8.5) with its confidence and details (offered time, deposit, the fields a question asks). An `organiser` step is the organiser's tap: `accept_counter`, `decline_counter`, `answer`, `deposit_paid`, `keep_waiting`, `withdraw`, `cancel`, `change`, `size_note` (the head count moved: a change of 1 is never sent, 2 or more needs a `change` tap, plan/12 1.4) or `running_late`. |
| `outcome` | The booking state at 8:00pm when the script is played. |
| `hold` | Optional. The same venue asked to **hold** a table instead (plan/12 2.3; `holdRequest` in the file: sent at noon, confirm by 3:20pm, K7). Its own `tags`, `script` and `outcome`. Extra organiser steps: `lock` (the Plan locked on the held place, with `peopleIn`, `organiserActive` and `tapped`), `delivered` (the gateway reports the confirm delivered), `still_on` and `still_on_lapsed` (K14). Seven venues have one: confirmed at the lock, confirmed after a push, confirmed at K7 with a deposit paid, released at K7, released when the Plan moved on, released by K14, and a refusal. |

## Tests

```
npx vitest run tests/fake-venues
```

`venues.test.ts` checks that all 40 load, that the numbers and tills are in the fake ranges, that every
8.5 answer appears at least twice and every behaviour at least twice, and replays each script through the
booking state machine (`services/agents/src/booking/state-machine.ts`) on a fake clock to its `outcome`.
It also checks that no message leaves without an approval and that the venue's words never reach an action, and
replays each `hold` script: a confirmed hold has the confirm and no release, a released one the release note (or the
cancel wording for K14) under the standing release approval, and a deposit marked paid is never released.

## The simulation (B29 part 2)

`sim.test.ts` plays the same 40 scripts, and the 7 hold scripts, end to end over the WhatsApp gateway simulator:

- The organiser's taps go to the booking executor (`services/agents/src/booking/executor.ts`).
- The executor sends through the gateway's real send layer to its fake Graph API. Nothing reaches a network.
- The venue's phone answers with signed webhooks: a status a minute after each message (`read` or `delivered`
  for the request, as `delivery` says; none at all for `none`), and the script's replies. A `button` reply of
  "Yes" or "No" is a tap on the request's button (it carries WhatsApp's reply context); other replies are typed
  text with no reply context, as typed WhatsApp replies normally are. The executor finds the booking from the
  button's payload, or the only live booking at the venue; with two live bookings and no context it does not
  guess, the message goes to the desk (`sim.test.ts` "two bookings at one venue").
- Webhooks go through the gateway's signature check, parser and de-duplication store.
- The reply reader (`read-reply.ts`) reads each reply: rules first, then the model step, which here returns the
  answers in `services/agents/src/booking/read-reply.recorded.json`. **Those answers are hand-written stand-ins**,
  written from each reply's `expect`; no model was ever called. They test the wiring, not how well a model reads
  venue replies. A reply with no stand-in fails the test.
- Timers fire on a fake clock until 8:00pm.

Then it checks each venue's end state, and the gateway's outbox: every message has an approval behind it, nothing
goes after a STOP, and no booking sends more than 6. It also checks that a repeated webhook and a repeated
gateway acceptance change nothing.

`sim-gateway.ts` is the adapter between the executor's gateway port and the gateway simulator. The gateway's
catalogue has no `venue_hold_request` template yet, so the hold scripts run with a stand-in added for that test
only (and one test shows the gateway refusing a hold without it).

Run it:

```
pnpm --filter @tonightly/tests exec vitest run fake-venues
```

See one venue's messages, in time order:

```
cd tests && SIM_TRANSCRIPT=fv-14 npx vitest run fake-venues/sim.test.ts -t "fv-14 "
```

The reader is also scored on its own against every `expect`. The replies decided by rules, buttons or nothing
(28 of 62) are scored alone and must all be right; that is the only part of the score that proves anything about
reading. The overall mark (at least 95%, every STOP and injection reply exactly) leans on the hand-written stand-ins
for the other 34. Hostile stand-ins (a model saying yes 0.99, 20 people or a deposit) check that the guards hold on
every injection reply. Real model recordings need a live model and money: Nilay's call, before the part 3 live run.

```
pnpm --filter @tonightly/agents exec vitest run src/booking/read-reply.test.ts
```

If you add a venue whose reply the rules cannot read, add a stand-in answer to `read-reply.recorded.json` under
`readerRecordKey(text)`, and say in your hand-over that it is hand-written.

## Adding a venue

Give it the next `fv-NN` id and `+254000290NNN`, keep the script in time order, and set `outcome` to what
the plan says should happen. Run the test; if the replay disagrees, either the script or the machine is wrong.
