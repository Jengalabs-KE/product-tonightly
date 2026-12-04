# plg3k-build hand-over

Status: finished
Model and effort I ran as: sonnet, high
Attempt: 2
Branch: claude/plg3k-build-a2-tbue05 (base 801de84d). Attempt 1's files were copied in, not merged (its commits carry no token).

## What I did

- Kept attempt 1's Can't (member, guest, organiser view, Keep and Remove, floor of 2, limits) as it was. I read `cant.ts` against `plans-cant.test.ts` and the engine (`canAct`, `applyStep1`) line by line and found nothing to change.
- Added "None of these work for me": one small table `public.plan_organiser_notes` (one note per person per plan, member or light guest, 200 characters, read by the author and the organiser only, written only by the API's service path), with its pgTAP file.
- Added the API and contract shapes: `PUT /plans/:planId/note`, `PUT /guest/plans/:linkCode/note`, `GET /plans/:planId/notes` (organiser only). Simple mode only. Mounted with `cantHandlers`, as attempt 1 did.

## Files changed

- `supabase/migrations/20261210120000_plg3k_01_organiser_note.sql` (new): the table, two partial unique indexes, RLS, one select policy (`user_id = auth.uid() or private.is_plan_organiser(plan_id)`), `grant select` to `authenticated` only.
- `supabase/tests/plg3k_organiser_note_test.sql` (new): the pgTAP file.
- `supabase/tests/001_coverage_test.sql`: one fixture row in `plan_organiser_notes` and the table in the "fixture has rows" list. Its generic checks (RLS on, no anon read or write, no app-role insert, update or delete, a stranger sees none) now cover the table.
- `apps/api/src/modules/plans/cant.ts`: `recordNote`, `listNotes`, and the handlers `putOrganiserNote` and `getOrganiserNotes` inside `cantHandlers`.
- `apps/api/src/modules/guests/routes.ts`: `noteGuestPlan` (and attempt 1's `cantGuestPlan`, `...cantHandlers`).
- `packages/contracts/src/plans.ts`: `OrganiserNoteBody`, `OrganiserNoteAnswer`, `OrganiserNote`, `OrganiserNoteList` (and attempt 1's Can't shapes).
- `packages/contracts/src/guests.ts`: `GuestNoteBody`, route `noteGuestPlan`, a rule line in the header (and attempt 1's Can't route).
- `packages/contracts/src/routes.ts`: `putOrganiserNote`, `getOrganiserNotes` (and attempt 1's three Can't routes).
- `packages/contracts/test/cant.test.ts`, `packages/contracts/test/guests.test.ts`: note shapes and routes; eight guest routes.
- `apps/api/test/contract/plans-cant.test.ts`: attempt 1's Can't tests, plus three note tests.

## Wiring files touched

`packages/contracts/src/routes.ts` and `apps/api/src/modules/guests/routes.ts` (handlers spread through `guestHandlers`, which `app.ts` already spreads). `app.ts` and `plans/routes.ts` were not touched.

## The rules of the note (as built)

- Simple mode only (`plan.mode = 'simple'`), plan open, not shape D (RSVP). 409 `conflict` in the open vote (Can't is the way out there) and on an RSVP plan; 409 `plan_closed` once decided.
- Members: must be on the plan (outsider 404). Guests: a light guest or a claimed one (a guest added by name and not claimed: 403). A friend who has not said "I'm in" can send it, because that is who the link is for.
- One per person: a second note is 409 `conflict`. The organiser cannot send one to themselves (409).
- Body: 1 to 200 characters after trimming, a strict object (400 otherwise). Same limit in the database.
- Read: the organiser only. The handler checks `by === plans.organiser_id`, because the service key skips RLS. The co-organiser, a plain member, a guest (no account, so 401) get nothing (403, 403, 401); an outsider gets 404.
- The note is in its own table only. It is not in totals, notifications, plan messages, plan changes, plan results or logs. The test checks this by searching those tables' rows for the words sent.
- The organiser's list shows the sender's first name and whether they are a member or a guest, so the organiser can answer them. This is my choice, not the brief's: if the founder wants the notes anonymous, drop `from.firstName` in `OrganiserNote` and `listNotes`.

## Tests run and result

- `pnpm --filter @tonightly/contracts exec vitest run test/cant.test.ts test/guests.test.ts`: pass. `Test Files  2 passed (2)`, `Tests  16 passed (16)`.
- in `apps/api`: `TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts`: pass. `Test Files  1 passed (1)`, `Tests  10 passed (10)`. Every new route (3 Can't, 3 note) is mounted once.
- `pnpm --filter @tonightly/contracts typecheck`, `lint`: clean. `pnpm --filter @tonightly/api typecheck`, `lint`: clean.
- Set-up note: `pnpm install --frozen-lockfile` stopped on "Ignored build scripts: esbuild"; I ran `pnpm install --frozen-lockfile --ignore-scripts` and built `@tonightly/huddle-engine` and `@tonightly/geo` once so typecheck found their output. No tracked file changed because of it.

## Database tests

- `supabase/tests/plg3k_organiser_note_test.sql`: not run, needs the database.
- `supabase/tests/001_coverage_test.sql`: not run, needs the database.
- `apps/api/test/contract/plans-cant.test.ts` (Can't and note tests): not run, needs the database.
- Applying `20261210120000_plg3k_01_organiser_note.sql`: not run, needs the database. I checked the SQL by hand: it uses only things that exist (`private.is_plan_organiser(uuid)` from b08_05, granted to `authenticated`; `plan_members (plan_id, user_id)` and `plan_guests (plan_id, id)` as the keys `plan_cants` also uses).

## Self-check against the brief

- Member's Can't removes the place, organiser sees a count, never who or why: attempt 1's test "removes the place; ...", kept and re-read. Not run.
- Guest's Can't shows "A guest can't do this one" with Keep and Remove; Keep puts the line on the decided card: attempt 1's tests. The Keep line is tested with a member's and a guest's Can't on the same place (see risky 2). Not run.
- Floor of 2, profile limit cannot be kept, shape D and Simple mode refuse Can't: attempt 1's tests, read against `cant.ts` and the engine. Not run.
- A Can't sent with a reason stores an empty reason (member and guest): test "no reason is stored". The insert never names `reason`. Not run.
- Notes reach the organiser; co-organiser, other member, guest and outsider cannot read them through the API: test "a member's and a guest's note reach the organiser, and nobody else reads them". Not run.
- Note refused outside Simple mode, from an outsider, on a decided plan, over 200 characters, a second time: test "is refused outside Simple mode, ...". Not run.
- RLS (author and organiser select; co-organiser, other member, stranger, other plan's organiser see none; `anon` refused; no insert, update or delete for any app role; the note goes with the plan, the member and the guest): `plg3k_organiser_note_test.sql`. Not run.
- Coverage test covers the new table: the generic checks apply to every table in `public`; I added a fixture row and the "fixture has rows" line. Not run.
- Contract shapes strict: `cant.test.ts`, run here, 16 passed with `guests.test.ts`.

## Known limits

1. The note handlers are mounted inside `cantHandlers`, which is spread into `guestHandlers` (attempt 1's way), because `plans/routes.ts` is not this part's file. Cleaner later: spread `cantHandlers` in `planHandlers`.
2. A member who said "Can't make it" (state out) can still send a note. It is harmless.
3. The co-organiser reads no notes, in the API or the database. They can still read Can't counts, as attempt 1 built it.
4. Notes are not shown on the plan card or in `loopView`; the apps use `GET /plans/:planId/notes`.

## What is left or risky

1. **Free note text is not swept.** A note may hold a private need ("I'm vegan", "I can't afford this"). G2's 30-day sweep for private needs cannot be changed from this part, so these notes stay as long as the plan. Same follow-up as g2loop2: add `plan_organiser_notes` to that sweep (30 days after the plan's date), and delete reasons and notes together.
2. **Data export and deletion.** The table's `user_id` is a single-column foreign key to `public.users` with `on delete cascade`, so `private.user_columns()` lists it automatically: a person's own notes are in their export (`plan_organiser_notes.user_id`) and are deleted with their account. Notes the organiser received are not in the organiser's export (they are other people's words). A guest's note has no account to export from: it is removed with the guest or the plan (cascade). I did not edit older migrations; nothing needs editing for this. Not run: needs the database (`006_data_rights_retention_test.sql` and `012_deletion_test.sql` should be in the server's DB gate).
3. **Guest-only flag kept shows no line on the decided card** (attempt 1's finding, still true). The engine counts only members' Can'ts in "kept this place although N people said they can't" (`packages/huddle-engine/src/v2/decide.ts`, off limits). The Keep test uses a member's and a guest's Can't on the same place.
4. **Removed places still show in `loopView` and `listPitches`** (attempt 1, still true). `loop.ts` is not this part's file. The apps use `GET /plans/:planId/cants` and the answer to the tap.
5. **`cantHandlers` mounted through `guestHandlers`** (known limit 1).
6. A Can't tapped after the organiser pressed Keep on that place is also kept (override is per place). Edge, from attempt 1.
7. Generated database types or docs that list tables, if any exist, were not updated (not in this part's files).
8. Decision logged for Nilay: I added one small migration for the note (plan default, D6: "Build now"), stamp 20261210120000, free when I checked (`git log --all -- supabase/migrations/20261210*` was empty).

## Founder said

nothing
