# pfjobs-rev2 hand-over

Status: finished
Model: Sonnet 5.6, effort high
Run: pfjobs-rev2-a1
Branch: oracle/pfjobs-rev2-a1

## Result

**Fix needed. The job units should not land yet.** 8 findings: 0 blockers, 1 major. Full report: `.review/pfjobs-r2.md`.

The major: if a night fails and the failing source is then switched off, the events job stays failed for good, never says RECOVERED, and sends no alert for any later failure. The fix is a few lines in `services/discovery/src/discovery/schedule.py` plus a test; the report has it, tried in a simulation.

The rest does not hold up landing. That includes round 1's open finding 11 and the rest of finding 8; fix both before installing.

## Done

- Checked only the fix for `.review/pfjobs-r1.md` (diff from `0b7ff0ca`). No code changed. Nothing installed, enabled or started.
- Tests: systemd 57 passed; jobs 103 passed; discovery passed except one test on an unchanged file, which passed on a rerun.
- Temporary: a private database (dropped), a virtualenv and uv in the run folder, one short-lived labelled container.

## Founder said

(nothing)
