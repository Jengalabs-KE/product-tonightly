# Hand-over: pt5a-rev1 (review of pt5a, round 1)

Status: finished

- Run: pt5a-rev1-a1
- Model: opus, effort high
- Reviewed: `oracle/pt5a` at a37bd8f88 against `origin/main` at d826d8c9c
- Report: `.review/pt5a-r1.md`

## Result

Fix needed: 1 major, 6 minors, 1 low, no blockers. Tests pass.

- **The major:** the "fewer than 5" rule can be got round. In some small weeks a reader can work out the exact number, for example that exactly 1 plan stopped. It happens at the size of the first test (4 plans), and in the builder's own example of 6 plans with 1 stopped.
- **Sound:** who can open the page and file, no personal data in them, the week edges, and the made-up week's answers written before the code. The branch merges with `main` without a conflict; the merged code was not run.

## For Nilay

- The fix will hide more: with very few plans in a week, the page will show little beyond "fewer than 5" or "held back".
- Finding 6 is a choice: show only weeks that have ended, or accept that watching an open week can show a small number.

## Founder said

Nothing.

## What I did

- Read the change, the builder's hand-over, and the plan, guest and booking code on `main`.
- Ran the targeted tests, type check and lint. Numbers are in the report.
- Changed no code. Commits are the report and this file. Nothing was pushed.
- My two test databases are dropped. Helper scripts are in the run folder and go with it.
