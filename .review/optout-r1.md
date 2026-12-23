# Review: optout, round 1 (draft, still running)

Round: 1
Findings: 1
Blockers: 0
Majors: 1
1. [major] services/discovery/src/discovery/optout.py:119 and apps/api/src/modules/ask/runtime.ts:113 `main` now holds a second, different opt-out rule (5741e256d, pvai) in these same two functions: `optout_form`/`_covers` in Python and `services/agents/src/live/opt-out.ts`. The branch does not merge (two conflicts). Main's rule reads percent escapes, punycode hosts, `\`, `//`, `/../`, a closing `*` and `*.host`; the branch's rule reads `m.`. Taking either side of the conflict makes opt-outs weaker than one of the two. Suggested fix: merge `main`, and make one rule that does both, in Python, SQL and the shared example list.
Tests: not run yet
Verdict: fix needed
