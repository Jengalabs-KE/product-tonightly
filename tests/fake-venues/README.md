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
<<<<<<< HEAD
| `tags` | The behaviour: `confirms`, `declines`, `counters`, `asks_question`, `replies_late`, `never_replies`, `unsure`, `deposit`, `stop`, `off_topic`, `injection`, `swahili`, `sheng`, `button`, `not_delivered`. |
| `delivery` | The WhatsApp status the request reaches: `read`, `delivered` or `none` (the phone is off). |
| `script` | Steps in time order. `at` is minutes after the request was sent. A `venue` step is a reply: its `text`, and under `expect` the answer the reader should give (one of the eight of `plan/03` 8.5) with its confidence and details (offered time, deposit, the fields a question asks). An `organiser` step is the organiser's tap: `accept_counter`, `decline_counter`, `answer`, `deposit_paid`, `keep_waiting` or `withdraw`. |
| `outcome` | The booking state at 8:00pm when the script is played. |
=======
| `tags` | The behaviour: `confirms`, `declines`, `counters`, `asks_question`, `replies_late`, `never_replies`, `unsure`, `deposit`, `stop`, `off_topic`, `injection`, `swahili`, `sheng`, `button`, `not_delivered`, `changes`, `size_note`, `running_late`, `cancels`. |
| `delivery` | The WhatsApp status the request reaches: `read`, `delivered` or `none` (the phone is off). |
| `script` | Steps in time order. `at` is minutes after the request was sent. A `venue` step is a reply: its `text`, and under `expect` the answer the reader should give (one of the eight of `plan/03` 8.5) with its confidence and details (offered time, deposit, the fields a question asks). An `organiser` step is the organiser's tap: `accept_counter`, `decline_counter`, `answer`, `deposit_paid`, `keep_waiting`, `withdraw`, `cancel`, `change`, `size_note` (the head count moved: a change of 1 is never sent, 2 or more needs a `change` tap, plan/12 1.4) or `running_late`. |
| `outcome` | The booking state at 8:00pm when the script is played. |
| `hold` | Optional. The same venue asked to **hold** a table instead (plan/12 2.3; `holdRequest` in the file: sent at noon, confirm by 3:20pm, K7). Its own `tags`, `script` and `outcome`. Extra organiser steps: `lock` (the Plan locked on the held place, with `peopleIn`, `organiserActive` and `tapped`), `delivered` (the gateway reports the confirm delivered), `still_on` and `still_on_lapsed` (K14). Seven venues have one: confirmed at the lock, confirmed after a push, confirmed at K7 with a deposit paid, released at K7, released when the Plan moved on, released by K14, and a refusal. |
>>>>>>> origin/main

## Tests

```
npx vitest run tests/fake-venues
```

`venues.test.ts` checks that all 40 load, that the numbers and tills are in the fake ranges, that every
8.5 answer appears at least twice and every behaviour at least twice, and replays each script through the
booking state machine (`services/agents/src/booking/state-machine.ts`) on a fake clock to its `outcome`.
<<<<<<< HEAD
It also checks that no message leaves without an approval and that the venue's words never reach an action.
=======
It also checks that no message leaves without an approval and that the venue's words never reach an action, and
replays each `hold` script: a confirmed hold has the confirm and no release, a released one the release note (or the
cancel wording for K14) under the standing release approval, and a deposit marked paid is never released.
>>>>>>> origin/main

B29 part 2 replays the same scripts over the WhatsApp gateway simulator and scores the reply reader
against each `expect` (see `services/agents/src/booking/DESIGN.md`).

## Adding a venue

Give it the next `fv-NN` id and `+254000290NNN`, keep the script in time order, and set `outcome` to what
the plan says should happen. Run the test; if the replay disagrees, either the script or the machine is wrong.
