# Hand-over: pbp12 rev1 (review round 1)

Status: finished
Model and effort: opus, high
Branch: claude/pbp12-rev1-a1-yhuqzf (from oracle/pbp12 at 97b5629f)

## Result

Report: `.review/pbp12-r1.md`. Round 1 has 9 findings: 0 blockers, 4 majors, 4 minors and 1 low. Tests: pass. Verdict: fix needed.

The round was earned. The build hand-over maps each "Done when" line to a test, pastes the result lines and lists known limits.

The 4 majors:
1. JSX text with an HTML entity is never read. The web app writes `Don&apos;t`, and the `;` makes the whole chunk count as code. So `<p>Don&apos;t miss the party</p>` passes.
2. Countdowns filled in by a formatter (`Starts in ${minutesText(...)}`, `Closes in ${formatCountdown(...)}`, the `Countdown` badge) are not reported even as held, so the held list misses live ticking counts on main.
3. The daily drop streak ("Drop opened N days in a row") is not reported at all. The list has no "days in a row" row.
4. Swahili scarcity and countdown words catch only one word order. "Tiketi chache zimebaki" and "Dakika 10 zimebaki" pass.

The 25 banned and 24 held hits in the build hand-over match my scan exactly. The banned hits are real. The held list is not complete (majors 2 and 3).

## Tests run

Only the four the brief named: `pytest ops/tools/tests/test_copylint.py` (34 passed), `opscheck.py validate` (OK), `copylint.py words` (0 problems), and `copylint.py scan` (exit 1 as expected: 1309 files, 25 banned, 24 held, 0 waived). I also probed the tool with its own `scan` and `text` commands on strings I wrote in a scratch folder outside the repo. No GitHub Actions, no database.

## What is next

A fix round for the 4 majors. Majors 2 and 3 also need the real lines added as tests. The Swahili list still needs a native speaker's check before the open beta.

## Founder said

Nothing.
