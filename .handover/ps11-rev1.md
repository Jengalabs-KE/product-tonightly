# Hand-over: ps11 review, round 1

Status: finished
Model and effort: Opus 5.5, high
Branch: claude/ps11-rev1-a1-2gxwx8 (started from origin/oracle/ps11 at cd4f227)
Report: `.review/ps11-r1.md`. Verdict: fix needed. 7 findings: 1 blocker, 1 major, 3 minor, 2 low.

## What to do next

1. Blocker: plans made in the phone app are older-style, so their guest links still say "This link has expired" after the redeploy. F11 is not closed until the phone app makes v2 plans (or the API makes every new group plan v2) and that is checked. If that belongs to another item, split it out and keep F11 open.
2. Major: a guest's pitch breaks the member's rules when Tilly's picks are off (guest refused, and switching Tilly's picks off silently withdraws guests' places and the votes on them). Fix in the engine: count a guest as the pitcher, not as Tilly.
3. The minors and lows can go in the same fix round.

## Round 1 earned (decision 144 (6))

All present: the build brief's "Done when" lines each had a test; `.handover/ps11-build.md` pastes the test, typecheck and lint output (counts and exit lines) and has a self-check against the brief with known limits.

## "Look for", one line each

1. Goal and nothing extra: the API, page, migration and staging changes do what 1.1 asks and nothing else; but the main path (a link shared from a plan made in the phone app) still fails (finding 1).
2. Public routes attacked: missing, forged, other plan's, removed and reset tokens are refused before anything runs (read `loadGuest`, `reading`, `pitchGuestPlan`); pitch races are held by the plan and guest row locks plus a unique index; question limits are counted before Tilly runs; rejoining gives fresh allowances (finding 3); client ids are checked as uuids and live listings; input sizes are capped (question 200, search 60, body 2 KB on the web side); the gateway secret is constant-time and the address must be an IP, guest paths only; no member data in the card, search, pitch answer or Tilly answer; limit flags never reach a guest. An unapproved guest sees "Pitch a spot" open and can search (finding 5).
3. Migration: nullable `guest_id`, existing rows untouched, check constraint and per-guest unique index sound, app roles cannot read `guest_id`, view keeps its grant, anonymity holds (to the organiser too), triggers withdraw on removal, unclaim and reset (reset deletes light guests, so the delete trigger fires) and keep a winner. The engine reads a guest's pitch as Tilly's (`engine.ts:194`, `loop.ts:137`, fairness tie-break), which is the cause of finding 2.
4. Phone app plans: confirmed. `NewPlan.tsx:94` sends no preset, mode, shape or options; `plans/routes.ts:110` then makes an older-style plan; `guests/routes.ts:87` answers 404 `link_gone`. Rated blocker against the goal (finding 1), though not caused by this diff.
5. `shapes-bc.test.ts`: the failing check is "K13 is 2 hours before the table" in `test/scenarios/driver.ts:331` (the lock-night timers). The diff touches no file in `test/scenarios`, `plans/` timers or the engine; its only change on the member pitch path is the room rule, which the scenario does not reach. The builder also ran it on the pre-ps11 code with the same 11 failures. Not this diff; it could not be run here (no Docker).
6. STAGING.md and compose: steps match `infra/staging/deploy.sh` (dry run by default, `--apply`, `status`, port 5188, `/_api` prefix removed by the front door, migrations applied by deploy, profile `public`); the curl calls match the contracts (`/auth/otp/verify` returns `accessToken`, `POST /plans` with `mode` makes a v2 plan, link codes are 10 characters); `GUEST_GATEWAY_SECRET` is optional, empty by default, passed to api and web, named in the env example; no secret value in git. Step 1 could say plainly to skip it on staging (finding 7).
7. Rules: no AI name, secret, real personal data or hard-coded path in the diff or commit messages; test data is made up; the builder ran as Sonnet, which matches plan/19 item 1.1.

## Tests

Run here (each under `timeout 900`):
- `npx vitest run --root packages/contracts`: "Test Files 3 passed (3) / Tests 27 passed (27)"
- `npx vitest run --root apps/web "app/(guest)/_tests"`: first run 2 suites failed to load (`@tonightly/ui-web` and `@tonightly/fixtures` were not built in this fresh container); after `pnpm --filter @tonightly/ui-web --filter @tonightly/fixtures... run build`: "Test Files 12 passed (12) / Tests 155 passed (155)"

Not run, and why: `bash apps/api/scripts/test-db.sh`, `npx vitest run --root apps/api test/guests test/route-table.test.ts test/privacy/no-leak.test.ts` and `supabase/tests/ps11_guest_pitches_test.sql` need the local Supabase database in Docker, and this session has no Docker daemon. The builder's pasted output for them: new API file 19 of 19 pass; the wider API set "1 failed | 24 passed (25)", the failure being shapes-bc only; pgTAP "Files=7, Tests=1875" pass.

No GitHub Actions were run. Only `.review/ps11-r1.md` and this file were changed.

## Founder said

(nothing)
