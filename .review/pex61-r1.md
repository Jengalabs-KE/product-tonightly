Round: 1
Findings: 3
Blockers: 0
Majors: 1

Reviewed: `git diff 7eff3f8a...a8fd4181` (tip of oracle/pex61 at a8fd4181), against the build brief and plan row pex61.

Earned check (decision 144 (6)): passed. The build brief has a "Done when" list with a test per edge case; the
hand-over pastes the count lines of both required commands ("Ran 83 tests" / "OK (skipped=6)"; "OK: 8 data files
checked, 0 problem(s)") and a line-by-line self-check. No lint was asked for, and the repo has no Python linter set up.

Goal: met. On the made-up sample the tool prints all three measures with the values worked by hand (75.0%, median
10.0 h, 40.0 per 100). Empty list, nothing matched and missing times print "not measurable"; broken rows are named by
file and line and stop the scorecard. Standard library only, no database or network. Only the six listed files
changed. No personal data (invented names, example.com links), no hard-coded paths, no workflow change.

1. [major] ops/tools/coverage.py:209-215 and :348-349 (README "For matched items your list decides") A venue written
   differently in the list and the hub makes a correct hub item count as wrong, and the checker cannot clear it.
   `same_venue` treats a one-word name as a different place from any longer name that contains it: "Alchemist" vs
   "Alchemist Bar", "Mercury" vs "Mercury Lounge", "KICC" vs "Kenyatta International Convention Centre" all give
   False (probed). A matched item then gets "venue ... list has ..." and counts in wrong items per 100; setting
   `check` to `ok` is refused by design ("the list decides"), so the headline number stays inflated. If the hub
   title also has extra words or no start time, the pair does not match at all: the event shows as missed and the hub
   item as not judged (probed: share covered 0.0 for the same event). Short, one-word venue names are common in
   Nairobi, so this hits a normal real weekend, and the only way out is to rewrite the true list to the hub's spelling,
   which step 2 of the README warns against. Suggested fix: let `check = ok` (or a `true_id` set by the person)
   clear a venue-only difference, or add an optional venue column on the hub row that says "same place"; and treat a
   one-word name as the same venue when it is the first word of the longer one. Add a test for each.
2. [minor] ops/tools/coverage.py:336-338 An event whose `live_at` is before `announced_at` is left out of hours, so
   the fastest events drop out and the median is pushed up. Probe: three events live after -1 h, -0.5 h and +48 h give
   a median of 48.0 h, measured on 1 of 3. The hub can only show what was already public, so "live first" means the
   collector's `announced_at` was late, and the true gap is near 0. It is named under "Notes", but the headline still
   reads as slow. Suggested fix: count these as 0 hours (and keep the note), or print the headline as not reliable when
   any are left out; say which in the README.
3. [low] ops/tools/tests/test_coverage.py:20 The tool's module name `coverage` is the same as the common Python
   coverage package; running these tests under it makes `import coverage as cov` pick up the package (the builder named
   this as a known limit). Suggested fix: rename to `coverage_card.py` (or similar) while nothing else depends on it.

Not findings, for Nilay: README step 4 bans Google, Instagram, Facebook, TikTok and X pages for hand collection, a
stricter reading than the plan rule (which is about fetching); the builder flagged it for a decision. `ops/README.md`
is not updated (a wiring file outside this part); the exact lines are in the build hand-over under "What is left".

Tests run (on a8fd4181, through the heavy gate):
- `python3 -m unittest discover -s ops/tools/tests -p test_coverage.py`: "Ran 30 tests in 0.081s" / "OK"
- `python3 -m unittest discover -s ops/tools/tests`: "Ran 83 tests in 0.189s" / "OK (skipped=6)" (the 6 skips are
  the older test_collections_load.py, which needs a local Postgres program)
- `python3 ops/tools/opscheck.py validate`: "OK: 8 data files checked, 0 problem(s)"
- Not run: `pnpm install` and `pnpm --filter <package> typecheck`. The diff changes no workspace package (only
  Python and Markdown under `ops/`), so there is nothing to typecheck.
- Extra probes (made-up rows, scratch script outside the repo) for findings 1 and 2, timestamp forms (`+00`, `Z`,
  `+0300`, fractions: all read correctly), duplicates of a cancelled event, and a forced `true_id` beside a free match.
Tests: pass
Verdict: fix needed
