Status: finished
Model and effort I ran as: opus (cloud session), high

What I did: The booking agent's rules from plan/03 section 8 are now pure code. `state-machine.ts` has the 24 states of 8.2, 55 table rows, the 8.3 timers as data, the 8.4 limits, and the 8.5 and 8.6 rules in one `next(booking, event, now)`. `rules.ts` has the 8.1 checks. 
Tests cover every row from every state it lists, every illegal pair, every timer under a fake clock, and every 8.1 rule passing and failing. There are 40 scripted fake venues, replayed through the machine. DESIGN.md quotes the table against the plan and lists parts 2 and 3 with files, done-when lines and sizes.

Files changed:
- services/agents/src/booking/state-machine.ts (new)
- services/agents/src/booking/state-machine.test.ts (new)
- services/agents/src/booking/rules.ts (new)
- services/agents/src/booking/rules.test.ts (new)
- services/agents/src/booking/DESIGN.md (new)
- tests/fake-venues/venues.json (new)
- tests/fake-venues/venues.test.ts (new)
- tests/fake-venues/README.md (new)
- apps/api/src/modules/bookings/README.md (updated)
- .handover/p10b29-rulesc.md

Tests run and result:
- `pnpm install --frozen-lockfile`: pass.
- `pnpm --filter @tonightly/agents typecheck`: pass (`$ tsc --noEmit`, exit 0).
- `pnpm --filter @tonightly/agents exec vitest run src/booking`: **exits 1 with "No test files found"**. The package's `services/agents/vitest.config.ts` only includes `test/**` and `eval/**`, and that file is not in my list, so I did not change it. The tests are in `src/booking/` as the brief asks. The same tests run with the package's own vitest, without the include filter:
  `pnpm --filter @tonightly/agents exec vitest run --dir src/booking --config /dev/null`: pass
  ```
   Test Files  2 passed (2)
        Tests  825 passed (825)
  ```
- `npx vitest run tests/fake-venues` (repo root): pass
  ```
   Test Files  1 passed (1)
        Tests  50 passed (50)
  ```
