# Review: pex18, round 1 (draft, tests not yet run)

Round: 1
Findings: 6
Blockers: 0
Majors: 1
1. [major] services/discovery/src/discovery/adapters/partner.py:246 A settings `feed` may be an absolute path or climb out with `..`; the file is read and its rows become listings. Resolve the path and refuse it unless it stays inside the settings file's folder (or the data dir).
2. [minor] .handover/pex18-build.md (Known limits) The credit does reach the store: `event_sources.evidence` and `candidates.evidence.where` keep `"credit": "via <partner>"`. The hand-over says it does not. Fix the note; add a real `SourceLink.credit` in the follow-up row.
3. [minor] services/discovery/src/discovery/normalise.py:225 A partner's `organiser` skips the withhold rule. Gate it before go-live.
4. [minor] services/discovery/src/discovery/adapters/partner.py:298 An all-day row with a date and no end is dropped on its own day.
5. [minor] services/discovery/src/discovery/adapters/partner.py:459 The iCal path lets duplicate UIDs through; JSON and CSV refuse them.
6. [low] services/discovery/src/discovery/adapters/partner.py:180 `lat`/`lng` accept "nan" and "inf".
Tests: not yet run
Verdict: fix needed (draft)
