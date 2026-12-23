# pf20-fix4: the last two majors of pf20

Status: finished

Ran as: model opus, effort medium. Branch `claude/pf20-fix4-3h9qr1`, from `claude/pf20-fix3-4oxzai` with `main` at `01bb0f4c5` merged in. Made-up data only.

**For the merge session: the two pf20 migrations, `20261222200000` and `20261222200100`, are now older than `main`'s latest (`20261224000100`).** I did not renumber them, because the brief says nothing else. Give them new numbers at landing, as was done for pxrep, pxagent and pxdrill, or let the deploy apply older ones. They build from zero in the present order (141 migrations).

## What changed

1. **WhatsApp and a called-off event (major 1).** When the winning event is cancelled or postponed, the plan the WhatsApp service reads has no `winner`; it has `calledOff` (name, and how) instead. A tap on an old "Vote now", place or In/Maybe/Pass button now gets: "Voting has closed, but X was cancelled. Check with the organiser." (or "postponed"). A scheduled or sold-out event still gets "It's on". An "It's on" already handed to the WhatsApp worker is now refused too, because it needs the winner (finding 6, by reading).
   Files: `apps/api/src/modules/whatsapp/adapters.ts`, `services/whatsapp/src/flows/user.ts`, `clients/huddle.ts`, `templates/copy.ts`.
2. **Moving a plan off a postponed event (major 2).** `apps/api/src/modules/plans/move.ts` now sends `plan_changed` with `change: "time"`. It is not held when the event is off, and names no event.
3. **The merge.** Conflicts settled as `.review/pf20-c2.md` and `.review/pf35a-r1.md` say, using merge commit `2e845d16d` as the guide (only the merge, nothing else from that branch). One count field, `coming`; pf20's `going` is gone. Match-score lines are as on `main`.
4. **Journey tests (finding 3).** The two F3 `test.fail` lines and the F3 workaround (typing the size over) are gone, and the README line is updated.
5. **Page weight.** The result card and the lock panel on `/plans/[id]` load beside the plan's data, not with the page. The page is 293.5 KB: 6.5 KB spare. "Loading the result" shows if that part is slower than the plan.
6. `.review/pf20-c2.md` is copied in, and STATUS has a line.

## Tests run

Only what changed and what sits beside it. The full suites were not run.

| What | Result |
| --- | --- |
| notify: policy, templates, plan-cap, api-written-types | `Test Files 4 passed (4)` `Tests 165 passed (165)` |
| notify, database: producers, plan-cap | `Test Files 2 passed (2)` `Tests 39 passed (39)` |
| whatsapp: user-flows, simulator, templates, scope-guard, review-fixes | `Test Files 5 passed (5)` `Tests 127 passed (127)` |
| API WhatsApp, database: plan-flow, notify-outbox, review-fixes, called-off-vote (new) | First run `Tests 4 failed, 22 passed (26)`: the 4 were the new file, whose plan had too few votes to lock. After fixing the test set-up, that file: `Tests 4 passed (4)` |
| API: plans-move, member-gone-pitches, screen-claims, plans-coming, plans-card, plans-guests | First run `Tests 1 failed, 104 passed (105)`: the new move test, whose event was outside the plan's hours. After fixing the test set-up, plans-move: `Tests 25 passed (25)` |
| API: plans-seats-hidden-votes, plans-i-decide, plans-lifecycle, pt37-change-alerts, pb5-tilly-booking | `Test Files 5 passed (5)` `Tests 82 passed (82)` |
| web: plan, guest and night folders | `Test Files 55 passed (55)` `Tests 967 passed (967)`, no snapshot changed by the late loading |
| phone: plan and night folders | `Test Files 21 passed (21)` `Tests 381 passed, 2 skipped (383)` |
| contracts | `Test Files 25 passed (25)` `Tests 347 passed (347)` |
| agents: screen-claims, cost-map | `Test Files 2 passed (2)` `Tests 74 passed (74)` |
| First screens | `63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB.` |
| Browser journey, groups and faults | `16 passed (1.9m)`; four of these are known faults (F1, F4, F5, F8) that fail as expected |
| Typecheck | clean: contracts, notify, whatsapp, API, web, phone. `tests`: 5 errors in `services/agents`, the same 5 on `main` |
| Lint, changed files | clean: API, web, notify, whatsapp, tests |

With the old source put back, the new tests fail: WhatsApp database 2, WhatsApp service 2, plans-move 2.

## Done when

- Major 1, with a test: yes, for all three kinds of old button, on the real database.
- Major 2, old test updated and one added for a postponed event: yes. A notify database test also shows the message is sent, not held.
- Finding 3, the journey tests: yes.
- `main` merged, one count `coming`: yes.
- `/plans/[id]` at least 2 KB under the limit: yes, 6.5 KB.
- Two `test.fail` lines and the F3 workaround removed: yes.
- Review file copied: yes.

## Known limits

- `/me` is the biggest page now, 2.0 KB under the limit. Not touched here.
- Someone who said "can't make it" is also told when a plan moves, as before.
- No real phone, no real WhatsApp number.
- In this container `pnpm db:start` failed until the Docker network was made by hand: `scripts/db-start.sh` misreads a missing network with this Docker version. Not changed.

## Left (minors, not fixed)

From `.review/pf20-c2.md`:
- 4: the organiser's "Check the result" is held too when the event is off.
- 5: the "I decide" pages say "It's on" for a cancelled event. **Fix before `I_DECIDE` is on in production.**
- 7: "Back on: ... is on again" still goes out when the event is off.

From `.review/pf35a-r1.md`: 2 (night page weight), 5 to 9.
