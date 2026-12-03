# p10b29 review round 3 (partial): the three new states

Round: 3, not finished. Stopped on 3 Dec when the Mac work moved to the server. Head read: 243e929.
Scope read: all of `state-machine.ts`, the `rules.ts` diff, the DESIGN section "The hold and the self routes",
`plan/03` 8.2 and 8.3, `plan/12` 2.3, 2.4 and 3. Not done: the test file line by line, probes, lint and typecheck.

Tests run: `pnpm --filter @tonightly/agents exec vitest run src/booking`: 1172 passed.

Verdict so far: no blocker found. One likely major and four minors. The next reviewer confirms each with a probe
before fixing; none of these was probed.

## Findings (by reading, not yet probed)

| # | Finding | Severity | Where | Suggested fix |
| --- | --- | --- | --- | --- |
| 1 | A self-route booking cannot reach `expired`. `plan/12` T17 (and section 4 rows 38 and 40) says an unanswered self-route attempt becomes `expired` when the plan expires. `handed_off` leaves only by `self_answer` and `withdraw`. `withdraw` gives `withdrawn` and pushes "tell the venue yourself", which is wrong at plan expiry. | Major (likely) | `TRANSITIONS` T61 to T65; `withdraw` case | A new event, for example `plan_expired`: `handed_off` to `expired`, all timers cancelled, no notice. One table row, one test, one DESIGN row. |
| 2 | The deposit-paid confirm at K7 goes out under the standing `hold_confirm` approval, which `plan/12` 2.4 says expires at K7. The timer fires at or after K7, so the database gate would refuse it. The machine cannot settle this. | Minor here; a plan question | `onTimer` `hold_confirm_by`; `plan/12` 2.3 against 2.4 | Add a line under "Left for G8 and G4" in DESIGN. Plan owner: give `hold_confirm` a short grace after K7, or a separate standing action for the deposit case. |
| 3 | A hold draft can take a self route (`self_route_tapped` from `draft`) and keeps `intent: 'hold'` and its hold facts in `handed_off` and `confirmed`. | Minor | `self_route_tapped` case | Set `intent` to `request` and `hold` to null on the tap, or refuse the tap on a hold draft. |
| 4 | `TRACKER_TEXT.confirmed` and the DESIGN state table say "You're booked + code". `plan/03` 8.2 now says "Booked with Plansy" + code, or "Confirmed by you". | Minor | `state-machine.ts:145`, `DESIGN.md:92` | Use the plan's words. |
| 5 | STOP on a held table with "Deposit paid" set ends `venue_opted_out` without the deposit notice and the desk hand-over that every other ending gives. The same gap exists for `deposit_info` (older code). | Minor | `onReply`, STOP branch | Call `depositPaidNotice()` there. |

## Read and found sound

- `held` is not ended by the hard stop; only K7, a withdraw, a clear no, STOP or the desk ends it.
- The confirm goes at the sheet's count; a count 2 or more away adds a draft; a failed guard pushes once.
- A confirm in flight or failed stops K7 from releasing. A late status after a release is ignored.
- K14 releases only a table confirmed with no fresh tap, under 2 people in, inside 2 hours, no deposit paid.
- K12 gives at most two pushes and none inside 2 hours of the table.
- Nothing is ever sent on a self route, in any state.

## For the plan owner (documented choices worth a decision)

- DESIGN choice (a): a counter-offer accepted on a hold attempt ends `confirmed`, not `held`, so no K7 runs and a
  Plan that locks elsewhere needs the organiser's cancel tap.
- A hold confirm more than 24 hours after the venue's yes always goes to the desk until a confirm template exists
  (scenario C of `plan/12` section 9 needs it).

## Hand-over

Status: stopped, not finished. Next: probe findings 1 to 5, finish the test-file read, write `.review/p10b29-r3.md`,
fix, then database tests through the merge seat. Files changed: this file only.
