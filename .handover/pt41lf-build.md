Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Ran the album test on a throwaway merge of this branch with main (b86e9f51): 13 of 15 passed, 2 failed. Found one real code bug and one wrong test expectation, fixed both, and the test now passes 15 of 15 there.
Files changed: apps/api/src/modules/night/album.ts, apps/api/test/contract/album.test.ts, .handover/pt41lf-build.md
Wiring files touched: none (the pt41 migration needed no change: its takedown functions work once the request holds a real list)

Cause of each failure
1. "staff can target the photo ..." failed with `targets must be a list`. Cause is in the code, `apps/api/src/modules/night/album.ts`, `reportPhoto`, line 217 (before the fix). It built the target as `JSON.stringify([...])` and sent it as `${target}::jsonb`. The database driver (postgres.js) wraps a string for a jsonb parameter in a second layer of JSON, so `takedown_requests.targets` was saved as a JSON string, not a list. Staff could not then target, hide, reject or remove the photo, so report-then-takedown did not work at all. Fix: send it with `tx.json([...])`, so `targets` is a real list. The test's own helper had the same mistake (`JSON.stringify` + `::jsonb`, lines 206 and 247), which is why the first and third report cases passed even though the stored value was wrong (the code and the test wrapped the value the same way, so they matched each other). I changed the helper to `env.admin.sql.json(...)`, so those checks now test the real stored list; the "filed once" and "nothing filed for a stranger" checks are no longer vacuous.
2. "someone not on the plan, or a link code alone, cannot report ..." expected 403 for a signed-in stranger but got 404 "No such Plan." Cause is the test, `apps/api/test/contract/album.test.ts` line 230 (before the fix). `asMember` calls `requireMember`, which answers 404 so a stranger learns nothing; the same file already expects 404 for a stranger in "who may not" (lines 94-98). I changed 403 to 404 with a comment. Code unchanged for this case; no rule loosened (the stranger is still refused and no request is filed, checked by the same test).
Main's newer code and migrations: nothing on main changed the takedown functions (only pex_01 and pt41 redefine them after b21), so there was no clash from main.

Tests run and result (in the scratch merge of this branch with origin/main b86e9f51, after cherry-picking my fix commit):
- `cd apps/api && npx vitest run test/contract/album.test.ts`: pass. "Test Files 1 passed (1) / Tests 15 passed (15)". Before the fix, same merge: "Tests 2 failed | 13 passed (15)".
- `pnpm lint` in apps/api: clean (no output after `eslint .`).
- `pnpm typecheck` in apps/api: clean (no output after `tsc --noEmit`).
No other tests, no GitHub Actions.
Setup notes (not in the repo): I had to start dockerd, create the Docker network `supabase_network_tonightly` by hand (scripts/db-start.sh failed on a missing network here), build `packages/geo` and `packages/huddle-engine` with `tsc -p tsconfig.build.json` (turbo could not run: "Exec format error"), then `pnpm db:start`. The merge was never pushed.

Self-check against the brief
- All 15 cases pass on the merge with current main: yes, 15 of 15 above.
- A member and a joined guest can report; a second report of the same photo files nothing new: test "a member and a joined guest can report a photo; it lands once in the takedown queue" and "a guest can report a member's photo" pass; the row has channel `listing_button`, state `received`, one row only, matched against a real list.
- A stranger and a link code alone cannot report and no request is filed: test "someone not on the plan, or a link code alone, cannot report" passes (404 for the stranger, 401 guest_token_invalid for no link code, 404 for an unknown photo, zero requests).
- Staff hide, reject and remove do what the rules say, file queued once on remove: test "staff can target the photo ..." passes (hide empties the album, reject shows it again, remove clears the path, sets removed_at, queues the file once).
- Each cause named with file and line, ps2013 clash noted: above and below.
- The reporter is still not stored; the report still names only the photo and the optional note.

Known limits: Only the album test, lint and typecheck of apps/api were run, as the brief said. I did not run the full suite or the database tests of other packages.

What is left or risky
- `oracle/ps2013` (not yet landed, per the brief) redefines `private.admin_takedown_act` in a later-sorting migration (20261209120000) without `plan_album_photos`. If both land, album takedowns break: hide, reject and remove would raise "a target must be a place, an event or a thing to do" (or do nothing for album photos) because the later definition replaces the pt41 one. Whoever lands ps2013 must carry the `plan_album_photos` branches (target check, hide via `held_at`, remove via `private.album_photo_remove`, show again on reject/correct) and the same album branches in `admin_takedown_targets` into it, or land ps2013 first and re-apply the pt41 versions after. I did not touch it.
- `scripts/db-start.sh` (not mine to change) did not cope with a missing Docker network on a fresh machine ("Error response from daemon: network ... not found"); creating the network by hand worked.

## Founder said
nothing
