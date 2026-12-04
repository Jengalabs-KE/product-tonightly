# plmn15-rev1 hand-over

Status: finished

Model: opus, effort: high. A fresh review session; it did not write the change.

## What I did
- Started from the tip of `oracle/plmn15` (1f258fd), pushed an early test, then reviewed
  `git diff origin/main...origin/oracle/plmn15`: one line in `services/discovery/README.md` and `.handover/plmn15-fix1.md`.
- Wrote `.review/plmn15-r1.md`: Round 1, 3 findings, 0 blockers, 0 majors, Tests: pass, Verdict: minors only.

## The three fix-brief findings
- Finding 1 (robots.txt in the research file): already fixed on main. Line 11 of
  `knowledge/research/2026-12-explore-source-facts.md` reads a missing or empty robots.txt as "no rules". Rows 14, 15
  and 20 have the verdict "ask the founder". Rows 4 and 7 are "not checked from here" (a certificate error and a
  time-out), not a stop at a redirect. `fetch.py` is right and needs no change. The builder's "still true" was wrong
  (report finding 2).
- Finding 2 (README zero spend): fixed, and true in the code (`schedule.py:262`, `is_free_own_server`). The sentence
  before it in the same line still says `provider_from_env` gives none while zero spend is on, which a
  `[reader.local]` endpoint disproves (report finding 1, minor).
- Finding 3 (render script): still open. Running `node scripts/render-icons.mjs` would replace the committed 512 px
  white splash mark with a 480 px Cobalt mark. On the Cobalt splash that mark has 1.26:1 contrast, so it is almost
  invisible, and `brand-assets.test.ts:69` would fail on the size. Nothing tests the colour. The script never writes
  `adaptive-icon.png` (the Android icon app.json uses). I checked this with a copy rendered into a scratch folder,
  not over the tree. The risk is moderate: no build runs the script, and the size test catches a plain re-run
  (report finding 3, minor).

## Files changed
- .review/plmn15-r1.md
- .handover/plmn15-rev1.md

## Tests run
`uv sync`, then `timeout 900 uv run python -m pytest tests/test_extract_local.py tests/test_schedule.py tests/test_b26lite.py -q`
in `services/discovery`: 129 passed, 0 failed, 19 not run (each needs a database; none here).

## Known limits
- The tests that need a database were not run. They go to the batched server database gate.
- `brand-assets.test.ts` was not run. I did not run the render script over the tree.

## Founder said
(nothing)
