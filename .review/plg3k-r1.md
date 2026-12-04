Round: 1
Findings: 8
Blockers: 0
Majors: 2

Reviewed: `git diff 801de84d...origin/oracle/plg3k` (ab47539) and `.handover/plg3k-build.md`, read against `cant.ts`,
`loop.ts`, `engine.ts`, `read.ts`, `guests/routes.ts`, `guests-admin.ts`, `votes/routes.ts`, the v2 engine
(`plan.ts canAct`, `decide.ts applyStep1/withCants`) and the G2 migrations.

Was round 1 earned (decision 144 (6))? Yes. The build brief has "Done when" with a named test per edge case; the
hand-over pastes the runnable tests (contracts 16 passed, route table 10 passed), typecheck and lint for both
packages, names each database test as not run, and has a self-check and known limits.

1. [major] apps/api/src/modules/plans/cant.ts:90 (with loop.ts:100, votes/routes.ts:36, guests/routes.ts:160)
   A member's Can't "removes the place" only inside the engine's winner rule. The place stays in `listPitches`,
   in `loopView`, in the guest card's `options` and in the totals, and `castVote` and the guest vote still accept
   votes on it. Only the tapper (in the answer) and the hosts (`getCants`, host-only) can tell it is off the list.
   Everyone else keeps seeing it, voting for it and may see it lead, then it can never win. This is the first line
   of the goal ("a member's removes the place"); the test only checks it cannot win. The builder listed it as risk 4.
   Fix: drop places in `applyStep1(...).removed` from the list views and the guest card (or mark them `removed`),
   refuse votes on them, and add a test that another member and a guest no longer see or vote on the place.

2. [major] apps/api/test/contract/plans-cant.test.ts:164 (engine `decide.ts:168`)
   "Done when: Guest's Can't shows the line with Keep and Remove; Keep shows it on the decided card" is not met.
   With only a guest's Can't, Keep puts no line on the decided card: the engine counts only members' Can'ts in
   `overridden`, so `cantsOverridden` is 0 and the why line is unchanged. The test was bent round it: it adds a
   member's Can't to the same place and asserts the member line ("1 person said they can't"), not the guest line.
   Keep on a guest-only flag therefore does nothing anyone can see. The builder listed it as risk 3.
   Fix: carry a guest keep into the decided card's why line (count guests in `overridden`, or add the line in the
   API from `plan_cants` where `override = 'keep'`), and test Keep with a guest's Can't alone.

3. [minor] apps/api/src/modules/plans/cant.ts:90-97
   A member's answer is wrong when the place is out of the list for another reason or was kept: a Can't on a place
   that breaks a profile limit, or on one the organiser kept, answers "The list is down to 2 places, so this one
   stays." with `removed: false`, even with 4 places in the list. Fix: answer from the step result's reason
   (limit, kept, floor) and test the limit case's answer.

4. [minor] apps/api/src/modules/plans/guests-admin.ts:47-53
   Taking back a claim deletes the guest's votes, Can'ts and slot answers ("what was said under it goes") but not
   their `plan_organiser_notes` row. The note stays under the named guest, and a later person who claims that name
   is refused ("You've already sent the organiser a note"). Fix: delete the note in `unclaim` and test it.

5. [minor] supabase/migrations/20261210120000_plg3k_01_organiser_note.sql:17
   The note is free text that will often hold a private need ("I'm vegan", "I can't afford this") and is kept as
   long as the plan. That is the same gap that made G2 store no Can't reason. Not a broken "Done when" line (the
   brief set no retention rule), but it must not ship to real users as is. Fix: add the table to G2's 30-day
   private-needs sweep (task g2loop2), as the builder proposes in risk 1.

6. [minor] apps/api/src/modules/guests/routes.ts:286-290
   The guest's Can't route returns the card and throws away the "Noted. The organiser will see..." line; the card
   has no field for "you used your Can't" or on which place. After a reload neither a guest nor a member (no
   `myCant` in `loopView`) can see their own Can't until a second tap fails with 409. Fix: add the caller's own Can't
   (place only, no reason) to the guest card and to `loopView`.

