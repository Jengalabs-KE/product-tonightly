Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), high

What I did: Wrote the habit-loop spec `docs/product/22-habit-loop.md` (row `pbp03`) from build-plan section 5 and wave 5 (read at `e9c03500`, not merged), the engagement addendum, and the alert, tracking and warehouse code on main. It has the 7 parts, 14 measures plus 5 guardrails and 8 experiment measures, the new tracking events for `pbp96`, and X1 to X6 with switches and stop rules. Cut from main at `b9018383`.
Files changed: docs/product/22-habit-loop.md (new); .handover/pbp03-deep.md
Tests run and result: Documents only, so no code tests (brief: "None"). Checks run on every path, name and row id cited:
- A path check over every backticked path. All exist on main, except: short names under `services/notify/src/` (exist there); three files on named branches, each verified with `git rev-parse --verify` (`origin/oracle/pex02-fix1-mac:docs/product/20-...`, `origin/oracle/plansy-bplan-plan-mac:plan/PLANSY-BUILD-PLAN-2026-12-03.md`, `origin/oracle/tonightly-engage-plan-mac:plan/EXPLORE-ENGAGEMENT-2026-12-03.md`); doc `21`, which the spec says is not written yet (`pbp02`); and the deep-link pattern `tonightly://event/{id}`.
- A name check: every code name cited as existing (catalogue types, config keys, events, warehouse metrics, `thursdayWindow()`, `settingsTypes()`, `staff_roles`, `public.plan_night.went`, `notifications.opened_at`) was found in the source. Names not found are the new ones the spec proposes, each marked [R] or [N].
- A row-id check: all 37 `pbp`, `pex` and `pui` ids cited are rows in the build plan: "OK" for 37 of 37.
- Commits `b9018383`, `e9c03500` and `7eff3f8a` exist.
- No AI vendor or tool name in the doc (grep count 0).
Self-check against the brief:
- "The doc has those 7 parts": parts 1 to 7 are its numbered headings: triggers, weekly rhythm, alert rules, never list, words of each new alert, measures, experiment register.
- "Each measure names its events": M1 to M14, G1 to G5 and E1 to E8 each have an "Events" line or column. G5 (privacy complaints) says plainly that it comes from the complaints log and has no event.
- "Each experiment has a switch, arms, a measure, a guardrail and a stop rule": the table in part 7 has a column for each, filled for X1 to X6. Stop rules 1 to 4 are spelled out above the table, and each row gives its own guardrail margin.
- Hand-over says finished and is committed (this commit).
Known limits:
- Doc `21` (trending and good-for) is not written. The trending and good-for words in part 5 (`saved_trending`, `take_counted`, X5) cite its reason sentences and tags, so they wait for it.
- Doc `20` is on a branch still in its fix round. Its windows and consent map may still change.
- All targets are drafts (plan decision 38 is a draft, per the brief's note).
What is left or risky (for the review `pbp14` and Nilay):
- **Conflict for Nilay (question 1):** repo DECISIONS #43 (crew streaks, a daily drop streak, a Thursday streak reminder, a drop countdown; kit parts already on main) clashes with the plan's never list (no streaks, no countdowns). The spec does not decide. It gives a table and a recommendation, and holds streak work until he answers.
- **Found in code (finding 10), likely major:** the alert producers read a missing personalisation (C-PER) answer as yes (`coalesce(..., true)` in `services/notify/src/producers.ts` and `producers/saved-place.ts`). So `new_near_you` and the visits path of `favourite_place_event` can reach someone who was never asked.
- **Found in code (finding 11):** `deal_alert` is queued by the saved-place run but marked `later`, so it is not on the settings screen and has no switch of its own. No row tests "every alert type has a switch" or "a refused consent is not asked again".
- **Finding 5:** there is no way to decline analytics, yet the plan says such people get no experiment. The spec proposes a "Try new versions of screens" switch before X1 (question 3).
- New design choices marked [N]: taste matches on Tuesday; one alert a day picked by a fixed order, with Thursday kept for the weekend alert (no row owns this; question 4 suggests `pbp99`); `take_counted` in Activity only; a watch alert never says what the watch was for on a locked screen.
- The weekly cap: repo #11 (Nilay kept 5 a week) and plan decision 31 (3 a week) disagree; listed as question 2.

## Founder said
nothing
