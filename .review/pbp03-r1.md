Round: 1
Findings: 14
Blockers: 0
Majors: 3

Reviewed: `docs/product/22-habit-loop.md` at `fa8e4801` (oracle/pbp03), against build-plan row `pbp03` and the review row `pbp14` (section 5d, the privacy pack, repo DECISIONS #12, #21, #40), with the built alert service, tracking plan and warehouse on main at `b9018383`. Code was read, not changed.

1. [major] docs/product/22-habit-loop.md:125 (also :77, :127, :177) The alert budget is described wrongly as built. Built (`services/notify/src/policy.ts` step 6, `facts.ts` `countSent`): an alert goes only if **no push or WhatsApp message of any kind** went out that local day, and only while **all messages of any kind** in the last 7 days are under 5. An alert also uses one of the 3-a-day plan-message slots (`today_capped` counts plan and alert). The spec says plan messages are "never part of the alert budget" [B] and "an alert never pushes a plan message out". Real cases: an organiser goes out with the crew on Wednesday; the 10:00 "How was it?" on Thursday makes the 16:00 weekend alert fail with `limit`. An organiser with a live plan (vote nudges, "It's on", reminders) reaches 5 messages in a week and gets no alert at all. Question 2 (5 or 3 a week) does not say the count includes plan messages, so "3 a week" on the built count would switch alerts off for most active planners. The Thursday slot and "which alert wins" rules do not cover a plan message blocking the alert. Fix: describe the built rule exactly; add a question for Nilay (or a `pbp99` job) on whether the day and week caps count alerts only; restate question 2 with that count; mark rule 3 of "Which alert wins" as a change for `pbp99`, with a test.

2. [major] docs/product/22-habit-loop.md:578 (also :66, :139) The fix for "never asked about personalisation counts as yes" is too narrow and has no single owner or beta gate. Besides the two `coalesce(..., true)` calls the spec names, `taste_profiles.personalisation` defaults to true (`supabase/migrations/20261130100100_b08_02_reference_and_people.sql:130`), onboarding writes the taste row without reading the C-PER answer (`..._b25_04_taste_embeddings_rights.sql:29`), and `ranking.feed` gates on that column only. So the three ideas in the built Thursday alert (`rankingIdeas` calls `ranking.feed(..., 'this_weekend')`) are ranked by learned taste for a person never asked, yet the spec lists `thursday_plan` as needing C-NOT v2 only. The gap was already known and left for B37 and B08 (`STATUS.md:1793`); the spec names "`pbp99` or `pbp100`" instead. Fix: state that a missing answer reads as no in the column default and the feed as well as the two producers; name one owner (B08/B37 or a new row); make it a gate before any alert or experiment reaches the beta; in the trigger and consent tables, say the Thursday ideas need C-PER to be taste-ranked and are popular picks without it.

3. [major] docs/product/22-habit-loop.md:62 (also :138, :593) C-NOT v2 does not exist, and no row writes it. Every alert, the built Thursday one included, needs a notification consent recorded as `c-not-2` (policy step 3 suppresses it otherwise). `docs/legal/07-consent-wording.md` has only C-NOT v1 (register: current version 1), which promises plan updates only. So no trigger in part 1 can reach anyone yet, and the spec marks `thursday_plan` [B] without saying so. It also does not say how v2 is asked of people who answered v1: a material change needs a new ask (07, rule 9), but the spec's own never list says a refused consent is never asked again, so a v1 "Not now" may never see v2. The record of processing, P17 (`docs/legal/08-record-of-processing.md:29`), still gives the purpose as "Plan updates". Fix: add C-NOT v2 as the first prerequisite, with an owner (B37 per `STATUS.md:1735`, or a `pbp` row) and advocate review (repo #12, #21); state the re-ask rule for v1 yes and v1 no; list the P17 purpose change; add both to the questions for the advocate.

4. [minor] docs/product/22-habit-loop.md:537 Stop rule 1 says "any alert outside quiet hours or a cap", which is the wrong way round: an alert outside quiet hours is normal. Fix: "any alert sent in quiet hours or past a cap".

5. [minor] docs/product/22-habit-loop.md:533 "A winner needs ... every guardrail no worse", but G2 (deletions) is counted with no person id and G5 (complaints) by hand, so neither can be split by arm. Fix: say which guardrails are read per arm (G1, G3, G4 and each row's own) and which are only watched overall.

6. [minor] docs/product/22-habit-loop.md:474 E6 reads `consent_declined` with `screen = settings` [B]. Built `consent_declined` has only `type` (`packages/analytics/src/plan.ts:89`, onboarding area), so a withdrawal in settings cannot be told apart from a "no" at sign-up. X3's guardrail would read the wrong number. Fix: mark it [R] and have `pbp96` add a `consent_withdrawn` event or a `screen` property.

7. [minor] docs/product/22-habit-loop.md:470 E2 counts `ask_submitted` with `screen = explore`, but `ask_submitted` has no `screen` property (`plan.ts:107`), and the `pbp96` table (:478) does not add one. Fix: add it to the "Changed" rows.

8. [minor] docs/product/22-habit-loop.md:175 "If still fresh tomorrow ... they may go then" cannot happen with the built producers: saved-place news is picked by a 26-hour `first_seen` window, so an alert not queued today is not picked tomorrow. Fix: say `pbp99` adds a carry-over, or say the others are dropped.

9. [minor] docs/product/22-habit-loop.md:70 (also :239) A watch ends on its first match, but the spec does not say what happens when that one alert is suppressed (limit, quiet hours, type off, no consent). The person may never learn it matched. Fix: write the Activity row in every case, and say the watch ends then.

10. [minor] docs/product/22-habit-loop.md:220 Repo #43 is a settled founder decision (Nilay, 2 Dec); the never list in plan section 5d is a proposal. "Until Nilay answers: no habit-loop row builds a streak" puts the proposal above the decision. Asking question 1 is right; the hold should be stated as a hold for Nilay to confirm, not a default.

11. [minor] docs/product/22-habit-loop.md:101 Plan section 5a sends nothing Monday to Wednesday "unless a saved place has news or a watch matches". The spec also sends opening alerts, new places, trending saved items and Tuesday taste matches on those days. Only the Tuesday slot is listed under "What this spec changes". Fix: list the wider Monday to Wednesday rhythm there.

12. [minor] .handover/pbp03-deep.md Earned check (decision 144 (6)): the brief allowed "Tests: none" for this document-only row, and the self-check is there. But the path, name and row-id checks are described, not pasted as commands with output, so they cannot be re-run. "37 of 37 rows" counts `pui18`, which is a UI-plan id, not a row in the build plan's queue. Fix: paste the check commands and their count lines next time.

13. [low] docs/product/22-habit-loop.md:126 The per-type list leaves out two built caps: `deal_alert` 2 in 7 days and `group_memory` 1 in 30 days (`catalogue.ts`).

14. [low] docs/product/22-habit-loop.md:553 X6's guardrail is "M13 for `review_nudge`", but M13 is defined over alerts, and `review_nudge` is a plan message with no "Mute this kind" button. Say how its turn-off is counted (the settings switch only).

Checked and found right: the 7 parts are there; each measure names its events; each experiment has a switch, arms, a measure, a guardrail and a stop rule. Quiet hours, the "tonight" carve-out, `thursdayWindow()` (Thursday 12:00 to 18:00), the organiser rule, the active-crew rule, the times in `notify.schedule`, the `deal_alert` `later` flag (finding 11 in the spec), the alert-name map, the built warehouse measures (`week_1_retention` days 7 to 13, `alert_open_rate` over every notification) and P27's legal basis all match the code. Nothing in the spec costs money (#40). Questions for the advocate are listed (#21); findings 2 and 3 add two more. No personal data, secrets, hard-coded home paths or vendor names. No workflow touched.

What ran:
- `python3 -I check_ids.py` (scratch script: every backticked `pbp`/`pex`/`pui` id in the spec against the build plan's rows): `ids cited: 37 rows in plan: 191 missing: ['pui18']` (`pui18` is a UI-plan id the build plan itself cites).
- Example lengths: `113 35 74` characters (X5 example, trending title, watch body), all within the 50 and 178 limits.
- No test file and no package in the diff, so no typecheck or test applies; none was run. No test is missing for this row: the tests the spec calls for belong to later rows (`pbp96` to `pbp105`, `pbp12`).

Tests: none to run (documents only; no package changed)
Verdict: fix needed
