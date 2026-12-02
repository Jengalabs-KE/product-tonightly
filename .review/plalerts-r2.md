Round: 2
Findings: 5
Blockers: 0
Majors: 1
1. [major] services/notify/src/jobs.ts:53-63 — the fix makes `notify.alerts` run `produceSavedPlaceAlerts` in place of `produceAlerts`, and with it drops `produceFavouritePlaceEvents`'s second source: places the person often visits (2 or more visits in 90 days, personalisation on, `via: "visits"`). docs/product/18 line 90 promises "A saved or often-visited place gets a new verified event", and main sends it (templates.ts:181 even has the lock-screen wording for it). Probe on the real tables: a person with two visits and no save got a `favourite_place_event` (`via: visits`) from main's path, and nothing from the job as wired now. So people who go to a place often but never saved it lose these alerts, with no note in the hand-over. Suggested fix: add the often-visited places as candidates in `produceSavedPlaceAlerts` (same visits and personalisation rules as src/producers.ts:226-235, `via: "visits"` in the payload so the place name stays off the lock screen), under the same one-per-place-per-day cap. Add a database test through `notify.alerts`: a visited, unsaved place with a new event gives one alert, with `via: "visits"`.
2. [minor] services/notify/src/dry-run.ts:93-94 — the week preview (`dryRunWeek`, and the API and script on it) still runs the old `produceAlerts` and `produceThursdayIdeas`. Since the fix, the preview no longer matches the live jobs: it shows the Thursday message to every Crew member, no organiser rule, no offers and no per-place cap. The fixer listed this as a known limit. Suggested fix: have the dry run call the same producers as jobs.ts (one shared list for both), and add a dry-run test for an organiser and a non-organiser.
3. [minor] services/notify/src/producers/saved-place.ts:121 with src/policy.ts:155 — the event switch is checked for offers only when the offer is queued. At send time the policy reads only the `deal_alert` row. Probe: the person's own quiet hours (10:00-14:00) held an 11:00 offer; they switched "New events at places you like" off at 12:00; the offer was still sent at 14:00. Narrow (needs a hold), but it is the same switch round 1's finding 2 was about. Suggested fix: at send time also apply the `favourite_place_event` row to a `deal_alert` with `via: "saves"` (or give `deal_alert` its own visible switch by removing `later`). Add a test.
4. [low] services/notify/src/jobs.ts:59 — the job reports offers queued by the saved-place producer under `favourite_place_event`, so the job's counts mislabel them. Suggested fix: report `saved_place` (or events and offers apart).
5. [low] .handover/plalerts-fix1b.md:9-10 — the lint line has no output ("no errors reported if nothing shown after this line"), and the database tests, including round 1 finding 2's new test, were not run. I ran both (below): they pass. Suggested fix: paste the command and its result, and run the database tests where Docker is.
Tests: pass
Verdict: fix needed

Notes (not findings)
- Round 1 findings, checked against the fix diff (5208220..e0af048):
  - Major 1 (producers not wired): fixed. jobs.ts calls `produceThursdayNudge` and `produceSavedPlaceAlerts`; src/index.ts exports `./producers/index`. Test: test/jobs-wiring.test.ts (mocked producers; fails if an old producer runs). This fix caused new finding 1.
  - Major 2 (offers ignore the event switch): fixed at queue time. Test: test/db/al-producers.test.ts "event alerts switched off means no offer alert either" (passes; I ran it). The send-time gap is new finding 3.
  - Round 1 minors 3-7 and low 8 are not fixed; by decision 144 they go to OPEN-ITEMS.md and are not listed again here.
- Checks I ran on oracle/plalerts at e0af048 (this folder), on jenga-cloud, heavy commands through the gate:
  - `pnpm install --frozen-lockfile`: pass (the ignored-builds note is expected)
  - `pnpm --filter ./services/notify typecheck`: pass (exit 0)
  - `pnpm --filter ./services/notify test`: 7 files, 162 tests passed
  - `pnpm --filter ./services/notify lint` (`eslint .`, whole package): pass (exit 0)
  - all database tests (`npx vitest run --config vitest.db.config.ts`, own database `tonightly_b24_rev2`, dropped afterwards): 5 files, 68 tests passed
  - 2 probe tests of my own (removed afterwards): they confirmed findings 1 and 3
- Done-when: the Thursday nudge fires once a week only for Crews with no weekend plan (tested, now live through the job); saved-place alerts are capped per person per place per day (tested, now live); opted-out people and quiet hours get nothing (tested; finding 3 is a narrow send-time edge).
- Rules: no secrets, no real personal data (made-up names in tests), no hard-coded paths, no main changes, no workflow changes, no AI credit in the fix commits.
- Why finding 1 is a major: it is a real, common case (regulars who do not save) that main handles and this branch now gets wrong, and the spec names it.
- Not high-risk work, so there is no attack count. This is round 2 of a normal build (the cap): the major goes to one targeted check (`.review/plalerts-c1.md`). No blocker, so Nilay need not be told under decision 144.
