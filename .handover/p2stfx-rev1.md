Status: finished
Model and effort I ran as: opus, high (Mac review lane)
What I did: Reviewed `git diff origin/main...origin/oracle/p2stfx` (branch 8378b2cd) against the brief, F1 to F6 and both images. Report: `.review/p2stfx-r1.md`: 6 findings, 0 blockers, 0 majors, verdict minors only.
Tests run and result: none. The Mac's load was 44, over the limit of 30 the review lane set for running tests. The review was done by reading the code. `test-staging.sh`, shellcheck, the dry run and `--build`: not run here.
Known limits: the image builds are judged from the diff and the builder's scratch-copy proof only. The real `--build` on the server is finding 3.
What is left or risky: finding 3 (run the real image build on the server before merge); findings 1 and 2 are minors for OPEN-ITEMS or a later fix.

## Founder said
nothing
