Status: finished
Model and effort I ran as: sonnet, high
What I did: Added the 10 group-loop notification types to the notify catalogue, each marked capped or outside the cap, with words for every one, so the K1 lock prompt and "place changed" are no longer failed as "unknown type".
Added the per-plan cap: `facts.ts` counts a person's sent or in-flight capped messages for one plan, and `policy.ts` holds the extra one as `limit` (friend 2, or 3 with a change; organiser 5 before the table time). Table lost also skips quiet hours.
Added a test that every type the API writes is known to notify (it exposes 11 types from other modules that notify still does not know; see risks).

Type names I added (other G3 parts use only these):
`plan_lock_prompt`, `plan_place_changed`, `plan_rsvp_prompt` (K4), `plan_walk_in`, `plan_helper_request`, `plan_repick_answer`, `plan_quick_repick`, `plan_table_lost`, `plan_weekly_prompt`, `plan_were_here`.
- Capped for the organiser: `plan_lock_prompt`, `plan_rsvp_prompt`, `plan_walk_in`, `plan_place_changed` (a change). Also `booking_confirmed` and `booking_declined` now count for the organiser.
- Capped for a friend (the co-organiser counts as a friend): `plan_locked`, `plan_reminder`, `plan_place_changed` and `plan_quick_repick` (the last two are "changes" that open the third slot).
- Outside the cap: `plan_helper_request`, `plan_repick_answer`, `plan_table_lost`, `plan_weekly_prompt`, `plan_were_here`, and (marked explicitly) `review_nudge`, `party_reminder`, `plan_invite`, `booking_counter_offer`.
- `later: true` (nothing writes them yet): `plan_helper_request`, `plan_repick_answer`, `plan_quick_repick`, `plan_table_lost`, `plan_weekly_prompt`, `plan_were_here`. `plan_rsvp_prompt` and `plan_walk_in` are not `later`, because plg3t writes them.

Files changed:
- services/notify/src/catalogue.ts
- services/notify/src/facts.ts
- services/notify/src/policy.ts
- services/notify/src/templates.ts
- services/notify/src/config.ts
- services/notify/test/plan-cap.test.ts (new)
- services/notify/test/api-written-types.test.ts (new)
- services/notify/test/db/plan-cap.test.ts (new, not run)
- services/notify/test/config-catalogue.test.ts
- services/notify/test/templates.test.ts
- services/notify/test/policy.test.ts (the quiet-hours property test now excludes table lost)
- .handover/plg3n1-build.md
Wiring files touched: services/notify/src/config.ts (new `planCap` numbers in `NotifyConfig`, fixed in code, not read from app_config). `service.ts` and `dry-run.ts` needed no change: with the types known, the existing path decides and sends them.

