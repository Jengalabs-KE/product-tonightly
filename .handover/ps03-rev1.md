# Hand-over: ps03, review round 1

Status: finished
Model: opus, effort: high
Branch: claude/ps03-rev1-a1-pt5i2h (from origin/oracle/ps03 at 7d290e9)
Report: .review/ps03-r1.md. Verdict: fix needed. 23 findings: 0 blockers, 9 majors, 12 minors, 2 lows.

## Round 1 earned (decision 144 (6))

All present. The build brief's "Done when" lines each have a test (copied into this review brief). The build
hand-over `.handover/ps03-build.md` pastes the output of both checks (diff names and the eight `## ` headings).
It has a self-check line per "Done when" item and a "Known limits" list. No major for a missing item.

## Tests run

- `git diff --name-only cee1baed...origin/oracle/ps03`: pass (only `.handover/ps03-build.md` and
  `plan/20-own-data-import-route.md`).
- `git show origin/oracle/ps03:plan/20-own-data-import-route.md | grep -n "^## "`: pass (eight sections, lines 10 to 619).
- No code changed, so no suite, lint, typecheck or GitHub Actions run (repo rule 11).

## One line per "Look for" point

1. Rules met? Mostly. Broken: "social output is trend counts only" and "handles dropped" (finding 6). Personal
   data can come in through free text and links (7). A paused source still shows its events (1). Copies of
   events are left after a takedown (4). Founder-only switch-on can be got round on the command line (9). Nothing
   extra found beyond small new rules (23).
2. Checked against code, using the latest definitions: `public.sources` checks (b08_03:7-25), `licence_rank`
   (b08_03:40), `review_text_on` (latest b27_01:494), `purge_source` (only b08_09:181), `b27_needs_hiding`,
   `b27_source_switched` and the purge hooks (b27_01), `admin_source_update` and `admin_source_purge` (b21_01),
   `admin_takedown_targets` and `admin_takedown_act` (latest pex_01:776, :847), `record_buzz` (b46_01),
   `refresh_buzz` (latest b46_03:32), `trending_inputs` (latest pltrend_03:17), `purge_discovery_source`
   (b08_12:198), and the discovery writer and re-checks. Mechanisms that do not behave as cited: own `'*'` trend
   rows give 0 voices in `refresh_buzz` (5); the API skips the row policies S6 and S7 rely on (8); "the discovery
   store's own matching" is not in the store (3); `clean.website` does not drop social profiles (7). Cited line
   numbers were otherwise right.
3. Attacks on paper: free text (event title, address, URL query strings, review names) gets through (7); trend
   tags have no free-text field, which is fine. Re-import under another hash or label works for excerpts (13) and
   for a platform relabelled `web` (14). Doors other than the importer are not blocked (15). A removed venue can
   come back as a new place (16). Copies not covered: events and discovery items (4), process logs (12), refused
   inbox files (11). Search on a market switch is not refreshed at once (17). Warehouse, buzz, trending, caches
   and backups are covered. A better source losing: events only (3). A paused source still showing: events (1),
   and API ratings and excerpts if built as written (8).
4. Can a builder build 2.9 without guessing? Not yet. I read the event publish path the builder skipped
   (services/discovery writer.py, dedupe.py, freshness.py). It shows three gaps: re-checks fetch own event links
   (2), there is no event precedence (3), and events do not hide on pause (1). The trend import is wrong (5).
   S4 and the CLI do not say how the actor is set (9). The drill's "through the console" has no console action
   behind it (10). The B09 changes for S6 and S12 are missing (8, 18). The 45 tests are one per stated rule, but
   the rules above have none.
5. Choices C1 to C9: C1, C2, C4 and C6 to C9 are Nilay's. C3 and C5 are already decided by the rules (21). C4's
   threshold is unclear (20). The risks in section 8 are stated plainly. Missing from them: names inside free
   text, and refused files left on the server.

## Founder said

(nothing)

## What changed because of the founder

Nothing. He typed nothing in this session.
