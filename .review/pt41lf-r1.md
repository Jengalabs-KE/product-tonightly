# Review pt41lf, round 1

Reviewed: `git diff e0de478b010ba81ea9da929ea5a5a457c6737b33...oracle/pt41lf` (oracle/pt41lf at 483b5d6): `reportPhoto` in
`apps/api/src/modules/night/album.ts`, the report cases of `apps/api/test/contract/album.test.ts`, and `.handover/pt41lf-build.md`.
Reviewer: a fresh session, opus, effort high. Report only, nothing fixed.

Round: 1
Findings: 2
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/night/album.ts:219 The report's target is built from the `photoId` in the URL, not the stored row id. The contract's `z.uuid()` accepts upper case and the row lookup (`id = ${photoId}`) ignores case, so the id is stored as typed. The "already open" check (`targets @> ...`) compares text, so the same photo sent once in lower and once in upper case is filed twice (confirmed with a local probe on the merge: two open requests, one per spelling). With mixed case a plan member can file many requests for one photo. It needs a hand-made URL, not normal use. Fix: build the target from `r.id` (the row's own id), or lower-case `photoId` first.
2. [low] apps/api/test/contract/album.test.ts:219 "a guest can report a member's photo" checks only `{ received: true }`, not that one request naming the photo was filed, and no case checks that a member's report and a guest's report of the same photo still file one request. Fix: count `takedown_requests` for the photo there, after both a member and a guest report it.
Tests: pass
Verdict: minors only

## Round-1 entry checks
- The build brief's "Done when" has a test per case: yes. Each item maps to a case in `album.test.ts` (copied under Context in the review brief).
- The builder ran the tests the diff touches, plus typecheck and lint of `apps/api`, and pasted the output: yes (`Tests 15 passed (15)` on the merge with main b86e9f51; `tsc --noEmit` and `eslint .` with no output; "2 failed | 13 passed" before the fix).
- The builder's self-check against the brief, with known limits: yes, in `.handover/pt41lf-build.md`.

## What was checked
1. Does the change do what the goal says, and nothing extra: yes. Two code lines and two test lines change, plus the hand-over. No migration, no `main` change, no other file.
2. `tx.json` in `reportPhoto`: the stored `targets` is a real JSON list (`jsonb_typeof = array`, seen in the probe). A second report of the same photo files nothing (the first report case finds exactly one row). `private.admin_takedown_targets` accepts it and `private.admin_takedown_act` reads it: the staff case runs hide and reject after targeting, and then runs `remove` straight on a second report with no targeting step, so the report's own `targets` are used as stored.
3. Tests:
   - 404 for a signed-in stranger is the app's rule: `asMember` calls `requireMember` (`apps/api/src/modules/plans/read.ts:53`), which answers 404 "No such Plan." to anyone who is not an approved member. The same file already expects 404 for a stranger in "who may not". Nobody gained a right: the stranger, a bare link code (401 `guest_token_invalid`) and an unknown photo (404) are all still refused, and no request is filed.
   - The helper now sends `sql.json(...)`. Where `::jsonb` is still appended (lines 215, 235, 243, 258), a jsonb value is cast to jsonb, which changes nothing.
   - The checks can now fail: I put the old `JSON.stringify(...)` + `::jsonb` code back in the local scratch merge only. "lands once in the takedown queue" then failed (`expected [] to deeply equal [{ channel: 'listing_button', ... }]`) and the staff case failed (no request found). Then I restored the file.
   - "Nothing filed" for the stranger looks only for requests whose `targets` hold this photo as a list. That is the shape the first case proves, so it is a fair check.
4. The same fault elsewhere: no other `JSON.stringify` + `::jsonb` parameter in the album code or in any file pt41 changed in `apps/api/src`. Outside pt41, the only `JSON.stringify` parameters are `set_config('request.jwt.claims', ...)` (text, correct) in `apps/api/src/lib/db.ts`, `services/notify/src/db.ts` and two tests. The `::jsonb` hits in `packages/fixtures/src/sql.ts`, `apps/web/src/consumer/e2e/setup/build-db.ts` and `apps/web/app/(guest)/_e2e/seed.mjs` build SQL literals, not parameters, so the fault does not apply.
5. Rules: the reporter is not stored. `takedown_requests` has no reporter column, the insert sets only channel, scope, targets and details, and no trigger copies `tonightly.actor` into it. No secrets, client data or hard-coded paths in the diff. No `main` change. The hand-over names the model as the brief asks.
6. Known, not counted: `oracle/ps2013`, not yet landed, redefines `private.admin_takedown_act` in a later-sorting migration (20261209120000) without `plan_album_photos`. Current main (b99220ed) adds six migrations after pt41's. Only `ps14_collections` mentions takedowns, and it only calls `private.admin_takedown_hold`, so there is no clash from main today.

## Tests run (last lines)
- `cd apps/api && npx vitest run test/contract/album.test.ts` on the branch as it is (483b5d6): `Built tonightly_api_test from 66 migrations.` / `Test Files 1 passed (1)` / `Tests 15 passed (15)`.
- The same on a local throwaway merge of `origin/oracle/pt41lf` with `origin/main` (b99220ed), never pushed: `Built tonightly_api_test from 72 migrations.` / `Test Files 1 passed (1)` / `Tests 15 passed (15)`.
- `pnpm typecheck` in `apps/api`: `$ tsc --noEmit`, no errors.
- `pnpm lint` in `apps/api`: `$ eslint .`, no problems.
