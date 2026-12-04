# Hand-over: pbp96m review round 1

Status: finished
Model and effort: Opus 5.5, high
Branch: claude/pbp96m-rev1-a1-64rjtp
Reviewed: origin/oracle/pbp96m at 9e727f4 (diff `0459d4ce...9e727f4`)
Report: `.review/pbp96m-r1.md`
Verdict: minors only (3 findings: 0 blockers, 0 majors, 2 minors, 1 low). Tests: pass. Attacks: 29, worked: 0.

## Round 1 earned (decision 144 (6))
- Build brief "Done when" with a test per edge case: yes. The pasted build context lists a check for each case: a new client event, a new server event, an unlisted word refused, the grants, and apply order. The builder's pgTAP file has cases for each, and apply order was checked by reading.
- Builder ran the tests the diff touches, plus typecheck and lint, and pasted the output: yes (`Tests  122 passed (122)`; lint and typecheck exit 0). The database tests are named as not run.
- Self-check and known limits are there: yes, both sections are in `.handover/pbp96m-build.md`.

## Look for, 1 to 8
1. The migration is exactly the `plan:sql` output plus a 6-line header comment. Checked by my own `plan:sql` run and the exact-match test.
2. Nothing removed, narrowed or newly required, compared with the b32, g3 and b46 plans (script). It adds 11 events, 19 words and 3 properties.
3. The stamp is unique. Main has no plan migration after b46, and its merge with this branch is clean. pbp32b's earlier-stamped trending migration would lose `trending` if both land. The plan test catches that in either order. Finding 1, minor, because this branch as it merges loses no word.
4. Function headers and grants are unchanged. There is no grant or DML. No new property can carry personal data.
5. `event_prop_ok`, `event_reject_reason`, `events_raw_guard`, the `events_raw.name` check and the warehouse all take the new shapes. Nothing downstream refuses area `explore`.
6. pgTAP file (read only): helpers, signatures and every expected reason code are right.
7. No existing database test is made wrong by the new plan.
8. The `MIGRATION_PENDING` comment is true. There is no main change and no secrets, and no file is outside the build's list. Low finding 3 is an old, out-of-date header in `sql.ts` that this change did not touch.

## Tests
- `pnpm --filter @tonightly/analytics test`: `Test Files  5 passed (5)`, `Tests  122 passed (122)`
- lint: pass. typecheck: pass.
- Not run, needs the database: `pbp96_tracking_plan_test.sql`, `g3_pilot_events_test.sql`, `b32_warehouse_test.sql`, and applying all migrations to a fresh database.

## Next
- Review can stop: no blocker or major. The server DB gate must still run the four database items above.
- For whoever merges pbp32b: see finding 1. That branch's trending migration must get a stamp after `20261209130000`, and be made from the merged plan.ts. `oracle/pbp32b` also has conflict markers committed in `packages/analytics/src/plan.ts` (finding 2).

## Founder said

Nothing.
