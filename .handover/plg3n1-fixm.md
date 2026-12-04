Status: finished
Model and effort I ran as: claude-sonnet-5-5, medium
What I did: resolved all conflict markers from the merge of main, keeping both sides (commit cd6dcf42).
Required tests and both typechecks pass. One extra WhatsApp template test fails on main's `night_home_safe` (see below).
Files changed: apps/api/test/contract/plans-lifecycle.test.ts, services/notify/src/catalogue.ts, services/notify/test/config-catalogue.test.ts, .handover/plg3n1-fixm.md
Wiring files touched: none
Tests run and result:
| command | pass/fail | counts | first failures |
|---|---|---|---|
| notify `test:db` (database tonightly_b24_plg3n1) | pass | 84/84, 6 files | none |
| api vitest `test/contract/plans-lifecycle.test.ts` (database tonightly_plg3n1_api) | pass | 22/22 | none |
| notify vitest: config-catalogue, api-written-types, templates, policy, plan-cap | pass | 164/164, 5 files | none |
| `pnpm --filter @tonightly/notify typecheck` | pass | - | none |
| `pnpm --filter @tonightly/api typecheck` | pass | - | none |
| extra: api vitest `--config src/modules/whatsapp/test-offline/vitest.config.ts notify-templates` | FAIL | 2 passed, 2 failed | `night_home_safe has no WhatsApp template`; `night_home_safe: expected 'day_of' to be 'never'` |

Self-check against the brief:
- No conflict marker left: the `git grep` command prints nothing.
- Both sides kept: one `home_safe` row (whatsapp "never"), main's `night_home_safe` row and comment unchanged, all test blocks from both sides present and passing; all four imports kept.
- `plan_rsvp_prompt` live in locked, booking, booked: its row has `liveStates: DECIDED`, DECIDED is those three, and "the shared list is walked" passes. Nothing changed.
- notify database tests: pass on a database built from this tree (56 migrations).
- plans-lifecycle: passes on a database built from this tree (56 migrations).
- Typechecks: both pass.
- Hand-over: this file, committed.

Known limits: the full suite and lint were not run (brief).

What is left or risky: FOR THE MERGE SEAT, needs a decision before this goes to main.
- `services/notify/src/catalogue.ts` row `night_home_safe` (from main) has `whatsapp: "day_of"`, but `noticeFor` in `apps/api/src/modules/whatsapp/jobs.ts` has no template for it (it handles thursday_plan, plan_nudge, plan_locked, plan_reminder only).
- By that test's own description, a row routed to WhatsApp is then recorded `failed: no WhatsApp template` and the person never hears it.
- `apps/api/src/modules/whatsapp/test-offline/notify-templates.test.ts` fails on it (2 of 4). I did not change product behaviour, as the brief says.
- Two possible fixes: set that row to `whatsapp: "never"` (and the `whatsapp: "day_of"` expectation in the "night route's queued type" test in `services/notify/test/config-catalogue.test.ts`), or add a template in `noticeFor` and the gateway (needs an approved WhatsApp template). I recommend "never" until a template exists.

## Founder said
nothing
