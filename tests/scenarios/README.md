# Plansy scenario tests (G10)

One test per row of the scenario table in `plan/12-group-loop-build-out.md` section 4: 45 rows, tests `SC-1` to `SC-45`. Expected behaviour comes from that table and from the G0 spec, `docs/product/04-group-decision.md`.

## Run

From the repo root:

```bash
pnpm vitest run tests/scenarios
```

The scenarios belong to the `@tonightly/tests` package (`tests/vitest.config.ts` includes `scenarios/**/*.test.ts`). That package depends on `@tonightly/huddle-engine` and `@tonightly/fixtures`, so a change to the engine, the fixtures or the scenarios selects it in the lean merge check `turbo run test --filter='...[origin/main]'`, and the change enters its cache key, so a cached pass is not replayed after it. A change to apps or packages that these two do not depend on does not select it.

Nothing here starts a server, a database or a browser. It runs in about a second.

## How a row is tested

Each `SC-<n>` test has up to three parts:

1. **Engine checks (run now).** The merged huddle engine v2 (`packages/huddle-engine/src/v2`, G1) decides winners, lock prompts, Can'ts, re-pick asks, the head-count rule and every K-number time. Each row checks what the engine owns, with the exact "why" lines where the spec gives them. Rows that apply to both modes are checked in Simple mode and in the open vote.
2. **The plan walk (runs now).** `harness/walk.ts` walks the row's path through the state machine of `plan/12` 1.3 on a fixed clock, arming and firing the K timers. It refuses any step the table does not allow. It then checks G10's pass line: the plan ends in `happened`, `cancelled` or `expired`, and no timer is left pending.
3. **End to end (pending).** The full run through the API, the screens and the booking side. Each pending test names the workstreams it waits for. When G3 merges, a driver for the API takes the same walk steps, so the pass line is checked against real plans.

## Fixtures

All made up. Nothing here is a real person, phone number or venue.

- **Fixed clock:** Friday 5 February 2027 in Nairobi (UTC+3), a desk day. The default plan is made at 16:00 for a table at 20:00, the "Made 4:00pm" column of the worked table in `plan/12` 1.6.
- **Crews** (`packages/fixtures/src/scenarios.ts`): `five-friends` (five reachable members, organiser Wanjiru), `mixed-reach` (members, two light guests of whom one took WhatsApp updates, and a named guest; organiser Otieno), `whatsapp-only` (an organiser and three named guests).
- **Places:** six made-up places, best fit first (Kito Grill, Baobab Terrace, Jacaranda Kitchen, Mvua Rooftop, Simba Lounge, Tamu Tamu Cafe), and a seventh for the "list is full" row.

## Files

```
harness/engine.ts     the merged engine v2, by path
harness/fixtures.ts   the scenario fixtures, by path
harness/world.ts      builders: plan, crew, places, pick, vote, Can't, on the fixed clock
harness/walk.ts       the plan walk: the 1.3 transition table, timers, the pass line
harness/rows.ts       the 45-row catalogue, row(), the coverage table below
shape-d.test.ts       the booking rows walked on shape D
sc-01-10.test.ts      rows 1 to 10 (and so on to sc-31-45.test.ts)
catalogue.test.ts     keeps the catalogue in step with plan/12 and this table; tests the walk
```

## Coverage

Status today: every row's engine checks and walk **pass**; one row (6) carries an `it.fails` test for engine output that differs from the spec (see Findings for builders; rows 19 and 20 are fixed in the API and are plain tests now); the end-to-end part of every row is **pending**, because each row's "Who is told" column needs the plan lifecycle API (G3) or the booking side. The table is built from `harness/rows.ts`; `catalogue.test.ts` fails if they differ.

