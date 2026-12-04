Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: One migration (g2_06) with four parts: a guest can author a pitch; on a group-loop plan the Realtime totals event and `plan_vote_totals` carry no counts before your own vote; the sweep clears Can't reasons 30 days after the plan's date; the re-pick ask guard refuses asks before the lock and from anyone not approved and in.
Files changed:
- supabase/migrations/20261207151000_g2_06_loop_followups.sql (new)
- supabase/tests/g2_loop_followups_test.sql (new, 54 checks)
- supabase/tests/g2_group_loop_test.sql (section 8 only: lock the two plans and let dave say "in" before the re-pick asks, so they meet the new rule; no check added or removed)
- supabase/README.md (one row for g2_06, and the rules list)
- .handover/g2loop2-build.md
Wiring files touched: none (`001_coverage_test.sql` needed no change: no new table or function)
Tests run and result:
- `pnpm db:start` (needed `docker network create -o com.docker.network.bridge.host_binding_ipv4=127.0.0.1 supabase_network_tonightly` by hand once, because dockerd was freshly started), `pnpm db:reset`: pass, g2_06 applied after the newest migration (20261207121200_pladm2_01).
- `pnpm exec supabase test db supabase/tests/g2_loop_followups_test.sql supabase/tests/g2_review_fixes_test.sql supabase/tests/g2_group_loop_test.sql`: PASS. `All tests successful. Files=3, Tests=207, Result: PASS`
- Also the whole database suite, `pnpm exec supabase test db`: PASS. `All tests successful. Files=29, Tests=3365, Result: PASS`
- No typecheck: no TypeScript package changed. No GitHub Actions run.
Self-check against the brief:
- Guest pitch stores `pitched_by_guest`; both authors refused: tests "a place is stored with a guest as its author", "...the guest is named on the row", "both a member and a guest as author is refused" (23514), also when added to a member's place; a guest of another plan is refused (23503, composite key (plan, guest)).
- Group-loop totals carry no counts, plain plan unchanged: tests read `realtime.messages` for each plan. Loop plan: every "totals" message equals `{planId, changed: true}` (Realtime adds an `id`), no `pitches`, `voters` or counts, no voter ids. Plain plan: every message carries `pitches`, and one equals `private.plan_totals_payload` exactly. `private.plan_totals_payload` itself still returns counts for a loop plan (test). Status events unchanged on both. The view `plan_vote_totals` follows the same rule (test: a member who has not voted sees 0 rows, after voting sees them, a stranger 0, a plain plan unchanged).
- Can't reason: plan 31 days past its date is cleared (member and guest), 30 and 29 days stay, the rows stay, the sweep reports 2, no step failed.
- Re-pick ask: refused in voting and gathering; refused from invited, out, not-approved members and an invited guest; the organiser still refused; an in member and an in guest are taken after the lock; a booked plan takes asks.
- All earlier G2 tests pass (counts above), with the one test change named under Files changed.
Known limits:
- "Before the lock" means status draft, gathering or voting. Asks on cancelled, expired or happened plans are not refused here (K16 `repick_close_at` and the API do that).
- A group-loop plan is `settings.loop = 'v2'`, the same as the API's `isLoop`. A plan where the API forgets that flag gets the old broadcast.
- The totals gate in `plan_vote_totals` counts a member's vote of any kind as "voted". Guests do not read this view.
- I copied the whole `private.retention_sweep` (latest version, `20261130101800_b08_19`) into the new migration, because a step cannot be added to it any other way. A later migration that changes the sweep must start from this copy.
- `plan_pitches` (the view) does not show a guest author; `pitched_by_guest` is not readable by the app roles at all. plg3w decides how the guest's name is shown (first name only, per its own rules) and may add it through the API.
What is left or risky:
- plg3w (`apps/api/src/modules/guests/routes.ts`, `addLoopPitch` in `pitches/routes.ts`, `packages/contracts/src/guests.ts`): insert the pitch with `pitched_by_guest = <guest id>` and `pitched_by = null`, as the service role. The guest must belong to the same plan (the database refuses otherwise). The one-place-per-light-guest and Simple-mode limits stay in the API. If a guest's first name is to be shown with the place, read it in the API from `plan_guests`.
- plg3v1 (`apps/api/src/modules/votes/routes.ts`, `planTotals`): `private.plan_totals_payload` still returns counts for everyone, so the API must refuse totals on a group-loop plan until the caller has a vote on it (a member's vote or the guest's own). The mobile app (`apps/mobile/src/features/plan/data/usePlan.ts`, `onTotals`) drops a payload that is not totals, so on a loop plan it must treat `{ planId, changed: true }` as "refresh the totals from the API". Direct reads of `plan_vote_totals` are already gated by the database.
- plg3k (Can't reasons): it may store `plan_cants.reason` now; the sweep clears it 30 days after `plans.plan_date` (or `created_at` if no date).
- The API's re-pick ask route (plg3s2) can drop its own before-lock and "is in" checks, or keep them for a better message; the database now refuses with `check_violation` (23514) and the messages "a re-pick ask comes after the lock", "only a member who is in asks for a re-pick", "only a guest who is in asks for a re-pick".
- Local note: the Docker daemon had to be started by hand (`dockerd`) in this cloud session.
Blocked on (only if blocked): not blocked

## Founder said
nothing
