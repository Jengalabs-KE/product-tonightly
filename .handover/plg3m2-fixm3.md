Status: finished
Model and effort I ran as: Sonnet, medium
What I did: Resolved the two conflict blocks in the Plan routes by keeping both sides. Built my own database from this tree.
Plan contract tests, typecheck and lint pass.
Files changed: apps/api/src/modules/plans/routes.ts, .handover/plg3m2-fixm3.md
Wiring files touched: apps/api/src/modules/plans/routes.ts

Conflicts and how each was resolved:
- Block 1 (imports): kept both, the `./fork` import and the `./guests-admin` import.
- Block 2 (`planHandlers`): kept both, `...forkHandlers` (with its T14 comment) and `...guestAdminHandlers`.

Checked outside the markers: since the merge base (dc508680), main's only changes to routes.ts are the guest admin
import and spread. It did not change `removeMember`, so `afterMemberLeaves` in fork.ts needs no change. The guest
admin handler names do not repeat `forkPlan` or any other handler in `planHandlers`.

Results for the merge seat:
| command | database | result | counts |
|---|---|---|---|
| `git grep -nE "^(<<<<<<<\|=======$\|>>>>>>>)"` | none | pass | prints nothing |
| `npx vitest run test/contract/plans` (in apps/api) | plg3m2_fixm3, built from 58 migrations | pass | Test Files 7 passed (7); Tests 109 passed (109) |
| `pnpm --config.verify-deps-before-run=false turbo run typecheck lint --filter=@tonightly/api` | none | pass | Tasks: 4 successful, 4 total |

Self-check against the brief:
- No conflict marker is left: the `git grep` prints nothing.
- Guest admin handlers and the fork handler are both in `planHandlers`: both spreads are there; typecheck and the Plan contract tests pass.
- Approval-needed fork plus "yes" is still 409 and changes nothing: plans-fork.test.ts is in the passing run; fork.ts was not edited.
- Plan lifecycle behaviour holds: plans-lifecycle.test.ts is in the passing run. `setThenNote` is still before `requireOpen`, `leaveFirstGate` after every join refusal, `afterMemberLeaves` in `removeMember`.
- Typecheck and lint pass for the API: the turbo command passed.
- Hand-over: results table above, `Status: finished`, committed.

Set-up: `pnpm install` ended with the known ERR_PNPM_IGNORED_BUILDS (nothing approved). The database plg3m2_fixm3 was dropped afterwards.
Known limits: only the tests the brief names were run. Tests outside `test/contract/plans*` (for example
test/plans-repeat-time.test.ts, the route table test and the scenario walks) were not run.
What is left or risky: nothing found in this part.

## Founder said
nothing
