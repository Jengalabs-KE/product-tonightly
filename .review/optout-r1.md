# Review: optout, round 1 (draft, still running)

Round: 1
Findings: 2
Blockers: 0
Majors: 2
1. [major] services/discovery/src/discovery/optout.py:119 and apps/api/src/modules/ask/runtime.ts:113 `main` now holds a second, different opt-out rule (5741e256d, pvai) in these same two functions: `optout_form`/`_covers` in Python and `services/agents/src/live/opt-out.ts`. The branch does not merge (two conflicts). Main's rule reads percent escapes, punycode hosts, `\`, `//`, `/../`, a closing `*` and `*.host`; the branch's rule reads `m.`. Taking either side of the conflict makes opt-outs weaker than one of the two. Suggested fix: merge `main`, and make one rule that does both, in Python, SQL and the shared example list.
2. [major] services/discovery/src/discovery/optout_link.py:89 (`_handle`) and supabase/migrations/20261223130000_optout_p1_01_link_rule.sql:69 (`optout_key_handle`) A handle opt-out typed as a link takes the first part of the path as the account name, whatever it is. `facebook.com/profile.php?id=1000001` becomes the handle `profile.php`, and then stops every venue whose link is any `facebook.com/profile.php?id=...`. The same for `facebook.com/p/...`, `/people/...`, `/pages/...` and `instagram.com/p/...`. Before, only the same link was stopped. Run and confirmed in every importer, collections, editorial, TikTok counts and the nightly check. Suggested fix: treat these path words as no account name, and compare such a link by the url rule.
Tests: not finished
Verdict: fix needed
