Status: finished

# pui31 review, round 1

Model and effort: Sonnet 5.5, low (the brief asks for opus, high).
Report: `.review/pui31-r1.md`. 9 findings, 0 blockers, 1 major. Verdict: fix needed.

## What ran
- Read the diff `origin/main...origin/oracle/pui31` at 1c12ea6b, with spec 21, the UI plan and the build plan.
- `git diff --stat` and `git grep` for the tag keys, slugs and reason codes. No automated tests apply.
- Run on the Mac. No build, no tests, no database.
- The early "Status: started" push (step 0) was not done: the setup command was denied by a permission check.
  The report and this note were pushed together after the founder allowed it.

## Founder said
- 2026-12-04, about 15:38 EAT: "Yes, push it"
