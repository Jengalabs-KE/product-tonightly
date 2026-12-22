# pl2-pu2-fix2: second fix for pu2 (switching off a place source)

Status: finished

Model: the one the brief named. Effort: medium.

Started from the fix round 1 branch, with main merged three times (last at `8b1ecd66e`). The last merge adds a report page and read-only scripts, no app code
or migration, so the tests were not repeated after it.

## What changed

The migration is now `20261222170000_pu2_01_source_quality.sql`. Main gained
`20261222160000_pfgaps_01_totals_after_own_vote.sql` during this run, which had the same version number, so ours
was re-dated. It has not landed, so it is edited in place.

1. Major, closed. When a place loses its last name value, the switch now forgets it (the row in
   `private.source_switched_off_places` is deleted). The place stays hidden, switching another source on does not
   show it, and members of a decided plan no longer read it. Three new tests: purge of a running source, purge of
   an already paused source, and a paused source's name value deleted. Each also checks the plan member.
2. Minor 2, closed. `db-unapply.sh` drops `places_pu2_keep_off` and `events_pu2_keep_off` before the two
   "show again" updates. Checked on committed made-up rows: the old script left the place and the event hidden,
   the new one shows both. `db-apply.sh` ran through afterwards.
3. Minor 3, closed by correcting the comment (the smaller change). A candidate set live by staff while its source
   is off keeps its status when the source comes back, and has to be set live again.
4. Minor 4, closed. Model names and a vendor-named branch are removed from the pu2 hand-overs (`pu2-build`,
   `pu2-chk2`, `pu2-fix1a`, `pu2-fix2`, `pu2-rev1`, `pu2-rev2`) and one model name from `apps/admin/README.md`.

## Tests run

Local database in the session, reset on the final merged tree.

- Before the fix, admin `sourcequality quality rights`: `Tests  3 failed | 125 passed (128)` (the three new tests).
- Admin `sourcequality quality rights`: `Test Files  3 passed (3)`, `Tests  128 passed (128)`
- Admin all database tests: `Test Files  9 passed (9)`, `Tests  218 passed (218)`
- Admin unit tests: `Test Files  10 passed (10)`, `Tests  123 passed (123)`
- API `vitest run`: `Test Files  123 passed (123)`, `Tests  1385 passed | 10 expected fail (1395)`
- API contract `source-switch-paths places-switched-off-search plans-repick-asks`: `Test Files  3 passed (3)`,
  `Tests  38 passed (38)`
- API Ask `event-source-switch`: `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- `supabase test db`: `Files=63, Tests=5344`, `Result: PASS`
- Discovery `pytest` with the database tests, fresh database: `1630 passed, 1 skipped in 55.75s`
- `lint` and `typecheck` in `apps/admin` and `apps/api`: clean.

## Done when

- A purged place stays hidden when another source is switched on, in all three cases: yes.
- A places twin of the event purge test: yes (three tests in `apps/admin/test/db/sourcequality.test.ts`).
- Unapply shows the hidden listings again: yes.
- Comment matches what happens to a candidate: yes.
- Hand-overs carry no model, vendor or vendor-named branch: yes.
- Admin database, API contract and migration tests run: yes.

## Known limits (not fixed)

From the brief:

- A place whose only running source is in a switched-off market stays live.
- A guest with the link sees "No longer listed" for the winning place of a decided plan, while members see its
  name (`apps/api/src/modules/guests/routes.ts`, about line 138). For Nilay to decide.
- A paused source's duplicate event merged into an event with no source row hides the kept event.

Seen in this run:

- A place with no name value left stays hidden even if a running source names it later. Staff can set it live.
- From reading the code, not tested: a purge's `places_hidden` count leaves out places the pause had already hidden.
- **Commit messages.** The first merge of main in this run (`22d6b304`) has git's default message, which repeats
  the assigned branch name, and that name names an AI vendor. It was already pushed, so it was not rewritten. An
  earlier merge from fix round 1 does the same. Land as a squash, or under messages written at landing.
- The assigned branch name itself breaks the repository's branch naming rule.
- Not run: browser or end-to-end tests.

## What is left

- Land the branch (orchestrator).
- On staging, apply the migration and count the places and events it hides for sources already off.

## Founder said

Nothing typed in this session.
