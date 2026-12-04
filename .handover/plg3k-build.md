# plg3k-build hand-over

Status: started
(Attempt 2 in progress. Text below is attempt 1's, kept until attempt 2 rewrites it.)
Why: the second half of the part, "None of these work for me" (a private note to the organiser), has no safe place to be stored in the schema on `main`, and the files this part may touch hold no migration. Can't (member, guest, organiser view, Keep and Remove, floor, limits) is built and pushed. Details under "What is left or risky".

Model and effort: sonnet, high
Attempt: 1
Branch: claude/plg3k-build-a1-dao1nv

## What I did

Can't in the open vote, on the engine that is already on `main` (`v2.canAct`, `v2.applyStep1`) and the G2 table `plan_cants`:

- A member taps Can't once on a place: `PUT /plans/:planId/pitches/:pitchId/cant` (`castCant`). The place leaves the list. The answer says so, or says the list is down to 2 so the place stays.
- A light guest taps it on the guest page: `PUT /guest/plans/:linkCode/cant` (`cantGuestPlan`). It flags the place and never removes it.
- The organiser (and co-organiser, read only) sees counts per place: `GET /plans/:planId/cants` (`getCants`). Lines are "1 person can't do this one" and "A guest can't do this one". It carries counts only, never who and never why, and the contract is a strict object so a stray key is refused. It also carries `canKeep` and `canRemove` for the Keep and Remove buttons, and the floor notes.
- The organiser alone keeps or removes: `PUT /plans/:planId/pitches/:pitchId/cant/override` (`overrideCant`). It writes `plan_cants.override` with `overridden_by`; the call runs with `tonightly.actor` set to the organiser (`deps.db.service(user.userId, ...)`), which is what G2's trigger checks. Keep on a place that breaks a profile limit is refused (409). Remove never takes the list below 2 (the engine holds the place and the view says so).
- Refused: shape D, Simple mode, a person who is not in, a guest added by name, a second Can't, a decided plan, an outsider (404).
- No reason is stored. `reason` is accepted (chip or up to 200 characters) so the app can ask for it, then dropped. The insert never names the column, so it stays null. Test line for this is written.

## Files changed

- `apps/api/src/modules/plans/cant.ts` (new): the rules, the three member handlers (`cantHandlers`), `recordCant`, `cantView`, `overrideCant`.
- `apps/api/src/modules/guests/routes.ts`: `cantGuestPlan`, and `...cantHandlers` spread into `guestHandlers` so the member routes are served (see Known limits 1).
- `packages/contracts/src/plans.ts`: `CantBody`, `CantAnswer`, `CantOverrideBody`, `CantPlace`, `CantView` and their types.
- `packages/contracts/src/guests.ts`: `GuestCantBody`, the route `cantGuestPlan`, a rule line in the header comment.
- `packages/contracts/src/routes.ts`: `castCant`, `getCants`, `overrideCant`.
- `packages/contracts/test/guests.test.ts`: six guest routes became seven.
- `packages/contracts/test/cant.test.ts` (new): the shapes and route access.
- `apps/api/test/contract/plans-cant.test.ts` (new): the database tests.

## Test count lines

- `pnpm --filter @tonightly/contracts test`: Test Files 4 passed (4), Tests 28 passed (28).
- `pnpm --filter api exec vitest run test/route-table.test.ts` (TEST_DB_REUSE=1, no database needed): Tests 10 passed (10). Every new route is mounted once.
- `pnpm --filter api typecheck`: clean. `pnpm --filter api lint`: clean. `pnpm --filter @tonightly/contracts typecheck` and `lint`: clean.
- `apps/api/test/contract/plans-cant.test.ts`: **not run, needs the database.** This session has no Supabase container (no Docker daemon), so `test/global-setup.ts` cannot build the test database. It is written, typechecks and lints. It is not counted as passed. Run it on the server: `pnpm --filter api test:db`, then `pnpm --filter api exec vitest run test/contract/plans-cant.test.ts`.

I also had to run `pnpm --filter @tonightly/huddle-engine build` and `@tonightly/geo build` once so the API typecheck could find their output. No file in git changed because of it.

## Self-check of "Done when"

- A member's Can't removes the place; the organiser sees a count and never who or why: written (test "removes the place; ..."), not run.
- A guest's Can't shows "A guest can't do this one" with Keep and Remove: written, not run. Keep shows the line on the decided card: written for the case where a member and a guest both tapped Can't (see Known limits 2), not run.
- The floor of 2 holds: written, not run. A profile limit cannot be kept: written (budget cap breaks one place), not run. Shape D and Simple mode refuse Can't: written, not run.
- "The note reaches only the organiser": **not built** (blocked, below).
- A Can't sent with a reason stores an empty reason: written for a member and a guest, checks the whole row text for the words sent, not run.
- Hand-over `Status: blocked`, pushed.

## What is left or risky

1. **The note "None of these work for me" (Simple mode) is not built. Blocked.** It must reach only the organiser and be readable on the card. Today's schema has no organiser-only home for a free note:
   - `plan_messages`, `plan_changes` and `plan_results` are readable by every member (RLS `is_plan_member`), so a note there would leak.
   - `notifications` is private to its recipient, but it is a delivery queue with a fixed type list (plg3n1 owns it, and the brief says a new type goes into that table first); a row with a made-up type and a made-up "suppressed" state would be a hack I did not want to ship.
   - `plan_cants` is one per person and is the Can't itself.
   What I need, in one of two forms (Nilay or the orchestrator to choose): (a) a small G2 migration for `plan_notes (id, plan_id, user_id, guest_id, body, created_at)` with a select policy for the organiser alone, one row per person per plan, deleted with the plan; or (b) a type id `plan_private_note` added to plg3n1's table, written in-app only. Then a short follow-up part adds `PUT /plans/:planId/note`, `PUT /guest/plans/:linkCode/note` and `GET /plans/:planId/notes`, with the test "the note reaches only the organiser (not a member, not a guest)". Nothing in `cant.ts` needs to change for it.
2. **Keep on a guest-only flag shows no line on the decided card.** The engine counts only members' Can'ts in "Wanjiru kept this place although 1 person said they can't." (`applyStep1`, `overridden` is set only when `n.member > 0`; the engine's own test agrees). A guest's flag never removed the place, so there was nothing overridden. The brief's line "Keep shows the line on the decided card" is therefore tested with a member's and a guest's Can't on the same place, and the line says "1 person". If the founder wants the line for a guest's flag as well, `packages/huddle-engine/src/v2/decide.ts` must change; it is outside this part's files.
3. **G2 minor 8 is applied as the brief says:** no Can't reason is stored. Store reasons once G2 adds the 30-day sweep step (task g2loop2).
4. **Removed places are not yet hidden from the plan view.** The decision rules drop a Can't'd place, but `loopView` (`plans/loop.ts`) and `listPitches` still list it. The apps can use `GET /plans/:planId/cants` (organiser) and the answer to the tap. Hiding it for everyone needs a line in `loopView` (plg3v1 or plg3l own that file's body). Off limits here.

## Known limits

1. `apps/api/src/modules/plans/routes.ts` is not this part's file, so the three member handlers are mounted by spreading `cantHandlers` into `guestHandlers` (`guests/routes.ts`, which `app.ts` already spreads). It works and the route-table test passes. Cleaner: move that one spread line to `planHandlers` when that file is free.
2. A Can't tapped after the organiser already pressed Keep on that place is also kept (the override is per place). The organiser did not see the later one. The decided card's count would then include it. An edge; the fix is a "reset the override when a new Can't arrives" step, which G2's trigger does not allow from a member's call.
3. There is no way to take a Can't back. The brief asks for one tap, once.
4. Notes about the floor carry the place name ("Someone can't do X, but the list is already at 2 places, so it stays."), never a person.
5. I appended the Can't schemas to `packages/contracts/src/plans.ts` with one shell append instead of the Edit tool. The content is the same; nothing else in the repo was written that way.

## Founder said

(nothing yet)
