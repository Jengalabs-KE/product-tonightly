Status: finished
Model and effort I ran as: sonnet, medium
What I did: Renamed three ids and added five rows with words, cap flags and the table's live states; added `PLAN_NOTIFICATION_TYPES` and `PlanNotificationType` to contracts and made the catalogue test walk the list.
Added an `inApp` flag (never pushed, no cap slot) and set `whatsapp: "never"` on every type with no WhatsApp template, with a new API test.
Added the lifecycle assertion to `plans-lifecycle.test.ts`. The database tests could not run here (no Docker).

Findings:
1. Ids: fixed. `plan_walkin_offer`, `crew_weekly_prompt`, `plan_checkin` replace the old ids in the catalogue and templates. No old id is left (test: config-catalogue.test.ts "no old id is left").
2. Missing rows: fixed. `plan_first_reply`, `plan_new_places`, `plan_keep_or_cancel`, `plan_limit_check`, `plan_repick_ask` have rows and words. The first reply counts in the organiser's capped set. The reminder now counts for friend and organiser too (the table says so; this settles the `plan_reminder` half of minor 8).
3. Shared list: fixed. `PLAN_NOTIFICATION_TYPES` (19 ids) and `PlanNotificationType` are in `packages/contracts/src/notify.ts` (already exported by `index.ts`). `config-catalogue.test.ts` walks the list and asserts each id's cap flag, in-app flag and live states against the table. Live states now follow the table (minor 7 fixed).
4. Lifecycle test: half open. The assertion is written (K1 test in `plans-lifecycle.test.ts`: every notification row the API wrote for the plan has a type in the shared list or known to the catalogue, and none is `failed`). NOT RUN: no Docker daemon in this cloud box (`docker ps` cannot connect to `/var/run/docker.sock`), so no Supabase stack. `test:db` and the lifecycle test still need a server run. Not counted as passed.
5. In-app: fixed. New `inApp` flag in `catalogue.ts`; `policy.ts` records an in-app row as suppressed with channel `in_app` (kept in Activity), never pushes or sends to WhatsApp, and it counts toward no cap or daily limit. Set on `plan_reopened`, `plan_walkin_offer`, `plan_new_places`, `plan_keep_or_cancel`, `plan_limit_check`, `plan_repick_ask`. The walk-in offer is out of the organiser's cap (tests: plan-cap.test.ts, db/plan-cap.test.ts).
6. WhatsApp templates: fixed. `whatsapp: "never"` on every type except `plan_locked`, `plan_reminder`, `plan_nudge` and `thursday_plan`, the only ones `noticeFor` has a template for. New test `apps/api/src/modules/whatsapp/test-offline/notify-templates.test.ts` walks the catalogue against `noticeFor` (no export was needed, `noticeFor` was already exported).

Type names now in the shared list: plan_locked, plan_lock_prompt, plan_place_changed, plan_first_reply, plan_new_places, plan_reminder, plan_checkin, plan_rsvp_prompt, plan_walkin_offer, plan_keep_or_cancel, plan_cancelled, plan_reopened, plan_table_lost, plan_limit_check, plan_helper_request, plan_repick_ask, plan_repick_answer, plan_quick_repick, crew_weekly_prompt

Files changed: services/notify/src/catalogue.ts, services/notify/src/policy.ts, services/notify/src/templates.ts, packages/contracts/src/notify.ts, services/notify/test/config-catalogue.test.ts, services/notify/test/plan-cap.test.ts, services/notify/test/templates.test.ts, services/notify/test/db/plan-cap.test.ts, apps/api/src/modules/whatsapp/test-offline/notify-templates.test.ts (new), apps/api/test/contract/plans-lifecycle.test.ts, .handover/plg3n1-fix1.md
Wiring files touched: none

Tests run and result:
- notify unit tests (api-written-types, config-catalogue, plan-cap, policy, templates, jobs-wiring): pass. "Test Files  6 passed (6)", "Tests  159 passed (159)".
- `pnpm --filter @tonightly/contracts exec vitest run`: pass. "Test Files  2 passed (2)", "Tests  12 passed (12)".
- WhatsApp offline tests (`--config src/modules/whatsapp/test-offline/vitest.config.ts`, includes the new template test): pass. "Test Files  3 passed | 1 skipped (4)", "Tests  20 passed | 9 skipped (29)" (the skipped file is people-sql, which needs its own scratch Postgres). I built the `huddle-engine` and `geo` packages with `tsc -p tsconfig.build.json` first; the output is not tracked.
- Typecheck (`pnpm --filter @tonightly/notify --filter @tonightly/contracts --filter @tonightly/api typecheck`): pass. eslint on every changed file: clean.
- `pnpm --filter @tonightly/notify test:db`: NOT RUN: no Docker daemon, no Supabase stack in this box. I updated `test/db/plan-cap.test.ts` (new id, two new cases) but they are unproven.
- `pnpm --filter @tonightly/api exec vitest run test/contract/plans-lifecycle.test.ts`: NOT RUN: same reason (its global setup fails, no tests collected). The new assertion has only been typechecked and linted.

Self-check against the brief:
- Catalogue uses the three new ids, no old id left: done (config-catalogue.test.ts).
- All table ids have a row and words; the first reply counts for the organiser: done (config-catalogue, templates, plan-cap tests).
- Shared list and `PlanNotificationType` exist and the test walks the list: done.
- In-app types never push and use no cap slot: done (plan-cap.test.ts, "in-app types" block; db case not run).
- No type routes to WhatsApp without a template: done (new test).
- Lifecycle assertion exists; it and `test:db` ran: assertion exists, NOT RUN (a server run is needed).
- Hand-over says finished and is pushed: yes.

Known limits:
- The database tests and the lifecycle test did not run. Major 4 stays half open until a server run with Docker.
- In-app rows are stored as `suppressed` with `suppression_reason = 'no_channel'` and channel `in_app`. The check constraint on `notifications.suppression_reason` has no `in_app` value and I may not touch migrations. A dedicated reason would be a migration.
- The lifecycle assertion only requires `plan_lock_prompt` to be among the rows; I did not require a `plan_locked` row because I could not run the test to confirm the K2 lock writes one.

What is left or risky:
- Run `pnpm --filter @tonightly/notify test:db` and the lifecycle test on the server and paste the count lines.
- `booking_confirmed` and `booking_declined` still count for the organiser (the table does not list them; 1.7 does). Left as they are, as the brief says. The plan owner should confirm which document wins.
- A migration to add an `in_app` suppression reason (file outside this part: a new file in `supabase/migrations/` that widens `notifications_suppression_reason_check`), then `policy.ts` can use it instead of `no_channel`. Activity already lists these rows by channel `in_app`.
- Not done (outside this part): minor 9 (`plan_table_lost` and the daily limit), minor 10 (co-organiser cap), low 11 (deep links `/walk-in`, `/help-book`, `/here` have no screen). Those are still open from the review.
- Some older types lost WhatsApp as a second channel to follow major 6: `plan_join_approved`, `plan_extended`, `plan_cancelled`, `plan_reopened`, `party_reminder`, `booking_*`, `squareup_*`, `home_safe`. They had no template in `noticeFor`, so they would have failed there anyway. They return when the WhatsApp module adds templates.

## Founder said
nothing
