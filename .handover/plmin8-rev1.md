# Hand-over: plmin8, review round 1

Status: finished
Model: opus, effort: high

Reviewed: `origin/oracle/plmin8` at `c048dc2c` (forked from `main` at `801de84d`).
Report: `.review/plmin8-r1.md`. Findings: 5. Blockers: 0. Majors: 0. 3 minor, 2 low.
Verdict: minors only.

## What ran

- `git fetch origin main oracle/plmin8`, then `git diff origin/main...origin/oracle/plmin8` (two Markdown documents and the fix hand-over).
- Checked each of the 14 fix-brief findings against the code on the base and on current `main`. Sources: `packages/analytics/src/plan.ts`, `contract.ts`, `validate.ts`, `sql.ts`; `services/notify/src/policy.ts`, `facts.ts`, `catalogue.ts`, `config.ts`, `producers.ts`, `producers/saved-place.ts`; `supabase/migrations/` (`b32_warehouse`, `b25_02_search`, `b25_03_feeds`, `b25_04_taste_embeddings_rights`, `pex_07_consent_switch`, `pex31_for_you_consent`, `b46_04` and `pbp32` tracking plans); `apps/mobile/src/shell/RootLayout.tsx`, `shell/analytics.ts`, `features/settings/Privacy.tsx`; `apps/mobile/assets/favicon.png` and `icon.png`; `docs/legal/07-consent-wording.md`; `STATUS.md`; `plan/PLANSY-BUILD-PLAN-2026-12-03.md`.
- Tests: none ran, because none apply. No package, test file or script changed, and `git grep` finds no test that reads either document. No install was needed.

## Main points for the next fix

1. Findings 13 and 14 were already built by `pex31` on the base (`6741f06`). The column is now a consent copy, written by trigger, and the producers read a missing answer as no. The spec now asks Nilay to name a row for built work. Only the 24-hour profile deletion is still open.
2. Findings 6 and 7 were not defects. Every event carries a built envelope `screen` field that the app fills from the route. The two new `pbp96` rows should go.
3. Finding 8 is only partly true: `new_near_you` has a 7-day lookback, so an alert dropped today comes back the next day.

## Founder said

(nothing)
