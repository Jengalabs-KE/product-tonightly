Status: finished
Branch: `oracle/p10b29-part2-mac` (Mac worktree), on top of `oracle/p10b29-fix-mac` (fast-forwarded to `7889e63c` first; that only added review notes).
What I did: B29 part 2 as `services/agents/src/booking/DESIGN.md` "Part 2: send and read on the gateway simulator" asks: the booking executor, the reply reader and the replay of the 40 fake venues (and the 7 holds) over the WhatsApp gateway simulator. Part 1 (`state-machine.ts`, `rules.ts`), `agent.ts`, `reply.ts`, `venues.json`, `venues.test.ts`, everything under `services/whatsapp/` and `.github/` are unchanged.

## Files

| File | What |
| --- | --- |
| `services/agents/src/booking/executor.ts` | New. `BookingExecutor` runs `next` for one event and everything it leads to, through ports (store, approvals, gateway, timers, effects, facts, reader). Before each send: `guardSend`, then the approval (a new tap unspent or spent for this key; a covered send needs the request's approval spent for the request's key). Writes in the DESIGN order, spends the approval after the write, then calls the gateway and feeds its answer back (`send_accepted`, `send_failed_temp`, `send_failed_perm`). Refused sends are fed back as `send_failed_perm`. In-memory store, approvals, timers and effects. |
| `services/agents/src/booking/gateway-port.ts` | New. The port and its events, the button IDs (the gateway's `v1:bk:<booking>:yes\|no\|alt`), and the words of every message to a venue (from the booking and the organiser's own answer only; each free-form message says it is from an AI assistant). |
| `services/agents/src/booking/read-reply.ts` | New. Button, then `reply.ts` rules (reused), then one tier-L model call with a wider schema. STOP words by rules, bare acks, two guards against the rules reading a yes as a no, and a yes from a flagged (instruction-like or markup) message capped at 0.70. |
| `services/agents/src/booking/read-reply.recorded.json` | New. **Hand-written stand-in** model answers for the 34 scripted replies the rules cannot read (35 before the r1 fixes), copied from the expected answers. Not model output; no model was called. |
| `services/agents/src/booking/machine.ts`, `services/agents/src/index.ts` | New barrel; `index.ts` adds `export * as bookingMachine`. The old `BookingAgent` export stays. |
| `services/agents/src/booking/executor.test.ts`, `read-reply.test.ts` | New unit tests (15 and 14). |
| `tests/fake-venues/sim-gateway.ts` | New. The adapter from the executor's gateway port to the gateway simulator: the real `Sender`, `FakeGraph`, `InboundBuilder`, signature check, parser and de-duplication store. |
| `tests/fake-venues/sim.test.ts` | New. The 40 venues, the 7 holds, the outbox checks, the repeat tests. `SIM_TRANSCRIPT=fv-14` prints one venue's messages. |
| `tests/fake-venues/README.md`, `services/agents/src/booking/DESIGN.md` | How to run the simulation; "Part 2: built" note and the status line. |

## Done when (DESIGN part 2 and the brief)

1. All 40 venues end in their `outcome` over the simulator: yes (`sim.test.ts`, 40 tests). The 7 hold scripts too, with a test-only stand-in for the missing `venue_hold_request` template (7 tests), plus one test that without it the gateway refuses the hold and the booking ends `send_failed` with a self route.
2. Reader: **only partly shown** (review r1 finding 2). 28 of the 62 scripted replies are decided without a model (22 by rules, 4 buttons, 2 with nothing left after the injection lines) and all 28 are right, tested on their own. The other 34 use hand-written stand-in answers, so "62 of 62" and the 95% mark prove the wiring, not a model. Every STOP (3) and every injection reply (4) is decided by rules or by nothing, and hostile stand-ins show the guards hold whatever a model says. Real tier-L recordings need a live model and money: **Nilay's call, before the part 3 live run.**
3. Outbox of all 40 runs (and the 7 holds): every message has its outbound row, an `agent_actions` send row and a spent approval (a covered send names the request's approval, spent for the request's key); nothing after a STOP; at most 6 per booking; the first is the request template; no venue words go back out.
4. Repeats: the same signed webhook twice (duplicate, version unchanged), the same inbound past the gateway's de-duplication (stored row stops it), past that too (the machine's `seenInbound`), a repeated and a late lower status, a repeated `send_accepted`, and the same key handed to the gateway again (its send layer refuses it and names the first message; the outbox stays at 1).
5. `agent.ts` untouched; `test/booking.test.ts` passes (30). `bookingMachine` exported (tested in `executor.test.ts`).
6. README and DESIGN updated.

