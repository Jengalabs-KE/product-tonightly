# Hand-over: pt42 rev2 (review round 2)

Status: finished
Model: opus, effort: high
Report: `.review/pt42-r2.md`: 3 findings, 1 blocker, 0 majors. Tests: pass. Verdict: fix needed.

## Round 1 majors

- Major 1 (migration version 20261208140000 shared with four branches): **fixed.** `git log --all --name-only -- "supabase/migrations/20261208140500*"` after a full fetch shows one commit (a2e68cab, this part's rename) and no other branch using that version. `git grep 20261208140000` on oracle/pt42 finds only hand-over and review text and the new test's "not the old name" check. No code, test or script names the old file.
- Major 2 (guests counted, "They get a notification"): **still open.** The screens and wording are fixed, but the server filter `m.kind <> 'guest'` names a column `plan_members` does not have (`kind` is on `users`). Every real ask that passes the 30-minute check now fails with a server error and asks nobody (finding 1, blocker). The fakes put `kind` on the member, so the web and phone tests pass anyway. The new contract case sets `plan_members.kind` and would fail the same way, so it was never run.

## Answers to the brief's press points

- Who is counted: server, web and phone agree on guest, `out`, `maybe`, the asker and anyone home, once the server's column is fixed. One gap: the phone card keeps members still waiting for approval (`state = 'in'`, `join_approved = false`); server and web drop them (finding 2, minor, predates the fix).
- Only guests left: web and phone show no button and only "Guests without the app aren't asked: message them yourself." A direct call: with the intended SQL the server answers `nobody_to_ask` before it writes the ask row, so the 30-minute limit is not used up. With the code as it is, the call fails with a server error, and the rollback also leaves the limit unused.
- Wording: no screen, caption, result note or error claims delivery now. The result says "Sent to N friends with the Plansy app. It reaches them only if their Plansy notifications are on." The notification's label ("A friend asks if you got home") makes no claim. Low: the guest line is added even with no guests, and "everyone else is home" became "Nobody with the Plansy app is left to ask" (finding 3).
- Old offline card with no `guest` flag: no false claim. On the phone the ask is hidden when the card comes from the cache (`askable` needs `!n.fromCache`, Night.tsx:151). The web reads the Plan live. With a fresh load the card carries the flag. The stated limit does no harm.
- Minors 3 to 8 from round 1: not raised again; the fix made none of them worse.

## Tests run

Install: `pnpm install --frozen-lockfile` exited 1 on ignored build scripts (esbuild, sharp) but linked. Built analytics, ui-web, fixtures, geo, huddle-engine, payments, contracts with `pnpm --filter ... run build` (the first mobile run failed only because @tonightly/analytics was not built).

- `pnpm --filter @tonightly/mobile exec vitest run src/features/night`: `Test Files  8 passed (8)`, `Tests  145 passed (145)`
- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/night/vitest.config.ts"`: `Test Files  3 passed (3)`, `Tests  86 passed (86)`
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/night-asks-migration-version.test.ts test/route-table.test.ts test/coverage.test.ts`: `Test Files  3 passed (3)`, `Tests  15 passed (15)`

Could not run: `apps/api/test/contract/night-ask-home-safe.test.ts` and every other database test (no database here). Read against the code, its new case fails at setup (`update public.plan_members set kind`), and the real route would fail at the guest filter. Not counted as run.

## For the fix

Join `public.users` and filter on `u.kind`; set `users.kind` in the contract case; run that contract file on the server. Optionally filter `joinApproved` on the phone card and tidy the two result lines.

## Founder said

Nothing.
