# Hand-over: plg3n2b, review round 2

Status: finished

Model: opus, effort: high. A fresh reviewer session: it did not build, fix or do round 1.

Branch: claude/plg3n2b-rev2-a1-w45xly, started from oracle/plg3n2b (edc23ff9). The only files committed are `.review/plg3n2b-r2.md` and this hand-over.

## Result

`.review/plg3n2b-r2.md`: 7 findings, 0 blockers, 3 majors, 4 minors. `Tests: fail`, `Verdict: fix needed`.

Round 1, one by one:
- Blocker 1 (votes never queued the check): fixed, with tests that fail without the fix.
- Major 2 (database tests not run): fixed; I re-ran them and got the same counts.
- Major 3 (Simple mode prompt after the first tap): fixed for invited friends, with a test. Two new majors come from this fix: setting the head count through `updatePlan` queues no check, and the wait also blocks K5's two-hour clause.
- Major 4 (up to three lock prompts): fixed, with a test; concurrent votes and worker passes still give one prompt.
- Major 5 (new places): partly fixed. In real use (the worker polls every second) three places added one after another give two notices, not one. The fixer's test hides this because it runs the worker only once, after all three places.

The `plan-rules.test.ts` failure the fix hand-over reports: reproduced. It is a race between test files over the shared job queue, made more likely by this fix (minor 7), not wrong product logic.

## For the next fixer

- Findings 1 to 3 each have a failing test through the routes. The scratch file is not committed; the attacks are described in the report (A, B and C there).
- Nilay's open call stands: whether K5's "more than half" may fire in Simple mode before a head count is set. Finding 3 is only about the two-hour clause, which is not a head-count question.

## Tests

Local Postgres 16 (port 54422), PostGIS 3.4, pgvector 0.8.0 from source, stand-in managed schemas, 59 migrations. Set-up kept outside the repo. Commands and counts are in the report. About 4 of the 15 test minutes used.

## Founder said

(nothing)