7. [low] apps/api/src/modules/plans/cant.ts:97
   "The organiser can see your Can't." suggests the organiser sees who tapped; they see only a count and "Someone
   can't do ...". Fix: "The organiser can see that someone can't do this one."

8. [low] supabase/migrations/20261210120000_plg3k_01_organiser_note.sql:30
   Read access follows the current `plans.organiser_id`, so after an organiser hand-over the new organiser reads
   notes written to the old one. Acceptable, but say so in the table comment and the route summary.

Answers to "Look for":
1. Does what the goal says: Can't, the floor, limits, shape D and Simple mode refusals, the note and the empty
   reason are built as specified, and nothing extra; but see 1 and 2.
2. Who reads what: no path found by which a note, a reason or who tapped Can't reaches anyone else. No reason is
   stored (inserts never name `reason`); `CantView` and `OrganiserNoteList` are strict; responses are re-parsed
   against the contract; the note text is in no log line, error message, notification, plan message or broadcast;
   the notes GET checks `by === organiser_id` in the handler, RLS uses `is_plan_organiser` (not `is_plan_host`),
   select only to `authenticated`, nothing to `anon` (foundation default privileges revoke it). The sender's first
   name and member or guest in `GET /plans/:planId/notes` fits the rules: plan/12 row 57 and n6 say "a private note
   to the organiser"; the "never who" rule is for Can't, and the organiser needs a name to answer.
3. Guest routes: `asGuest` checks the link (gone, link off, draft, cancelled), the token hash for this plan only,
   a reset link, and locks plan and guest rows. Guests of another plan, removed guests and reset light guests get
   401; named unclaimed guests 403; claimed guests act as light guests. Gap: finding 4.
4. Races: every Can't, note and override locks the plan row (`for update`) before reading, so two Can'ts against
   the floor, two notes, and a lock at the same time are serialised; the partial unique indexes back the one-per-
   person rule. No issue found.
5. SQL and pgTAP: the migration uses only objects that exist before it (`is_plan_organiser`, the
   `plan_members (plan_id, user_id)` key and `plan_guests unique (plan_id, id)`), one select policy, select grant to
   `authenticated` only, checks on author and length, cascades on plan, member and guest. The pgTAP counts are right
   by hand (organiser 3, bob 1, sam 1, dave 0, carol 0, vince 0, anon -1). The coverage fixture row is valid (bob is
   in the fixture plan). `plans-cant.test.ts` matches `cant.ts` line by line, except that the Keep test avoids the
   guest-only case (finding 2). Not run: needs the database.
6. Builder's left or risky list: risk 4 (removed places still shown) is major 1; risk 3 (guest-only Keep shows no
   line) is major 2; risk 1 (notes not swept) is minor 5. The rest (mounting through `guestHandlers`, override per
   place, generated types) are not findings against a "Done when" line.
7. No secrets, client data or hard-coded paths; fixtures use made-up names; no `main` change; no edit to a
   migration already on `main` (only `001_coverage_test.sql`, a test file, is changed).

Checks run here: `pnpm install --frozen-lockfile --ignore-scripts` (plain `--frozen-lockfile` stops on esbuild's
build script, as the builder found), built `@tonightly/huddle-engine` and `@tonightly/geo`; contracts
`vitest run test/cant.test.ts test/guests.test.ts`: 2 files, 16 passed; `apps/api` `TEST_DB_REUSE=1 npx vitest run
test/route-table.test.ts`: 1 file, 10 passed; contracts typecheck and lint: clean; api typecheck and lint: clean.
Not run, needs the database: `apps/api/test/contract/plans-cant.test.ts`, `supabase/tests/plg3k_organiser_note_test.sql`,
`supabase/tests/001_coverage_test.sql`, applying `20261210120000_plg3k_01_organiser_note.sql`.

Tests: pass
Verdict: fix needed