| Row | Outcome | Test | Runs now (passes) | End to end |
| --- | --- | --- | --- | --- |
| 1 | Agreement comes fast | SC-1 | K5 and everyone-voted raise a prompt, never a lock; walk | pending: waits for G3 plan lifecycle API (B52), G6 app plan flows (B55) |
| 2 | New places added while voting (open vote only) | SC-2 | a new place joins, votes stay, leader holds; K3; walk | pending: waits for G3 plan lifecycle API (B52), G5 guest page v2 (B54) |
| 3 | Someone wants another time (open vote only) | SC-3 | slot vote, tie to the earlier slot; shape B needs the open vote; walk | pending: waits for G3 plan lifecycle API (B52), G5 guest page v2 (B54), G6 app plan flows (B55) |
| 4 | Tie | SC-4 | Simple and open tie steps, guard, coin at K2; walk | pending: waits for G3 plan lifecycle API (B52) |
| 5 | Nobody votes | SC-5 | default pick, prompt at K1, lock at K2 as default_pick; walk | pending: waits for G3 plan lifecycle API (B52) |
| 6 | Only the organiser votes | SC-6 | their pick stands; Just pick at once; walk ('shown as their pick' is a finding) | pending: waits for G3 plan lifecycle API (B52) |
| 7 | The group splits | SC-7 | walk of both plans | pending: waits for G2 schema (B51), G3 plan lifecycle API (B52), G5 guest page v2 (B54) |
| 8 | Late joiner after the lock | SC-8 | vote closed, head count grows, change of 1 not sent; walk | pending: waits for G3 plan lifecycle API (B52), G5 guest page v2 (B54) |
| 9 | Someone drops after booking | SC-9 | head-count rule (1 told on arrival, 2+ after a tap); walk | pending: waits for G3 plan lifecycle API (B52), G8 booking agent and desk (B57) |
| 10 | Venue says no after the vote | SC-10 | next place in one tap; walk on both routes | pending: waits for G3 plan lifecycle API (B52), G4 hand-off capture and approvals (B53), G8 booking agent and desk (B57) |
| 11 | The organiser goes silent | SC-11 | K9 times of the 1.6 table, reachable members only; walk | pending: waits for G3 plan lifecycle API (B52) |
| 12 | Decided outside the app | SC-12 | reason outside, the chat line; walk | pending: waits for G3 plan lifecycle API (B52), G6 app plan flows (B55) |
| 13 | Plan cancelled | SC-13 | cancel from locked, booking, booked; not from an end state | pending: waits for G3 plan lifecycle API (B52), G4 hand-off capture and approvals (B53), G8 booking agent and desk (B57) |
| 14 | Plan moved to another day | SC-14 | new cutoff for the new day; walk | pending: waits for G3 plan lifecycle API (B52), G8 booking agent and desk (B57) |
| 15 | Same crew every week | SC-15 | K23 value; repeat only from a past plan | pending: waits for G3 plan lifecycle API (B52) |
| 16 | Friends answer only in WhatsApp | SC-16 | named guests count, cannot vote; head count by hand; walk | pending: waits for G3 plan lifecycle API (B52), G6 app plan flows (B55) |
| 17 | Friends will not sign in | SC-17 | a light guest's one tap counts; walk | pending: waits for G2 schema (B51), G5 guest page v2 (B54) |
| 18 | Everyone passes on everything (open vote only) | SC-18 | nothing passes, never locks alone, Just pick works; walk | pending: waits for G3 plan lifecycle API (B52), G6 app plan flows (B55) |
| 19 | Nothing passes the limits | SC-19 | nothing passes in both modes, a limit can't be picked; walk (the 'which setting' line is a finding) | pending: waits for G3 plan lifecycle API (B52), G6 app plan flows (B55) |
| 20 | Too few people | SC-20 | walk (go, move or cancel); engine prompt is a finding | pending: waits for G3 plan lifecycle API (B52), G6 app plan flows (B55) |
| 21 | No table when the time is near | SC-21 | K13 times; walk | pending: waits for G3 plan lifecycle API (B52), G6 app plan flows (B55) |
| 22 | The night happens, the app is not told | SC-22 | K20 and K22 values; walk | pending: waits for G3 plan lifecycle API (B52), G4 hand-off capture and approvals (B53) |
| 23 | A friend asks for another place | SC-23 | who may ask, K16 to K18, quick re-pick tie keeps; walk | pending: waits for G3 plan lifecycle API (B52), G6 app plan flows (B55) |
| 24 | The organiser picks against the vote | SC-24 | asks first, line shows the vote; walk | pending: waits for G3 plan lifecycle API (B52), G6 app plan flows (B55) |
| 25 | A late joiner's profile limit rules out the place | SC-25 | re-check before the lock, free ask after; walk | pending: waits for G3 plan lifecycle API (B52), G5 guest page v2 (B54) |
| 26 | One limit hides most of the list (open vote only) | SC-26 | the list is never empty (the count line waits for G6); walk | pending: waits for G3 plan lifecycle API (B52), G6 app plan flows (B55) |
| 27 | The list is full (open vote only) | SC-27 | set-up refuses a 7th place (the 1.5 swap rule waits for G3, G5); walk | pending: waits for G3 plan lifecycle API (B52), G5 guest page v2 (B54) |
| 28 | The agent cannot reach the venue | SC-28 | K6 and K24 windows; walk | pending: waits for G4 hand-off capture and approvals (B53), G8 booking agent and desk (B57) |
| 29 | A held table is no longer wanted | SC-29 | K7 offered or not, K15; walk | pending: waits for G8 booking agent and desk (B57) |
| 30 | The venue says yes, then cancels | SC-30 | walk (booked back to locked) | pending: waits for G3 plan lifecycle API (B52), G7 WhatsApp booking side (B56), G8 booking agent and desk (B57) |
| 31 | Wrong or dead venue number | SC-31 | next place; walk | pending: waits for G4 hand-off capture and approvals (B53), G7 WhatsApp booking side (B56), G8 booking agent and desk (B57), G9 place facts (B58) |
| 32 | A hold request is never answered | SC-32 | K11 value; walk | pending: waits for G8 booking agent and desk (B57) |
| 33 | The venue sets its own hold limit | SC-33 | K8 moves the cutoff to 20 minutes before; walk | pending: waits for G7 WhatsApp booking side (B56), G8 booking agent and desk (B57) |
| 34 | The agent and the organiser would both book | SC-34 | one active attempt per plan; walk incl. take-over (T7t) | pending: waits for G4 hand-off capture and approvals (B53), G8 booking agent and desk (B57) |
| 35 | The venue asks for money, a card or a pre-order | SC-35 | walk | pending: waits for G7 WhatsApp booking side (B56), G8 booking agent and desk (B57) |
| 36 | Two plans, same crew, same night | SC-36 | walk of both plans with a shared crew-night hold register (the product rule waits for G2, G8) | pending: waits for G2 schema (B51), G3 plan lifecycle API (B52), G8 booking agent and desk (B57) |
| 37 | The organiser leaves or deletes their account with a table | SC-37 | walk | pending: waits for G3 plan lifecycle API (B52), G8 booking agent and desk (B57) |
| 38 | A plan expires with a booking | SC-38 | K21 and K22 values; walk | pending: waits for G3 plan lifecycle API (B52), G8 booking agent and desk (B57) |
| 39 | No-show | SC-39 | walk | pending: waits for G8 booking agent and desk (B57) |
| 40 | A self-sent booking is never answered | SC-40 | K12 values; walk (stays in booking) | pending: waits for G4 hand-off capture and approvals (B53) |
| 41 | A hold whose confirm needs the organiser, who is away | SC-41 | hold auto-confirms only within 1; walk | pending: waits for G8 booking agent and desk (B57) |
| 42 | A guest taps Can't on the organiser's place (open vote only) | SC-42 | a guest's Can't flags, Keep or Remove, floor of 2; walk | pending: waits for G3 plan lifecycle API (B52), G6 app plan flows (B55) |
| 43 | The link is forwarded to a stranger | SC-43 | walk | pending: waits for G2 schema (B51), G3 plan lifecycle API (B52), G5 guest page v2 (B54) |
| 44 | RSVP plan: friends tap after RSVP by | SC-44 | shape D locked at share, K4, late joiner counted; walk | pending: waits for G3 plan lifecycle API (B52) |
| 45 | A confirmed table is released by the still-on check | SC-45 | K14 times and skips; walk | pending: waits for G8 booking agent and desk (B57) |

