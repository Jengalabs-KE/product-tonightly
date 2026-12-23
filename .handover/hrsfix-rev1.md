# hrsfix-rev1: hand-over

Status: finished

Run: hrsfix-rev1-a1
Model: Opus 5.6 (claude-opus-5-6), effort high
Branch: oracle/hrsfix-rev1-a1 (reviewed oracle/hrsfix at 7d45c0a3b). Committed, not pushed.

## Founder said

(nothing)

## Result

Report: `.review/hrsfix-r1.md`. Verdict: fix needed. 5 findings: 0 blockers, 1 major, 3 minor, 1 low. Tests: pass.

- **Major:** a weekly read of a venue's page can now wipe opening times we already had, without asking a person. It
  happens when the page gains "closed" days and loses the same number of days with times. The old code held these reads.
  The fix is small: also hold a read when a known day would become not known.
- Both goals work: plain OpenStreetMap hours are read as every day, and an unread day shows "Not known" on web and phone.
- No other reader of stored hours fails on a `null` day.

## Tests

Ingest 26, venue crawl 113, web 24 and phone 23 passed. Not run: lint, typecheck, a screen walk, and the web and phone
tests on the old code.

## Clean-up

The private test database and the old-code checkout made for this review are removed. Probe scripts are in the run
folder, which is removed when the part ends.