- `pnpm --filter @tonightly/agents test` (the package's existing suite, to check nothing broke): pass. `Test Files 15 passed (15)`, `Tests 284 passed (284)`.
- `pnpm --filter @tonightly/agents lint`: pass. `npx eslint services/agents/src/booking tests/fake-venues`: pass.
- `pnpm --filter @tonightly/tests lint` / `test` / `typecheck`: pass. `Test Files 2 passed (2)`, `Tests 23 passed (23)`.
- `pnpm turbo run lint typecheck test --filter='...[base]'`: turbo cannot start any task in this cloud container ("Exec format error (os error 8)" for every task). That is an environment fault, not this change; the package checks above cover the same scope. No database tests were run because no schema changed, and there is no Docker here.
- `venues.test.ts` type-checks under the agents tsconfig (checked with a scratch tsconfig, exit 0). `tests/tsconfig.json` does not include `fake-venues/`, so the tests package's own typecheck does not cover it.

Self-check against the brief:
- Every state and transition of 8.2 is in the table and quoted against the plan in DESIGN.md. Proof: `state-machine.test.ts` checks that the 24 states equal both the `bookings.state` check in the migration and the states named in plan/03 8.2. It checks that every state is reachable from `draft`, and that DESIGN.md has a line for every row and state, with the right event and states (I broke one row by hand and the test went red). There is one test per row, per from-state: 55 rows, run from every state each lists.
- An event not allowed in a state is refused and changes nothing. Proof: an illegal sweep over every (state × event type) pair that the table does not list. Each one returns `refused`, the same booking object, no actions, and an unchanged input. Rule refusals (a failed approval) also return the booking unchanged, with one `log_refusal` action.
- Each 8.3 timer fires at its time under a fake clock, and not before. Proof: for every timer kind, a test fires it 1 ms early (`ignored`, nothing changes) and then on time. T1 is checked at 30 min off-peak, 20 min Fri 17:30, 20 min for a same-day request after 16:00, and 30 min for a next-day one. Also checked: T2 at 45, keep-waiting 30 once, the hard stop at slot minus 2 h, the counter reminder at 10 and expiry at 15, a 40-minute hold, 90 capped to 60, clarify 10 (desk hours, plus the pilot's narrower desk), not-delivered 5, queued send at 09:00, retries 10 s / 60 s / 5 min, and complete at slot plus 3 h. A full fake-clock run gives `30:followed_up, 45:no_reply, 360:expired`. A timer the state moved past does nothing.
- No send action is produced without a matching approval. Proof: approve is tested with an approval for another size, time, venue, table name, an extra key and a missing key, and with an expired, used, other-person, other-action and other-booking approval. Each one gives no send, `refused` and `log_refusal`. A counter accept with the old time, and cancel, change, running late and an organiser answer with the wrong kind of tap, are all refused. `next` throws if a send ever lacks an approval. A seeded random walk (400 runs × 25 events) finds no send without an approval, no request-covered send outside the tap that started it, and none over 6 messages. In the venue replay, every send carries a test approval.
- 40 venues load and every 8.5 reply kind appears at least twice. Proof: `venues.test.ts`. It checks 40 unique ids, names and numbers in the fake range `+2540002NNNNN` and tills in `00NNNN`. Each of the 8 answers appears at least twice, and each of the brief's behaviours at least twice (confirms, declines, counters, asks a question, replies late, never replies, Swahili, Sheng, off-topic, injection). Each script replays to its stated outcome, and the venue's words never reach an action.
- DESIGN.md names parts 2 and 3 with their files, done-when lines and sizes: "Part 2: send and read on the gateway simulator (about 4 hours, Opus)" and "Part 3: routes, timers and the desk hand-off (about 4 hours, Opus; Fable reviews)", each with a file table and done-when lines.
- The hand-over says `Status: finished` and is pushed: this file, on the early rulesc branch (renamed on merge).

Known limits:
- The brief's exact command `pnpm --filter @tonightly/agents exec vitest run src/booking` finds no tests (see above). Fix, outside my files: add `'src/**/*.test.ts'` to `include` in `services/agents/vitest.config.ts` (one line). Until then, use `--dir src/booking --config /dev/null`. The package's normal `pnpm test` does not run the new tests either, until that line is added.
- The machine keeps counters that the `bookings` table has no column for: retries, rounds, the counter-offer, the deposit, live timer IDs and seen message IDs. Part 3 needs a new migration (`bookings.agent_memory jsonb`) and seven new `job_timers` kinds. `supabase/` belongs to B08 / G2, so that needs the owner's yes. DESIGN.md lists it.
- Where plan/03 is silent I made 11 choices, each listed and tested in DESIGN.md ("How part 1 reads the plan where it is silent"). Examples: `no_reply` still holds the venue; T2 stops at the first reply; a paid deposit is never released automatically; after a STOP on a confirmed table the table stands, but nothing more is sent. Review may overrule any of them.
- The hold (`held`, standing approvals, plan/12 2.3) is not in the table. It is G8's, and G0 has yet to add `held`, `handed_off` and `released` to plan/03. `checkOnePerPlan` already enforces one hold per Plan.
- A counter-offer acceptance that is sent but never delivered ends `expired` at the hard stop.
- Desk hours default to plan/03's 10:00–23:00 every day. The pilot's K24 (Thu–Sun 10:00–21:00, and send only inside them) is a config (`PILOT_RULES`), not the default.

What is left or risky:
- **Two booking machines.** `services/whatsapp/src/flows/venue.ts` (B06/B22) already runs its own booking timers and rules (15-minute tap, only a Yes button confirms, its own `bookingTick`). The old `services/agents/src/booking/agent.ts` (doc-07 state names) is still exported from `services/agents/src/index.ts`. Part 2 must make this new machine the only owner and use the gateway as transport only. That may need a one-line switch in B22's folder, which part 2 should ask for, not make. DESIGN.md says so.
- Parts 2 and 3 are not started (by design).

Blocked on: nothing.

## Founder said
nothing