## Tests run (Mac, before each push; last run on the final commit)

- `pnpm --filter @tonightly/agents exec vitest run src/booking`: `Test Files 4 passed (4)`, `Tests 1251 passed (1251)`.
- `pnpm --filter @tonightly/agents exec vitest run` (whole package): `Test Files 20 passed (20)`, `Tests 1653 passed (1653)`.
- `pnpm --filter @tonightly/agents lint`: exit 0. `pnpm --filter @tonightly/agents typecheck`: exit 0.
- `pnpm --filter @tonightly/tests exec vitest run fake-venues`: `Test Files 2 passed (2)`, `Tests 110 passed (110)` (52 in `sim.test.ts`).
- `pnpm --filter @tonightly/tests typecheck`: exit 0. `pnpm --filter @tonightly/tests lint`: exit 0.
- `pnpm --filter @tonightly/whatsapp-gateway test` (the adapter uses the gateway's `ctx`): `Test Files 18 passed (18)`, `Tests 355 passed (355)`.
- No network, no live model, no WhatsApp, no CI, no workflow run.

## Needs another owner

- **B22 (`services/whatsapp`), one switch:** `Gateway.handleWebhook` hands venue-line messages to its own booking flow (`handleVenueMessage`) and failed statuses to `bookingDeliveryFailed`. Part 3 needs a gateway option (for example `GatewayDeps.venueBookings: (ev: InboundEvent) => Promise<void>`) that sends venue-line messages and booking-message statuses to that handler instead, while the gateway keeps its own STOP handling (opt-out list) and the 24-hour window. Until then the simulator adapter calls the same pieces itself. `requestBooking` and `bookingTick` must then not run for these bookings.
- **B22, a template:** `venue_hold_request` is not in `templates/catalogue.ts`. The hold request is refused without it. The stand-in in `sim-gateway.ts` shows the values the executor sends: party size, day, time, confirm-by time, guest first name, and the three quick-reply buttons. It needs Meta's approval like the other templates.
- **Plan owner (noted in DESIGN, not changed):** a tap on "Suggest another time" carries no time, so 8.5 reads it as Unclear and the venue gets the one-word check, not "what time can you do?".

## Decisions I made

- A send is written and its approval spent before the gateway call; a permanent gateway refusal after that leaves it spent (the message was handed over). Guard and covered-check refusals happen before the write and leave it unspent.
- The executor replaces any approval on an event with the stored row, so a stale copy of a spent approval, or one not on file, is refused.
- The inbound `booking_messages` row is written after the step it caused, so a step that fails is read again on the gateway's next delivery.
- The reader's model call is tier L (`medium`) as DESIGN says; `reply.ts` uses `small`. Its schema is wider than `reply.ts`'s (a list of asked fields, an offered size and hold time, `changesDetails`). `reply.ts` itself is unchanged.
- The simulated venue phone reports a status a minute after every message; fv-10's "Another time: we have 9:30pm" is sent as typed text, since a template button tap carries no time.

## Left for part 3

The Postgres store (one transaction per event, the version check), `useApproval` from `modules/approvals/gate.ts` in place of `MemoryApprovals`, `job_timers` in place of `MemoryTimers`, the desk and notify effects, and the gateway switch above.

## Review round 1 fixes (4 Dec 2026)

Review: `.review/p10b29-p2-r1.md` (1 blocker, 2 majors, 10 minors), with its "Fixes" table at the end. Commits:
`fd001953` (fix1: routing, minor 7), `d7e4b87b` (fix2: reader guards, major 3, minors 4 to 6), `5ae2e51a` (fix3:
stand-in honesty and hostile stand-ins, major 2; DESIGN), `c6823f62` (fix4: minors 10 and 11), then this hand-over.

Fixed: blocker 1, majors 2 and 3, minors 4, 5, 6, 7, 10 (`failed` final; the `retry_of_unknown_message` check), 11.
Left open: minors 8, 9, 12 and the third part of 10 (below). Part 1, `reply.ts`, `agent.ts`, `venues.json`,
`services/whatsapp/` and `.github/` are unchanged. No model, network or spend.

### Shape changes part 3 must absorb

All in `executor.ts`; `gateway-port.ts` and `read-reply.ts` keep their public shapes (only additions).
- **`BookingStorePort` has two new required methods:** `addUnrouted(row: UnroutedRow)` and
  `unrouted(waMessageId): UnroutedRow | null`. The Postgres store makes `addUnrouted` a desk item (`desk.ts`) listing
  the candidate bookings; `booking_messages` cannot hold it (`booking_id` is not null). `unrouted()` stops a
  redelivery making a second item.
- **New exported types:** `UnroutedRow`, `UnroutedReason`, `RouteBy`.
- **`InboundRow` gains an optional `routedBy?: RouteBy`.**
- **New public method `BookingExecutor.deliverTo(bookingId, ev, now, body)`:** the desk's route for an unrouted
  message once it picks the booking (reads it for that booking and applies it).
- **Routing changed (behaviour, not shape):** `onGatewayEvent` no longer takes "the newest booking with the request
  out". Order: button payload, reply context, the only live booking, the only booking ever asked; otherwise the desk.
  A STOP with several candidates is applied to all of them at once. Unknown numbers (`placeId` null) are still dropped.
- `read-reply.ts` adds exports `isStopText(text)` and `FLAGGED_CONFIDENCE_CAP` (0.7). `onRequestDay` now moves an
  offer from 00:00 to 05:59 to the next day for a request at noon or later.

### Left for part 3 or B22

- **Minor 8 (part 3):** the approval is spent before the gateway call, so a gateway `failed_perm` before transport
  (opted out, no consent, a missing template) leaves it spent. Decide: write a `send_refused_by_gateway`
  `agent_actions` row with the reason, or release the spend when the refusal came before transport.
- **Minor 9 (part 3):** the Postgres contract: one transaction per event in the DESIGN order (bookings,
  booking_events with IDs and the event type in `detail`, booking_messages, agent_actions, audit_log last), effects
  (desk, notify, timers) after commit, and the invariant check before `save`.
- **Minor 10, third part (part 3):** a status that arrives before its `waMessageId` is stored is dropped for good
  (the gateway already claimed its de-duplication key). Park it and replay it once the row has the ID.
- **Minor 12 (B22 switch):** the simulator adapter uses gateway internals and skips some steps. The switch
  (`GatewayDeps.venueBookings` or similar, handing venue-line messages and booking statuses to this executor) must
  keep every step `Gateway.handleWebhook` and `onMessage` / `onStatus` do today, in this order:
  1. `verifySignature` on the raw body (401 if bad).
  2. `parseWebhook`; an unreadable or foreign payload is acknowledged (200) and ignored.
  3. Drop an event older than the de-duplication window (a replay it no longer remembers).
  4. Claim the de-duplication key (`m:<id>`, `s:<id>:<status>`); release it if the handler throws.
  5. Messages: only on our own numbers (`lineOf`), with a readable timestamp.
  6. `vault.put` (the number, kept encrypted, needed to reply).
  7. `consent.markBack`.
  8. `windows.opened` (the 24-hour window, per line).
  9. `classify`: a `CLAIM <code>` goes to the claim flow, not the executor.
  10. STOP on the venue line: the opt-out list (`optOut.add`), the consent withdrawal (`venue_booking_requests`),
      the venue's `optedIn = false` and `revokedBy`, and the reply to the venue; then the executor gets the STOP too.
  11. START on the venue line: lift the venue's own STOP (not a page switch-off or an ops pause), re-register the
      opt-in, reply.
  12. A venue that said STOP gets nothing until START (the send layer keeps refusing).
  13. Unknown numbers on the venue line get the "venue line only" reply (STOP and START still work for them).
  14. Statuses: `statuses.update`, `meter.settle` (pricing), then the executor (instead of `bookingDeliveryFailed`).
  15. The send side stays as is: opt-out, consent, the template catalogue, the 24-hour window, the idempotency key,
      the per-recipient gap and the budget (`Sender`).
  `requestBooking`, `bookingTick` and `handleVenueMessage`'s booking logic must not run for these bookings. The sim's
  `sendFacts` should follow the opt-out list, so `guardSend`'s opt-out branch is exercised.
- **Nilay's call:** real tier-L recordings of the 34 replies the rules cannot read (a live model, a small spend),
  before the part 3 live run. Until then the model path's accuracy is unproven.

### Tests after the fixes (Mac, on c6823f62)

- `pnpm --filter @tonightly/agents exec vitest run src/booking`: 4 files, 1270 passed.
- `pnpm --filter @tonightly/agents lint`: exit 0. `typecheck`: exit 0.
- `pnpm --filter @tonightly/tests exec vitest run fake-venues`: 2 files, 114 passed.
- `pnpm --filter @tonightly/tests typecheck`: exit 0. `lint`: exit 0.
- `pnpm --filter @tonightly/whatsapp-gateway test`: 18 files, 355 passed.
- The whole agents package (not in the required list): 1672 passed in 14 of 15 runs; one run had 1 failure that did
  not come back in 14 reruns (name not caught). The `src/booking` runs passed every time.
