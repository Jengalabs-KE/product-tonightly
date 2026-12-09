# Hand-over: ps11 review, round 2

Status: finished
Model and effort: opus, high
Branch: claude/ps11-rev2-a1-pdy564 (started from origin/oracle/ps11 at 0b5cb4f)
Report: `.review/ps11-r2.md`. Verdict: fix needed. 3 findings: 1 blocker, 0 major, 2 minor.

## What to do next

1. Blocker: the web app's "New plan" page (`apps/web/src/consumer/plan/NewPlan.tsx:81`) still makes older-style plans, so their shared `/p/<code>` links say "This link has expired". F11 is not closed. The simplest fix covers both open items: have the API's `createPlan` make every new group plan a group-loop plan (or add `mode: "open"` to the web body), then check the web plan pages against such a plan.
2. Minor: phone builds made before the fix still make older plans (fixed by the API-side default in 1, or by updating test phones).
3. Minor: the phone's "pitches left" for group-loop plans (`plans/read.ts:72`) ignores "can't make it", the K3 close and the swap on a full list.

## Round 1

- Blocker: partly fixed (phone fixed and tested; web and old phone builds still open).
- Major: fixed, with tests that fail without the fix (checked here).

## Tests (run here, each under `timeout 900`)

Docker was started in this session and the local Supabase stack came up (`scripts/db-start.sh`), so the database tests ran.

- `pnpm install --frozen-lockfile`: linked (exit 0). Built the workspace packages with `pnpm --filter "@tonightly/mobile^..." run build` and `pnpm --filter "@tonightly/api^..." run build`.
- `pnpm --filter @tonightly/huddle-engine exec vitest run test/pitches.test.ts`: "Test Files 1 passed (1) / Tests 11 passed (11)"
- `pnpm --filter @tonightly/mobile exec vitest run src/features/plan`: "Test Files 1 failed | 3 passed (4) / Tests 1 failed | 80 passed | 2 skipped (83)". The one failure is `sheet.test.tsx` (WhatsApp button), red before this task and named in the brief.
- `bash apps/api/scripts/test-db.sh`: "Built tonightly_api_test from 66 migrations."
- `pnpm --filter @tonightly/api exec vitest run test/guests`: "Test Files 5 passed (5) / Tests 65 passed (65)"
- `supabase test db supabase/tests/ps11_guest_pitches_test.sql`: "Files=1, Tests=28 ... Result: PASS"

Red checks (code from before the fix, `435e6264`, put back for the run and then restored; the tree is clean):
- Engine `pitches.ts` only: "Tests 1 failed | 10 passed (11)" (the new guest case fails).
- API and engine source (`plans/engine.ts`, `loop.ts`, `read.ts`, `pitches/guest.ts`, engine `pitches.ts`, `types.ts`), `phone-plan.test.ts`: "Tests 5 failed | 3 passed (8)". The "picks turned off" case passes there because this database already has the trigger removed; pgTAP covers it.
- Phone screens (`NewPlan`, `Pitch`, `Result`, `Vote`, `rules.ts`), `screens.test.tsx`: "Tests 2 failed | 14 passed (16)".

Not run: the engine's whole suite (the random property test is known to fail on some seeds; not in the targeted file), the web tests (the web was not changed by the fix), the wider API suite (brief: targeted only). No GitHub Actions were run. Only `.review/ps11-r2.md` and this file were changed.

## Founder said

(nothing)