Workstreams named above: G2 schema (B51), G3 plan lifecycle API (B52), G4 hand-off capture and approvals (B53), G5 guest page v2 (B54), G6 app plan flows (B55), G7 WhatsApp booking side (B56), G8 booking agent and desk (B57), G9 place facts (B58). G0 (spec) and G1 (engine v2) are merged.

## Findings for builders

Engine output that differs from the spec is written as an expected-fail test (`it.fails`) next to the row, so it turns red the day a builder fixes it and the test is then switched to a plain `it`. Today one test is expected to fail (row 6). Rows 19 and 20 were fixed by G3 in the API (findings 3 and 4 below), so their tests are plain `it`. Two small things were seen as well:

1. **Low, G1 engine.** "Just pick" in Simple mode with one pick reads "Wanjiru picked this. It was also leading, 1 picks." (`packages/huddle-engine/src/v2/plan.ts`, `justPick`): the unit is not made singular.
2. **Minor, G1 or G6.** Row 6 says the organiser's lone pick is "shown as their pick". The engine's line is "Baobab Terrace won. 1 of 5 picked it.", which does not say whose pick it was. Either the engine adds a line for this case or the decided card (G6) shows it. SC-6 checks the result and the lock reason; the wording is an `it.fails` test.
3. **Fixed by G3 (plg3f).** Row 19: the engine's line is "None of these places works for everyone. Plansy will offer 2 new options." It does not say which shared setting to loosen (04: "Tilly says which shared setting to loosen"). The API now adds `limitsLine` (`apps/api/src/modules/plans/limits-line.ts`) to the organiser's lock prompt; the engine's line is unchanged. Tests: plain `it` in SC-19 here, and in `apps/api/test/scenarios/sc-19.test.ts`.
4. **Fixed by G3 (plg3f).** Row 20, only the organiser in: at K1 `lockStep` gives the plain "cutoff" prompt, not "go anyway, move, or cancel?", and at K2 it locks as `default_pick`, which takes the organiser's choice away. The API now puts `tooFewGate` (same file) in front of the engine: K1 asks the question, K2 locks nothing (decision D3: wait for the organiser). The engine is unchanged. Tests: plain `it` in SC-20.

## Known limits

- The walk is an oracle copied from `plan/12` 1.3, not product code. It proves each row's path is legal under the spec; it cannot prove the API does it until the G3 driver exists.
- "On each shape it applies to" (`plan/12` 7.2): the engine checks cover shapes A and D everywhere they differ, B and C in row 3 (`pick_time`, `pick_both`) and D in row 44. The walks run on shape A, and `shape-d.test.ts` repeats the booking rows 9, 13 and 28 to 41 on shape D. Shapes B and C are walked only in row 3 (B).
- Timers: the walk does not know which K applies when. Scripts take K times from the engine's K functions (rows 9, 28, 37 do), so a wrong script is caught by its own assertion, not by the walk.
- Rows waiting for builders and named here: row 26 "One limit is hiding 5 places" count (G6 screen, G1 line); row 27 the 1.5 swap rule (G3, G5); row 36 the one-hold-per-crew-night rule (G2, G8): the walk has its own register, the product has none yet; row 37 whether the 24-hour hand-over ends at the table (question for the G0 owner).
- Notifications ("Who is told"), the message cap, screens and venue messages are not checked until their workstreams merge.
