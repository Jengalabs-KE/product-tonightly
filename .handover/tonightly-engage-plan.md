# Hand-over: tonightly-engage, part plan

Status: done

## What I did

- Read the brief, the Explore plan (`plan/EXPLORE-AND-TILLY-PLAN-2026-12-03.md`), `docs/product/13-metrics.md`, the retention part of `docs/product/18`, and the code that exists: the collectors (`services/discovery`: adapters, `fetch.py`, `schedule.py`, `monitor.py`, the Nairobi config), the alert rules (`services/notify`: catalogue, policy, producers, templates), the tracking plan (`packages/analytics`), the warehouse measures, the scenario fixtures and the test folders.
- Wrote `plan/EXPLORE-ENGAGEMENT-2026-12-03.md`: (1) the collector coverage table, 12 gaps and the daily timetable at zero cost; (2) 10 golden journeys, each with screens, Tilly tool calls, data and its test; (3) the habit loop, alert rules, the never list, measures with targets, 8 experiments; (4) 54 queue rows in the Explore plan's columns; (5) 10 decisions; (6) risks.
- Built no code. Ran no installs, servers or Docker. Bought nothing, created no account, sent nothing.
- As the brief says, only the plan file and this note are committed. `STATUS.md` and `TRACKER.md` are not changed; row `pex144` brings them in line.

## New row ids

- Wave 7, collectors complete and healthy (13): pex90, pex91, pex92, pex93, pex94, pex95, pex96, pex97, pex98, pex99, pex100, pex101, pex102
- Wave 8, glue (10): pex105, pex106, pex107, pex108, pex109, pex110, pex111, pex112, pex113, pex114
- Wave 9, golden journey tests (13): pex115 (harness), pex116 to pex125 (J1 to J10), pex126, pex127
- Wave 10, habit loop, measures, experiments (15): pex130 to pex144
- Wave 11, held (3): pex150, pex151, pex152
- Can start today: pex96 and pex130. Everything else waits for rows of the Explore plan (named in each After cell).

## Decisions for Nilay (D12 to D21, following the Explore plan's D1 to D11)

- D12 Weekly cap on alerts we start: 3 a week in the first 8 weeks of the beta (built limit is 5). Recommended: yes.
- D13 Friends' activity: a Sunday card in the app only, no push. Recommended.
- D14 Alerts for new events that fit saved tastes: build now, off; on at the beta with consent, one a week. Recommended.
- D15 "Tell me when one shows up" watches: build now. Recommended.
- D16 Read feeds by day every 3 hours (feeds only; pages stay nightly). Recommended: yes; "live within 6 hours" needs it.
- D17 Experiments in a small beta: one at a time, two weeks each, read as a direction. Recommended.
- D18 First targets: D1 25%, plans per weekly active user 0.5, share rate 70%, Ask to plan 15%, Explore sessions ending in an action 35%, Ask to shared plan under 3 minutes. Recommended: accept, reset after 8 weeks.
- D19 Automatic quietening: pause an alert type 28 days after 3 unopened; stop win-back after 2. Recommended: yes.
- D20 Who is the curator who owns the morning desk page: Nilay (about 10 minutes a morning) until the beta, then a named part-time person. Recommended.
- D21 Where the queue goes: copy pex90 to pex152 behind the Explore plan's rows, and pull pex134, pex135 and pex142 ahead of the beta. Recommended: both.

## Things the next person should know

- Found in the code: nothing is read more than once a night (cadences are nightly, weekly, monthly), so the "under 6 hours to live" target cannot be met today. Row pex92.
- Found: Overture, OpenStreetMap and Wikidata loads have no timetable or run record. Row pex94.
- Found: only `luma:nairobi` is switched on with an address in the city config.
- Found: only the ticketing reader can start from a sitemap. Row pex93.
- Found: the warehouse has no D1, plans per active user or share rate; alert type names differ between the tracking plan and the alert catalogue. Rows pex132, pex133.
- Found: the Thursday ideas come from the older feed code, not the one Explore request. Row pex111.
- Not verified, so written as "check and fill" in the rows: whether a plan made from an Ask already carries the budget and head count (pex108), and the exact file names inside `apps/api/src/modules/plans/` and `pitches/`.
- Targets marked [E] are first guesses.
