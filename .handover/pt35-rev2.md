# pt35 rev2: hand-over

Status: finished
Model: opus, effort: high
Branch: claude/pt35-rev2-a1-ufr2zp (from origin/oracle/pt35 at ceda6258)
Report: `.review/pt35-r2.md` (8 findings: 0 blockers, 4 majors, 3 minors, 1 low; Tests: pass; Verdict: fix needed)

Read: the fix diff only (`git diff f414790d ceda6258`), `.review/pt35-r1.md`, `.handover/pt35-fix1.md`, and the code the fix calls or depends on (leave and remove routes, booking writes, the db client, account deletion, the pgTAP coverage test, screens that set the booking's size).

## Round 1's three majors

1. Message cap: **not fixed**, on purpose. The fixer changed nothing and put (a) or (b) to Nilay. No decision is recorded and Nilay has said nothing in this session. Kept as finding 1, waiting for his call.
2. Resize offer ignored a hand-set head count: **fixed for the case round 1 named** (hand-set 8, booked 8, 5 in the app: no offer; 2 drop-outs: offer 8 and 6, pushed; pure tests pass, database test written). But the new drop count has two new gaps: drops are counted without joins since the booking (finding 2), and people who leave by having their row deleted (the member web app's "Leave plan", organiser removes, link reset) are no longer counted at all, where round 1's code at least showed the offer (finding 3).
3. Maybe counted as going: **fixed in the six places named** (all now `state = 'in'` / `=== "in"`; membership filters untouched). Three more places still count a Maybe as going, two of which set the booking's party size, and the new drop rule makes that matter (finding 4).

Round 1 attacks re-run: (1) `git diff f414790d ceda6258 --stat` shows no change under `services/notify` or to the check's send path. (2) The pure rule on round 1's case and the hand-set-below-booked case (o(8, 5, 0, 6) still offers, finding 6). (3) Grep for `<> 'out'`, `!== "out"` and `"in" || "maybe"` across api, web, mobile and services.

## "Look for", item by item

1. `expectedGoing` and its two callers: hand-set count below the booked size offers with no drop-out and the first unrelated drop-out pushes it (finding 6, minor). A person who joined after the booking and left gives a false offer, and a joiner who fills a dropped place does not cancel it when part of the group is not in the app (finding 2, major).
2. How people leave: `removeMember` (self "Leave plan" in `apps/web/src/consumer/plan/PlanHome.tsx:77`, and organiser removes), `removeGuest` and the link reset delete rows; the triggers fire on insert and update only and the drop query needs a live row, so these never count (finding 3, major). `join_approved` is never set false by any route. No guest-to-member conversion path exists. A Going → Maybe → Going flip removes the exit row (correct). No double count found.
3. Migration section 4: `note_in_exit` is `security definer` with `search_path = ''` and fully qualified names, execute revoked; `note_party_size` is invoker and only sets NEW (fine; it fires on every `changeBooking` because `party_size` is always in the SET list, and `is distinct from` guards it). RLS on, no policy, grants revoked; the API reads it as `service_role` (same as `plan_removals`). `party_size_set_at` is `not null default now()`: existing bookings get the migration time, new and replacement bookings get their insert time. The pgTAP check "service-only tables are not granted to anyone" will fail until `plan_in_exits` is added to its list (finding 5). `select *` on bookings in `happened.ts:62` and `timers.ts:200` only gains a field; no strict parse of booking rows found. `person_id` has no foreign key, so account deletion leaves it (finding 7). JS `Date` truncates `party_size_set_at` to milliseconds (finding 8, low). The SQL has not run anywhere.
4. The push: `going` in the payload is now the expected number; the notify template reads it as "N are coming now", which fits. Dedupe is once per booking id and booked size, unchanged; a resize to a new size allows a new push.
5. Maybe counts: the six places do what they say. Membership filters (votes, night, close, discovery, whatsapp voters and access, notify reminders, search check) were not narrowed. Night split defaults to `in` only (web and mobile). Remaining Maybe-as-going: web `Decided.tsx:108`, mobile `booking/PlanForm.tsx:25` and `screens/Result.tsx:110` (finding 4). Empty count: Tilly uses `max(1, inCount)`; the split's "Work it out" is disabled with nobody ticked and every approved member can still be ticked by hand. No break.
6. Snapshots: the 7 changed snapshots change only "3 coming" to "2 coming" (the fixture's Otieno is a Maybe) and Otieno not ticked by default in the split. Intended. The 19 failures also fail at main: I put `apps/web/src/consumer/plan` from 9c124f40 in place (ui-web is unchanged between the two) and ran the same command: 19 failed, same names. Pre-existing, not caused by this task. Restored afterwards; the working tree is clean.
7. Rules: no secrets, no real people's data, no workflow change, no `main` change, no AI credit in the diff. Nothing in the diff beyond the fix and its hand-over. The fixer's hand-over says it used a heredoc and a script against its brief's tool rule; that is process, not content.

## Tests

- `pnpm install --frozen-lockfile`: exit 1 on ignored build scripts (esbuild, sharp), packages linked.
- Built huddle-engine, geo, ui-web, fixtures, payments, analytics (contracts has no build step).
- `pnpm --filter @tonightly/huddle-engine exec vitest run`: `Test Files  15 passed (15)`, `Tests  194 passed (194)`
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/plans-still-coming-pure.test.ts test/route-table.test.ts`: `Test Files  2 passed (2)`, `Tests  22 passed (22)`
- `pnpm --filter @tonightly/web exec vitest run "app/(guest)/_tests"`: `Test Files  12 passed (12)`, `Tests  128 passed (128)`
- `pnpm --filter @tonightly/web exec vitest run --config src/consumer/plan/vitest.config.ts`: `_tests/views.test.tsx (150 tests | 19 failed)`; pre-existing: the same 19 fail at 9c124f40 (`Failed Tests 19`; for example plans-list, plan-voting, plan-itson: snapshot mismatches).
- `pnpm --filter @tonightly/api exec tsc --noEmit -p .`: no output (pass).
- Not run: database tests (`apps/api/test/contract/plans-still-coming.test.ts`) and pgTAP (`supabase/tests/001_coverage_test.sql`); no database here.

## Each major's fix and its check

- Finding 1: Nilay's call, then build (a) or (b); notify test for a plan made ahead and a same-day plan.
- Finding 2: count exits only for people Going when the size was set, and add back joiners since; database test, booked 8 with 5 in the app: a joiner who leaves gives no offer; one drop-out plus one joiner gives no offer.
- Finding 3: an after-delete trigger and a drop query that counts exits with no live `in` row; `afterDropOut` after `removeMember` and `removeGuest`; database test, booked 4, two members leave by `removeMember`: offer 4 and 2, pushed.
- Finding 4: `state === "in"` in the three places; mobile booking form default size with a Maybe, and web Decided "N coming" with a Maybe.

## Founder said

Nothing. Nilay typed nothing in this session.
