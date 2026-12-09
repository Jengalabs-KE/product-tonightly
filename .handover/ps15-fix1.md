Status: finished
Model and effort I ran as: Sonnet 5.5, medium

What I did: Fixed the 3 majors of review round 1, each with a test. New `plan_restored` notice; `plan_invite` is delivered on decided plans.
With nobody else heard from, the organiser can lock early; no plan locks with no place. Code is in commit 3c010a3e.

Findings table:
| Finding | Change | Test |
|---|---|---|
| 1. "Back on" was dropped (also minors 4, 7) | New type `plan_restored`: live in all open and decided states, reaches people who said out, outside the per-plan cap, own text (says when the booking stays cancelled). `restorePlan` sends it. | `services/notify/test/back-on-and-late-invite.test.ts` (each state); `plans-restore.test.ts` (rows run through the notify policy; new gathering and older locked cases) |
| 2. Late invite was dropped | `plan_invite` is also live in locked, booking, booked. | same notify test; `plans-alone.test.ts` both "once it is decided" tests |
| 3. Unanswered invite left the organiser stuck | Engine: `Plan.unanswered` (member state `invited`); an answer, vote or pitch ends it. With nobody else heard from and a place, the organiser locks early. No place: the lock is refused with "add one", and after the extension the plan stays open and says so once. Web and phone words match. | `lock-alone.test.ts` (3 new); `plans-alone.test.ts` (4 new); web view and phone logic tests |

Choices I made that the reviewer should check:
- A group plan that waited for a place has no timer left. So after the time and extension are up, the organiser can lock it without quorum (the pick is marked "please check"). Otherwise they would be stuck again.
- On such a plan a first vote no longer locks it by itself.
- With unanswered invites the deadline still extends and nudges as before; only the organiser's early lock is new.
- One old engine assertion changed on purpose in `lock-replan.test.ts` and one in `lock-alone.test.ts`: "no pitches" now waits instead of locking. Quorum assertions are unchanged.
- `policy.test.ts`: the old "invite to a locked plan is stale" case now uses happened, expired and cancelled.

Files changed:
- packages/huddle-engine/src/lock.ts, types.ts; test/lock-alone.test.ts, lock-replan.test.ts
- packages/contracts/src/notify.ts
- services/notify/src/catalogue.ts, templates.ts; test/back-on-and-late-invite.test.ts (new), config-catalogue.test.ts, policy.test.ts
- apps/api/src/modules/plans/close.ts, engine.ts, lock.ts
- apps/api/test/contract/notify-delivery.ts (new), plans-alone.test.ts, plans-restore.test.ts
- apps/web/src/consumer/plan/Decided.tsx, words.ts, _tests/views.tsx, views.test.tsx, __snapshots__/views.test.tsx.snap (3 new snapshots, none changed)
- apps/mobile/src/features/plan/logic/rules.ts, screens/PlanHome.tsx, __tests__/logic.test.ts
- .handover/ps15-fix1.md

Wiring files touched: packages/contracts/src/notify.ts, services/notify/src/catalogue.ts, services/notify/src/templates.ts. No migration.

Tests run and result (through the heavy gate, own database `tonightly_ps15f1`, dropped afterwards):
- huddle-engine `vitest run`: pass. `Test Files 15 passed (15)` / `Tests 183 passed (183)`. The first run had 1 failure, a bug in my new test (the fixture marks everyone as answered); fixed, then re-run.
- contracts `vitest run`: pass. `Test Files 3 passed (3)` / `Tests 26 passed (26)`
- notify, policy, config-catalogue, plan-cap, back-on-and-late-invite, api-written-types, templates: pass. `Test Files 6 passed (6)` / `Tests 180 passed (180)`
- api `test/contract/plans*`, plan-rules, votes-keys, guests, integration, route-table, coverage: `Test Files 1 failed | 21 passed (22)` / `Tests 2 failed | 324 passed (326)`. Both failures are in `plans-cancel.test.ts`, listed in the brief as red before this task. plans-alone and plans-restore pass.
- web `vitest run -c src/consumer/plan/vitest.config.ts`: pass. `Test Files 5 passed (5)` / `Tests 324 passed (324)`
- mobile `vitest run src/features/plan`: `Test Files 1 failed | 3 passed (4)` / `Tests 1 failed | 87 passed | 2 skipped (90)`. The failure is `sheet.test.tsx` (WhatsApp button), listed in the brief.
- typecheck and lint: first run 17 of 18 tasks (one web lint error, `Date.now` in render); fixed; huddle-engine and web re-run `8 successful, 8 total`.

Self-check against the brief:
- Back on is delivered in draft, gathering, voting and decided states, also to those who said out: notify test per state; API restore tests for voting, gathering and locked.
- Invite to a locked, booking or booked plan is delivered: notify test per state; API tests on a locked plan.
- One unanswered invite, early lock with a place: engine test and `plans-alone` "one unanswered invite".
- No older or group-loop plan locks with no place: engine test; `plans-alone` older (invite, and friend who joined) and group-loop cases.
- Two or more who answered keep quorum: quorum tests unchanged and pass.
- No file outside the list: `git diff --stat 28631ef0 HEAD` shows only listed paths.

Known limits:
- Not run: `apps/api/src/modules/whatsapp/test-offline/notify-templates.test.ts` (own config; the gate was held by another run). It walks every notification type; by reading it should pass, as `plan_restored` has WhatsApp "never" and no template.
- Not run: `services/notify` database tests, `scenarios/shapes-bc.test.ts`, `buzz.test.ts`. No full suite.
- New tests were written before the fixes but not run against the old code, because of the gate queue.
- The 3-a-day plan limit (consent wording) still holds `plan_restored` on a day that is not the plan's, as it does `plan_cancelled`.
- Web and phone judge "unanswered" from member state and time answer. On an older plan, an invited person who only voted or pitched still looks unanswered there; "Lock it now" then returns the server's quorum message.
- The "time is up" line is on the web only. The phone's "Lock it now" button works there as before.

What is left or risky:
- `services/notify/README.md` (not in my files): add `plan_restored` to the list of types queued by the API (near line 92).
- Review minors 5, 6, 8 and 9 are not done.

## Founder said
nothing