Tests run and result:
- `pnpm --filter @tonightly/notify exec vitest run`: pass. "Test Files  9 passed (9)", "Tests  196 passed (196)" (run last, after every edit; the new plan-cap file has 24 tests of these).
- `pnpm --filter @tonightly/notify exec tsc --noEmit`: pass (no output).
- `pnpm --filter @tonightly/notify exec eslint .`: pass (no output).
- `pnpm turbo run lint typecheck test --filter='...[origin/main]'`: could not run as written: this clone has no `origin/main` ("unknown revision"). With `--filter='...[ad6fffae...]'` (the base commit) it fails at `@tonightly/fixtures#build` with "Exec format error (os error 8)" before reaching any lint, typecheck or test task. That is the box, not my change (I touched nothing in fixtures). So I ran the three checks for `@tonightly/notify` directly, above.
- `pnpm --filter @tonightly/notify test:db` and `apps/api/test/contract/plans-lifecycle.test.ts`: NOT run. This box has `psql` and a `docker` client but no Postgres server and no Docker daemon. I wrote `services/notify/test/db/plan-cap.test.ts` (reads the real table: it counts only this person and this plan; failed and suppressed rows do not use up the cap; the organiser's sixth is held; table lost is never held) but it has never run. Run it on the server.

Self-check against the brief:
- `plan_lock_prompt` and `plan_place_changed` known, with templates: config-catalogue.test.ts ("the group loop's types are all known"), templates.test.ts (every catalogue type has a template; brand sample "the group loop"), api-written-types.test.ts. All pass.
- A lock prompt for an open plan and a place change for a decided plan are decided `send`, not stale: plan-cap.test.ts "group-loop messages are decided, not stale". Pass. A lock prompt on a `locked` plan is `stale`, as intended.
- Every listed type is in the catalogue, capped or outside: config-catalogue.test.ts and plan-cap.test.ts "what the catalogue counts". Pass.
- Friend: It's on and one reminder; a third only after a change; the next held as `limit`: plan-cap.test.ts "a friend's cap". Pass.
- Organiser at most 5 before the table time: plan-cap.test.ts "the organiser's cap" (the sixth is held; after the table time it is not). Pass.
- Per person and per plan: the unit test only shows the policy reads `counts.planCap`. The real proof is the SQL in `countPlanCap` (one user, one `planId`) and the DB test, which is NOT run. Treat this line as unverified until `test:db` runs.
- Table lost, helper request and "We're here" never held; table lost not held by quiet hours: plan-cap.test.ts "outside the cap". Pass (policy level).
- Unsent, failed or suppressed rows do not use up the cap: by the state filter in `countPlanCap` (sent, delivered, opened, whatsapp_queued, or sending within the lease) and the DB test. Unverified until `test:db` runs.

Known limits:
- Friends are counted by "not the organiser", so a light guest or a party RSVP guest counts as a friend too.
- A message whose type does not count for the reader's role is never held (for example `plan_lock_prompt` to a co-organiser). Nothing writes that today.
- The daily 3-plan-messages limit still applies to table lost when the plan is not today (the C-NOT promise). On the day of the plan it has no daily limit anyway. Say if T25 should skip that limit too.
- The organiser's cap does not include the "first friend's reply" message (plg3n2, not built) or the K14 prompt and K12 check (no type name given). When those get types, add them with `planCap: { counts: ["organiser"] }`.
- `plan_walk_in` is counted for the organiser: plan/12 1.7 does not list it as outside the cap. Say so if it should be outside.
- The organiser's own "It's on" and reminder are not counted, because 1.7 lists neither in the organiser's capped set.
- `plan_weekly_prompt` has no plan to count against (it is `planBound: false`), so it is outside the per-plan cap; it keeps the 3-a-day limit and its own limit of 1 in 6 days.
- Cap numbers (2, 3, 5) are fixed in `config.ts`, not in app_config.

What is left or risky:
- Changes to B24's folder `services/notify` for the integrator to agree (open decision D7): new catalogue rows and two new fields on `TypeDef` (`planCap`, `ignoresQuiet`); `booking_confirmed`, `booking_declined` now count for the organiser; `booking_counter_offer`, `review_nudge`, `party_reminder`, `plan_invite` are marked outside; `plan_locked` and `plan_reminder` are counted for friends; new `capTypes()` export in catalogue; `countSent()` gets an optional `role` argument and `Counts` an optional `planCap` field (both optional, so no caller breaks); a new `planCap` block in `NotifyConfig`; the quiet-hours check skips `ignoresQuiet` types; the quiet-hours property test in policy.test.ts excludes them.
- **Types the API writes that notify still does not know (major, other modules):** `party_accepted`, `party_cancelled`, `party_declined`, `party_join_request`, `party_message`, `party_rsvp`, `party_updated` (apps/api/src/modules/parties), `take_comment`, `take_comment_reply`, `take_reply` (takes/social.ts, written with channel `in_app` but state `queued`), and `moderation_notice` (takes/shared.ts). Notify claims any queued row, so each of these ends `failed: unknown type`. `api-written-types.test.ts` lists them as `OPEN_GAPS`; the list must only shrink, and any new unknown type fails the test. They need a catalogue row and words from their owners (parties, B30 takes).
- The two producers named in this brief that do not exist yet: `plan_rsvp_prompt` and `plan_walk_in` (plg3t), and the rest (`later`). Until they write rows, nothing is sent for them.
- Nothing outside the allowed files was changed. No change is needed in `apps/api/src/modules/plans/loop.ts`.
- The DB-backed checks (above) have not run. They are the proof of the per-person, per-plan count.

## Founder said
Nilay typed nothing in this session. One message came from the orchestrator (not Nilay), word for word, at 2026-12-03T22:00Z:
"Orchestrator, from the G3 plan review (major 2): add a test that every notification type the API writes is in the notify catalogue, and list the type names you add in your hand-over (other G3 parts will use only those)."
What I changed because of it: added `services/notify/test/api-written-types.test.ts` (scans apps/api/src for every type written) and listed the added type names at the top of this hand-over.
