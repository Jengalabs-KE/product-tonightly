Status: finished
Branch: `oracle/p10b29-part2-mac` (Mac worktree), on top of `oracle/p10b29-fix-mac` (fast-forwarded to `7889e63c` first; that only added review notes).
What I did: B29 part 2 as `services/agents/src/booking/DESIGN.md` "Part 2: send and read on the gateway simulator" asks: the booking executor, the reply reader and the replay of the 40 fake venues (and the 7 holds) over the WhatsApp gateway simulator. Part 1 (`state-machine.ts`, `rules.ts`), `agent.ts`, `reply.ts`, `venues.json`, `venues.test.ts`, everything under `services/whatsapp/` and `.github/` are unchanged.

## Files

| File | What |
| --- | --- |
| `services/agents/src/booking/executor.ts` | New. `BookingExecutor` runs `next` for one event and everything it leads to, through ports (store, approvals, gateway, timers, effects, facts, reader). Before each send: `guardSend`, then the approval (a new tap unspent or spent for this key; a covered send needs the request's approval spent for the request's key). Writes in the DESIGN order, spends the approval after the write, then calls the gateway and feeds its answer back (`send_accepted`, `send_failed_temp`, `send_failed_perm`). Refused sends are fed back as `send_failed_perm`. In-memory store, approvals, timers and effects. |
| `services/agents/src/booking/gateway-port.ts` | New. The port and its events, the button IDs (the gateway's `v1:bk:<booking>:yes\|no\|alt`), and the words of every message to a venue (from the booking and the organiser's own answer only; each free-form message says it is from an AI assistant). |
| `services/agents/src/booking/read-reply.ts` | New. Button, then `reply.ts` rules (reused), then one tier-L model call with a wider schema. STOP words by rules, bare acks, two guards against the rules reading a yes as a no, and a yes from a flagged (instruction-like or markup) message capped at 0.70. |
| `services/agents/src/booking/read-reply.recorded.json` | New. Recorded model answers for the 35 scripted replies the rules cannot read. No live model was called. |
| `services/agents/src/booking/machine.ts`, `services/agents/src/index.ts` | New barrel; `index.ts` adds `export * as bookingMachine`. The old `BookingAgent` export stays. |
| `services/agents/src/booking/executor.test.ts`, `read-reply.test.ts` | New unit tests (15 and 14). |
| `tests/fake-venues/sim-gateway.ts` | New. The adapter from the executor's gateway port to the gateway simulator: the real `Sender`, `FakeGraph`, `InboundBuilder`, signature check, parser and de-duplication store. |
| `tests/fake-venues/sim.test.ts` | New. The 40 venues, the 7 holds, the outbox checks, the repeat tests. `SIM_TRANSCRIPT=fv-14` prints one venue's messages. |
| `tests/fake-venues/README.md`, `services/agents/src/booking/DESIGN.md` | How to run the simulation; "Part 2: built" note and the status line. |

## Done when (DESIGN part 2 and the brief)

1. All 40 venues end in their `outcome` over the simulator: yes (`sim.test.ts`, 40 tests). The 7 hold scripts too, with a test-only stand-in for the missing `venue_hold_request` template (7 tests), plus one test that without it the gateway refuses the hold and the booking ends `send_failed` with a self route.
2. Reader: 62 of 62 scripted replies (54 in the scripts, 8 in the holds) read as expected with the recorded answers; every STOP (3) and every injection reply (4) exact (`read-reply.test.ts`, and again on the replies of the 40 runs). 25 by rules, 35 by the recorded model answers, 2 with nothing left to read after the injection lines were removed.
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
