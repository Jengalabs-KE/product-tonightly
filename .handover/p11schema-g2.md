Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), medium
What I did: Two new migrations hold the G0 group loop. They cover Simple/open mode, the shapes, In/Maybe/Pass with the vote kind, light and named guests with hashed tokens, Can't, slots, re-pick asks, the change log, lock reasons and the why line, holds (one per plan and one per crew or organiser per night) and standing approvals with their gate and Stop. Row-level security: members see their plan, a guest only through a valid link or token, and only the organiser approves. Two pgTAP files test every rule (215 checks), and the README has a G2 section.
Files changed:
- supabase/migrations/20261203140000_g2_01_group_loop.sql (new)
- supabase/migrations/20261203140100_g2_02_holds_approvals.sql (new)
- supabase/tests/g2_group_loop_test.sql (new)
- supabase/tests/g2_holds_approvals_test.sql (new)
- supabase/README.md (G2 section, tests list)
- .handover/p11schema-g2.md

Tests run and result:
- All migrations from scratch on my own database on the shared local Postgres. I did not reset the shared `postgres` database, which other sessions use. Command: `TEST_DB_NAME=tonightly_p11g2 bash apps/api/scripts/test-db.sh`. Result: PASS
  `Built tonightly_p11g2 from 42 migrations.`
- Full SQL suite (every file in supabase/tests, 005 included, on my own database): `supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/tonightly_p11g2`. Result: PASS
  ```
  .../supabase/tests/g2_group_loop_test.sql ................ ok
  .../supabase/tests/g2_holds_approvals_test.sql ........... ok
  All tests successful.
  Files=22, Tests=2586,  9 wallclock secs
  Result: PASS
  ```
  Before my migrations: 20 files, all ok. Mine add g2_group_loop 133 checks and g2_holds_approvals 82 checks.
- API tests against the new schema (they use the real database), through the heavy gate, on their own database: `TEST_DB_NAME=tonightly_p11g2_api TEST_DATABASE_URL=…/tonightly_p11g2_api heavy -- pnpm exec vitest run` in apps/api. Result: PASS
  ```
  Test Files  14 passed (14)
       Tests  148 passed (148)
  ```
- No TypeScript changed, so I ran no lint or typecheck. No CI run (rule 11).

Self-check against the brief:
- All migrations apply from scratch: `Built tonightly_p11g2 from 42 migrations.` on an empty database, rebuilt after the last change. Then all 22 SQL files pass.
- A second active hold on the same plan is refused. g2_holds_approvals: "a second active attempt on H1 is refused". A catalog check proves `bookings_one_hold_per_plan` is a unique partial index on `intent = 'hold'` that leaves released holds out. Also tested: a second hold by the same crew on the same night (`bookings_one_hold_per_crew_night`), a second no-crew plan of the same organiser (`bookings_one_hold_per_organiser_night`), the next night allowed, and a new hold allowed once the old one is released.
- A vote other than In, Maybe or Pass is refused. g2_group_loop refuses yes, no, fine, veto, cant and the empty string, and a change to "nope". It also refuses Love on a pick, on a re-pick and from a guest, a Pass as a pick, and an unknown kind. Maybe, In and Pass are taken. One exception: `love` stays allowed on a member's open vote (see Known limits).
- A guest without a valid token sees nothing; a non-organiser cannot approve.
  - Signed out, every plan table and view is closed (13 checks). The anon and signed-in roles cannot call the card function.
  - `guest_plan_card` returns null for: no link, a wrong link, a good token with a wrong link, a good link with a wrong token, another plan's token, a plan not yet shared, the old link after a reset, and the link alone when "anyone with the link" is off.
  - The link alone shows no names. A token of a guest who is not in (or not approved) shows no names. A named guest without "they know" never appears by name.
  - Non-organiser approvals are refused (42501): the co-organiser, a member, or the API without naming the organiser, for a member join and a guest join. The same holds for keeping a place after a Can't (co-organiser, or the organiser's name with the wrong person recorded, or riding in on the insert). For standing hold approvals, refused for the co-organiser and for a member (all four actions); the co-organiser may approve only a swap cancel (T20). The organiser succeeds in each case.
- No existing migration file changed. My local `main` is behind, so I compared against the merge base (1788b1b) and `origin/main` (30ecca9):
  ```
  $ git diff --stat $(git merge-base HEAD origin/main) HEAD
   .handover/p11schema-g2.md                          |   5 +
   supabase/README.md                                 |  49 ++
   .../migrations/20261203140000_g2_01_group_loop.sql | 526 +++++++++++++++++++++
   .../20261203140100_g2_02_holds_approvals.sql       | 303 ++++++++++++
   supabase/tests/g2_group_loop_test.sql              | 290 ++++++++++++
   supabase/tests/g2_holds_approvals_test.sql         | 248 ++++++++++
   6 files changed, 1421 insertions(+)
  $ git diff --name-only --diff-filter=MDR <merge-base> HEAD -- supabase/migrations   -> (nothing)
  $ git diff --name-only origin/main HEAD -- supabase/migrations | grep -v _g2_      -> (nothing)
  ```
  My timestamps (20261203140000, …140100) come after the newest existing one (20261203130000).
- The hand-over says `Status: finished` and is committed. This server session commits and does not push.
- plan/12's own G2 tests are also covered:
  - a light-guest token reads one plan's card only, with names only after joining;
  - a named guest without "they know" is never returned by name;
  - one hold per plan and per crew per night by index;
  - a standing approval cannot be used outside its range (head count 8 or 4 against 6, half a person, another time, another place, another action, someone else), after expiry, after Stop, after the plan or hold ended, or twice;
  - old plans read back as `pick_place` (and `simple`).

Known limits (each a deliberate choice, written in the migration header and the README):
- Guests are `plan_guests` rows, not `plan_members` rows as plan/02 words it. plan_members is keyed by (plan, user), and four tables point at that key. plan/12 section 6 itself names `plan_guests`.
- The votes key stays unique per (pitch, person), not (pitch, person, kind) as in plan/02, because B09's upsert names `on conflict (pitch_id, user_id)` and the API tests use it. As a result, a member's re-pick vote on a place they already voted on replaces that row (the lock-time counts are kept in `plan_results.counts`). G3 can widen the key when it rewrites the upsert.
- `love` is still accepted on a member's open vote (`kind = 'vote'`). plan/02 (decision 17) keeps it in the type, and B09 plus test 003 still write it. Everything else that is not In, Maybe or Pass is refused. If the brief means Love must be refused outright, it is a one-line change once G3 stops writing it.
- A guest reads a plan only through `private.guest_plan_card`, which only the service key may call. The guest page goes through the API, as every write already does. The plan link alone shows the card with options, time, the organiser's first name and a count (plan/12 1.10). Names need a valid guest token.
- "Stop" is a function (`private.stop_standing_approvals`), because the service key has no update right on user_approvals (B08).
- Venue contact note: I store the role, source, desk-confirmed time and wrong-number flag, but not the person's name, until the deletion and export jobs cover it.
- Not done here (G3/G4): totals readable only after your own vote (GD-10), hold counts per venue, logging each standing use in the gate, and the profile-limit rule on Can't overrides (the database cannot see private needs).

What is left or risky:
- Fable review of guest access and approvals (waits for Nilay's ticket).
- The migration back-fills `bookings.crew_id/organiser_id/night` with `update bookings set plan_id = plan_id`, which also touches `updated_at` on existing booking rows (staging only; local is empty).
- `is_plan_host` now includes `co_organiser`, so co-organisers also read booking message rows (B08 policy). This matches plan/12 1.2: they can book by any route.

## Founder said
nothing
