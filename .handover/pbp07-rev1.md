# Hand-over: pbp07, review round 1

Status: finished
Model: opus. Effort: high.
Branch: claude/pbp07-rev1-a1-rbgfrx (based on origin/oracle/pbp07, f952d40)

What I did: reviewed `git diff origin/main...origin/oracle/pbp07` (the word list, README, check.py, test and builder hand-over) against doc 21 and the plan row. Report: `.review/pbp07-r1.md`.

Result: 17 findings, 0 blockers, 6 majors. Verdict: fix needed.
- Majors: Sheng negation list has non-negators ("hakuna noma" = "no problem", "ni mbaya", "wacha", "wapi", "ata", "ya kupotea"); the README negation rule flips six "for" phrases that contain negators; "mahali ya madem na manzi" (gendered, wrong tag); DJ and sound-system phrases counted as live music; "band drowned out the chat" in the wrong direction; "bei ni mbaya kidogo tu" in the wrong direction.
- Minors: check.py lets the same phrase be for and against, spacing variants, cross-language padding and non-Kenyan phone or handle shapes through; tests cover only two failing rules; README gaps on "too", double negation, Swahili verb negation and longest match; doubtful Swahili and Sheng; broad or wrong-tag phrases; weak intensifier list.

Tests run (each under `timeout 900`):
- `python3 ops/goodfor/check.py`: `OK: 0 problem(s)`
- `python3 -m pytest ops/tools/tests/test_goodfor_check.py -q`: `4 passed in 0.03s`
- `python3 ops/tools/opscheck.py validate`: `OK: 10 data files checked, 0 problem(s)`
- Database tests: none apply.
- My own count and probes (a script in the scratchpad, not committed): every tag has 28 or more "for" and 13 or more "against"; the probe results are in findings 7 to 9 of the report.

Known limits: I am not a native Swahili or Sheng speaker; findings 1, 6, 13 and 15 rest on common usage, and a native speaker should confirm them. The builder's own brief was not in the repo, so its test-per-edge-case list could not be checked.

## Founder said

(nothing)
