Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 14 findings in `docs/product/22-habit-loop.md` and the pdes02 README where still true on this base (801de84).
Each is a document edit checked against the file it names. No code, no tests added.
Files changed: docs/product/22-habit-loop.md, docs/design/fix-2026-12-04/pdes02/README.md, .handover/plmin8-fix1.md. No migration.
Wiring files touched: none
Tests run and result: none (documents only). Checked claims against `packages/analytics/src/plan.ts` (plan_shared, consent_declined, ask_submitted), `services/notify/src/producers.ts` (26-hour first_seen window), `plan/PLANSY-BUILD-PLAN-2026-12-03.md` (pex31 row), `STATUS.md` (B37 note), `docs/legal/07-consent-wording.md` (C-WAR v1, C-MKT), the three named migrations (exist), `apps/mobile/assets/favicon.png` (48 x 48 PNG).
Self-check against the brief: see the line per finding below. Only listed files changed.

Per finding:
1. README, home-screen icon/splash/favicon: LEFT. Needs a Mac simulator and new JPEGs (outside my file list). README now says the spec line is NOT ticked, records the favicon as not recorded (48 x 48), and gives the exact Mac steps.
2. Rule 3 test: fixed here (5 messages in 7 days with the 10:00 review_nudge; "shared slot" = the 3-a-day `today_capped` count).
3. plan_shared: fixed here, with a twist. On this base `plan.ts` already has `via` and `minutes_from_create` in the `plan_shared` schema. The spec now marks it [B], says no second event, and says M6 reads `minutes_from_create`. M6, M7 and the events table restated.
4. Stop rule 1: fixed here ("sent in quiet hours or past a cap").
5. Guardrails per arm: fixed here (G1, G3, G4 and each row's own per arm; G2 and G5 only watched overall).
6. E6 consent_declined: fixed here (marked [R], `consent_withdrawn`, or a `screen` property, added to the pbp96 table).
7. ask_submitted `screen`: fixed here (added to the "Changed" rows).
8. Carry-over: fixed here (others are dropped; carry-over would be new `pbp99` work).
9. Suppressed watch alert: fixed here (Activity row always written, watch ends).
10. Streaks hold: fixed here (stated as a hold for Nilay to confirm; #43 settled, 5d a proposal).
11. Monday to Wednesday rhythm: fixed here (new row 1a in "What this spec changes").
12. C-WAR v2 / C-MKT: fixed here (consent table row, plus advocate question 9). Prerequisites of `pbp134`.
13. Owner of the gate: fixed here (`pex31` for ranking.feed; a row Nilay names for the column default, onboarding write and 24-hour deletion; gate opens when both are done; "What this spec changes" row 10 matches).
14. Other readers of the column: fixed here (column write required whatever ranking.feed does; the three jobs listed as following it).

Known limits: Finding 3: the schema has the fields, but I did not check that the sender fills them; the spec says `pbp96` does that.
What is left or risky: Finding 1 (Mac shots). Finding 13 needs Nilay to name the row for the column default and deletion. The new question 9 for the advocate is new text to review.

## Founder said
nothing
