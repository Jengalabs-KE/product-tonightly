Round: 1
Findings: 8
Blockers: 0
Majors: 2
1. [major] services/notify/src/jobs.ts:52 and :54, services/notify/src/index.ts:12 — neither new producer is called by any job, and the package does not export them (`./producers` still resolves to the old file). In production `notify.thursday_ideas` still runs the old `produceThursdayIdeas`: every member of every active Crew gets it, not just the organiser, and only a Saturday plan blocks it. `notify.alerts` still runs `produceFavouritePlaceEvents`: no per-place-per-day cap and no offer alerts. So the goal's two producers never reach a person. Suggested fix: make the three one-line changes listed at the top of src/producers/index.ts. Add a job test that `notify.thursday_ideas` and `notify.alerts` call the new producers. This needs a part whose file list includes jobs.ts and index.ts.
2. [major] services/notify/src/producers/saved-place.ts:101-102 and :125, services/notify/src/catalogue.ts:107 — an offer at a saved place goes out as `deal_alert`. That type is marked `later: true`, so settings never shows a switch for it. The only switch the person can see is "New events at places you like" (`favourite_place_event`), and turning it off does not stop offer alerts. Probe: with that switch off and the marketing consent on, a new offer at a saved place still queued a `deal_alert`. So the saved-place opt-out can be got round in normal use. Suggested fix: also apply the `favourite_place_event` switch to offers (check both own rows), or remove `later` from `deal_alert` so its switch shows. Add a test: event alerts switched off means no offer alert either.
3. [minor] services/notify/src/producers/thursday-nudge.ts:61-65 — the "has a weekend plan" check only counts plans with `crew_id` set to this Crew and a date or time. Two cases are still nudged (both probed): (a) the organiser has a Saturday plan with the same people but no `crew_id`, and (b) the Crew already has a `gathering` plan for this weekend with no date set yet. Suggested fix: count open plans (draft, gathering or voting) of the Crew made this week with no date, and plans the organiser is in that fall on this weekend. Add a test for each.
4. [minor] services/notify/src/producers/saved-place.ts (whole producer) and policy.ts limits — the alert limit is 1 a day, so a saved-place alert sent at 11:00 on a Thursday silences that week's Thursday nudge at 16:00. Probe: the nudge row ended `suppressed` with reason `limit`. Daily offer alerts make this common for organisers who save places. Suggested fix: hold saved-place alerts on Thursday for people the nudge will reach, or let `thursday_plan` take priority over them. Add a test.
5. [minor] services/notify/src/producers/rules.ts:10-11 — the 12:00 to 18:00 window is fixed in code, but the job's time comes from app_config `notify.schedule.thursday_at`. Moving that setting outside the window (for example 18:30) silently stops the nudge, with no error and no test. Suggested fix: derive the window from `cfg.schedule.thursdayAt`, or reject a setting outside it.
6. [minor] services/notify/src/producers/saved-place.ts:39, thursday-nudge.ts:35 — one city clock (`env.tz`, Nairobi by default) applies to everyone. The per-place "day" and the Thursday window are Nairobi's even for Crews and people in other cities (`crews.city_id` exists). That is fine for the launch city, but not for the "built worldwide" goal. Suggested fix: group by the city's time zone, or note it as a known limit in the plan.
7. [minor] services/notify/src/producers/saved-place.ts:94-98 — the cap is keyed to the day the alert is queued, not the day it is delivered. Say an alert is queued at 23:30 and held until 09:00, and the next day's 11:00 run picks the same place. That gives a second row for the same place on the same delivery day. Probe: only the per-type limit (`favourite_place_event`, 1 a day) suppressed it. If the second item is an offer (`deal_alert`, 2 a week) and `alert_push_per_day` is above 1, both go out. Suggested fix: count the previous day's rows that are still queued as taken.
8. [low] .handover/plalerts-al.md:2 — the hand-over names the vendor's model ID. CLAUDE.md rule 8 and decision 146 keep vendor names out of the repo. Suggested fix: write "Opus, medium".
Tests: pass
Verdict: fix needed

Notes (not findings)
- Round 1 was earned. The brief's Done-when has a test per edge case. The builder pasted the package tests (159), typecheck, lint of its files and the database tests of its part. Its self-check and known limits are there. The missing wiring (finding 1) is listed as a known limit.
- Checks I ran on oracle/plalerts at 24fe306, in a cloud container with a local Supabase stack bound to 127.0.0.1:
  - `pnpm install --frozen-lockfile`: pass
  - `pnpm --filter ./services/notify typecheck`: pass
  - `pnpm --filter ./services/notify test`: 6 files, 159 tests passed
  - `pnpm --filter ./services/notify lint` (the whole package): pass
  - all five database test files (`vitest.db.config.ts`, on a copy of the migrated database): 5 files, 67 tests passed
  - 6 probe tests of my own, removed afterwards: they confirmed findings 2, 3, 4 and 7
- Done-when:
  - The Thursday nudge fires once a week, only for Crews with no weekend plan: holds in the producer and is tested. Not live (finding 1).
  - Saved-place alerts are capped per person per place per day: holds and is tested. The unique index on (user_id, dedupe_key) also blocks a duplicate from two runs at once.
  - Opted-out people and quiet hours get nothing: holds and is tested, except offers (finding 2).
- Rules: no secrets, no real personal data (fixtures use made-up names), no hard-coded paths, no main changes, no workflow changes, commit authors are correct. Not high-risk work, so there is no attack count.
