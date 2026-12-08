# Review: pdwkd (Wikidata venues), round 1

Draft: findings so far; tests and the class ID check not yet run.

Round: 1
Findings: 5
Blockers: 0
Majors: 0
1. [minor] services/ingest/tonightly_ingest/wikidata.py:173 robots.txt answers other than 200, 401, 403 and 5xx (404, 410, 429) count as "no robots.txt, no rules", so a robots.txt that fails to load with a 429 lets the query go out against today's `Disallow: /sparql`. This gate is the only thing between an unpaused source and a live query, and the source must be unpaused to load any `--input` reply at all. No test covers robots.txt failing to load. Fix: treat any answer but 200 (or a clean 404) as a refusal, 429 at least; add tests for 404, 429 and a network error.
2. [minor] supabase/migrations/20261209112000_pdwkd_wikidata_source.sql:21 `on conflict (key) do update set fills_gaps_only = true` leaves `paused` as it was. If a `wikidata` row already exists (added by hand, or by a parallel part such as pdgeo), the source does not ship paused. Fix: `do update set fills_gaps_only = true, paused = true`.
3. [minor] services/ingest/tonightly_ingest/wikidata.py:328 The phone pattern in `_address` drops ordinary Kenyan postal addresses: "P.O. Box 30000-00100" is 10 digits and a hyphen, which matches `\+?\d[\d\s-]{8,}\d`. Fix: do not count a `NNNNN-NNNNN` postcode as a phone; add a P.O. Box case to the test.
4. [minor] services/ingest/README.md:147 "never updated, re-linked or re-created, also under a new item ID" holds only when the new item is the matcher's twin: same name within 150 m, a near name within 60 m, or a near name within 200 m (review). A taken-down venue that comes back under a new item ID with its point moved more than 200 m, or with a changed name, is added as a new live place. Wikidata points are often coarse. Fix: say this limit in the README and the hand-over, or send any new item near a removed or held place with a similar name to review instead of adding it.
5. [minor] services/ingest/tonightly_ingest/refresh.py:303 Once the source is on (needed to load a saved reply), every `refresh` without `--wikidata-input` fetches live; while robots.txt refuses, Wikidata ends as `error` and the whole run exits 3 each month. The README (line 121) says switching the source on "does nothing live". Fix: say in the README that refresh fails until a robots-allowed way in exists, or report a robots refusal as a skip with a warning.
Tests: not run yet
Verdict: minors only
