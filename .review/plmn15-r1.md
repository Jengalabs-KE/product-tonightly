# Review: plmn15, round 1

Reviewer: a fresh session (opus, effort high). It did not write this change.
Diff reviewed: `git diff origin/main...origin/oracle/plmn15` (base b93662a6, tip 1f258fd): one line in
`services/discovery/README.md` and the hand-over `.handover/plmn15-fix1.md`.

Round: 1
Findings: 3
Blockers: 0
Majors: 0
1. [minor] services/discovery/README.md:237 The new ending is true, but the sentence before it in the same line now contradicts it. It says `provider_from_env` "gives none without `DISCOVERY_MODEL_API_KEY`, none while zero spend is on". In the code (`extract.py:172-173`), a `[reader.local]` endpoint returns the reader on our own server with no key and with zero spend on. This was already on main and the fix brief did not name it, but the two sentences now disagree side by side. Suggested fix: add "unless the city file sets a `[reader.local]` endpoint (next point)" after "none while zero spend is on".
2. [minor] .handover/plmn15-fix1.md:9 The hand-over says finding 1 is "still true". It is not: main already fixed the research file. `knowledge/research/2026-12-explore-source-facts.md` line 11 reads a missing or empty robots.txt as "no rules" (verdict "ask the founder", not "no"). Rows 14, 15 and 20 say the same. Rows 4 and 7 are now "not checked from here" (a certificate error and a time-out), not a stop at a redirect. Line 5 says "redirects followed". The builder was right that `fetch.py` needs no change, but sending the finding on to another part would repeat work that is already done. Suggested fix: mark finding 1 as already fixed on main and close it.
3. [minor] scripts/render-icons.mjs:28 Finding 3 is still open, and the builder's facts miss the worst effect. Running the script as its usage line says rewrites 7 committed files in `apps/mobile/assets/`. I rendered a copy into a scratch folder, not over the tree. Five files match the committed ones to within edge smoothing, and favicon.png differs slightly (127 of 2,304 pixels). `splash-icon.png` changes from a 512 px white mark to a 480 px Cobalt mark (`plansy-mark.svg`). On the Cobalt light splash (`#2457F5`) that mark has a contrast of 1.26:1, against 5.59:1 for the committed white mark, so it is almost invisible. `brand-assets.test.ts:69` would fail on the size (it expects 512). Nothing checks the colour, so a re-run with only the size fixed would pass the tests and ship a blank-looking splash. The script never writes `adaptive-icon.png`, the file `app.json` uses on Android, so the Android icon is not touched, and the `-foreground`/`-background` layers it writes are not used. How large the risk is: no build runs the script, and the size test catches a plain re-run, so harm needs a person to re-run it and "fix" the test. It was already on main and the hand-over named it as left. Suggested fix, in a part that may touch the script: render the light splash from `plansy-mark-mono-white.svg` at 512 px; either write `adaptive-icon.png` or point `app.json` at the two layers; and add a test that the light splash mark is light.

The three fix-brief findings:
- Finding 1 (robots.txt): already fixed on main in the research file; no change belongs in `fetch.py`. `fetch.py:445-448` treats a 404 as "allow all" (`parse([])`). An empty 200 parses to no rules, which also allows all. Redirects are followed for up to 5 hops, with the opt-out, held-host, private-host and login checks on each hop. A redirect to an HTML page, a challenge page or a 5xx answer is read as "fetch nothing". That is stricter than the standard, not looser. See finding 2 above.
- Finding 2 (README): fixed, and true in the code. With zero spend on, `schedule.py:262` drops every provider except one that `is_free_own_server` accepts: zero-cost, own-server, and an endpoint that passes the host rule (this machine or `own_hosts`, never a known paid host). Main's new `night_batch.py` (after the base) uses the same rule. Line 32 of the README agrees. Only the sentence in finding 1 above disagrees.
- Finding 3 (render script): not done, which was right given the cut-off text. The risk is real and moderate. See finding 3 above.

Other checks:
- Round earned: the fix brief has a "Done when"; the hand-over has a self-check and known limits. No tests for a documentation-only line is not a gap.
- Nothing extra: only the README line and the hand-over changed. No secrets, personal data or hard-coded paths. No AI vendor name.

Tests run (diff-only, `timeout 900`, after `uv sync` in `services/discovery`):
`uv run python -m pytest tests/test_extract_local.py tests/test_schedule.py tests/test_b26lite.py -q`. These cover
`provider_from_env`, the local reader, zero spend and the schedule. Result: 129 passed, 0 failed, 19 not run (each
needs `DISCOVERY_TEST_DATABASE_URL`; there is no database here, so the batched server database gate covers them).
The full suite was not run. `brand-assets.test.ts` was not run, because the diff does not touch it. The finding 3
facts come from reading it and from a render copied into a scratch folder.

Tests: pass
Verdict: minors only
