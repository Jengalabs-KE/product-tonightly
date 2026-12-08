# Hand-over: ps25 review, round 1

Status: finished
Model: opus, effort: high
Branch: claude/ps25-rev1-a1-qxo11s (from origin/oracle/ps25 at 71581361)
Report: .review/ps25-r1.md. 10 findings: 0 blockers, 4 majors, 5 minors, 1 low. Tests: fail. Verdict: fix needed.

## Was round 1 earned? (decision 144 (6)) Yes.
1. A "Done when" with a test for each edge case: yes. The build brief's seven lines are mapped in the build hand-over's self-check, each to a named test.
2. Test, typecheck and lint output of what the diff touches: the test count lines are pasted. Typecheck and lint are described ("all Done, no errors"), not pasted (finding 10, low).
3. A self-check and known limits: both are there.

## Each build "Done when" line
- An event that started one minute ago is not current; one starting in one minute is: holds (rules test; SQL test ps25_001 was written but not run).
- `listEvents`, search, feeds and Tilly all use the start-time rule, and an explicit range is honoured: holds in the API and SQL. But the web's own browse lists send a `from` 3 hours in the past (finding 2), `GET /trending` keeps started events (finding 1), pt26 would undo the search change on merge (finding 3), and Tilly's results get thin (finding 7).
- A Take or photo of 89 days is current and 91 is not; the place page list is unaffected: holds in `ranking.feed` and in the rules module. The place page list (takes/views.ts) is untouched. The Seen feed has no limit, but it is not mounted yet (finding 6).
- `areaId` narrows places, events and feeds; leaving it out changes nothing; another city's area gives nothing: holds, except that For You with a far-away area is near empty (finding 4), and an event with no place gets its area by different rules in different paths (finding 8).
- `GET /areas` returns the city's areas: holds. The route is public, anonymous callers may read areas and cities (b08_02:322-331), and the route-table test passes.
- Web and mobile place pages show "Checked <date>" or "Not checked yet", and a `lastSeen`-only date is never called a check: holds. Dates use Nairobi time and are tested across midnight. Two old mobile tests and two end-to-end specs now fail (finding 5).
- The method doc exists and matches the code's numbers: holds for 90 days and the start-time rule. The doc's line on events with no place does not match feeds and search (finding 8).

## Migration diff (against each function's source)
- `ranking.event_pool` against b25_03: one line changed, as the builder says.
- `ranking.feed` against pex31: the only changes are the Take age limit and the area. Consent, privacy, `security definer` and `search_path = ''` are unchanged.
- `ranking.search` against b25_02: only the event time window changed. The function header and its settings are the same.
- `create or replace` keeps the existing grants. The three new helpers have execute revoked from public, anon and authenticated.
- No newer definition on origin/main is overwritten: pex31 is main's newest `ranking.feed`.

## Other checks
- Time zones: dates turn over at Nairobi midnight and are tested on web, mobile and the API. An event with no end time is fine: the start-time rule never reads `ends_at`. A range with only `to` starts at now. That fits the rule, and a `to` in the past gives an empty list.
- Rules: no secrets, no real people's data, no workflow change, no `main` change. Branch names and commit text do not name the AI vendor.

## Tests run (targeted, each wrapped in timeout 900)
- api freshness: `Test Files  1 passed (1)` / `Tests  18 passed (18)`
- contracts ps25-area: `Test Files  1 passed (1)` / `Tests  6 passed (6)`
- ranking ps25-freshness-area: `Test Files  1 passed (1)` / `Tests  4 passed (4)`
- web place-checked: `Test Files  1 passed (1)` / `Tests  5 passed (5)`
- mobile place + explore screens + ui screens: `Test Files  2 failed | 2 passed (4)` / `Tests  2 failed | 69 passed (71)`. Both failures look for "Details checked 3 days ago" (finding 5).
- api coverage + route-table (TEST_DB_REUSE=1): `Test Files  2 passed (2)` / `Tests  13 passed (13)`
- Not run: every database test (ps25_001_freshness_test.sql, ps25-freshness-area.test.ts, ranking feeds.test.ts), because there is no database here. The end-to-end specs were not run either.
- Setup: `pnpm install --frozen-lockfile` exited 1 on ignored build scripts but linked everything. Workspace packages were built with `pnpm --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." run build` (exit 0).

## Founder said

(nothing)
