# Hand-over: pdswp, review round 1

Status: finished
Model: Opus 5.5, effort: high
Branch: claude/pdswp-rev1-a1-x4mwqt (from origin/oracle/pdswp at 635d53eb)
Report: .review/pdswp-r1.md

## Result

Findings 6: 0 blockers, 2 majors, 2 minors, 2 lows. Verdict: fix needed.

- Major 1: the All the Places "use" verdict. Its own code sends some spiders through paid Zyte proxies, has a stealth-browser mode that ignores robots.txt, and has a Turnstile challenge mode. The note's own Kenya list includes Goodlife Pharmacy (`requires_proxy = True`) and Rubis, which uses a mobile-app API with a hard-coded client ID (390 records). CC0 does not clear the brands' rights. Fix: allow-list spiders one by one, or make the source Nilay's decision.
- Major 2: GDELT needs a citation and a link for any use, not only for redistribution as the note and row pdgdl say.
- Minor: GDELT name and quote fields other than "persons"; MIT and BSD-3 notice duties are missing for holidays and name-suggestion-index.
- Low: the Kenya spider yield is not given; account handles remain in Table B.

## The five "use" rows

- A1 All the Places: different (licence and host match; the collection-method claim does not hold)
- A2 openfootball: matching
- A3 holidays: matching (notice duty missing)
- A4 name-suggestion-index: matching (notice duty missing)
- A5 GDELT: different (credit duty is wrong; host, robots.txt and commercial use match)

## Tests

No test file or code changed. `git diff --stat 9c124f40...origin/oracle/pdswp` shows only the note and the build hand-over, and `git diff --check` is clean. Tests: pass.

## Notes

- Round 1 was earned: the build hand-over has tests run (none), a self-check and known limits.
- The GitHub REST API is closed to other repositories in this session. All the Places code was read from raw.githubusercontent.com instead. One code-search count was not used in the report.
- Report only; nothing was fixed.

## Founder said

Nothing.
