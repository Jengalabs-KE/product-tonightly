# plmn12-rev1 hand-over

Status: finished
Model: opus, effort: high

## What I did
- Started from the tip of `oracle/plmn12` (6f4634c) and reviewed `git diff origin/main...origin/oracle/plmn12`: `bakeoff.test.ts` and `.handover/plmn12-fix1.md`.
- Report: `.review/plmn12-r1.md`. Round 1: 3 findings (1 minor, 2 low), 0 blockers, 0 majors. Tests: pass. Verdict: minors only.
- Ran the three tests the brief gives (vitest on the file, tsc, eslint on the file). All were clean.
- Ran throw-away probes (deleted, never committed) to check two things: whether a real run still passes a model that breaks every Take, and whether the new assertions fail when broken.

## Answers to the two fix findings
- Finding 1 (json_validity per suite): still open. The test change is sound and its new lines do fail when broken. But the harness pass rule (`harness.ts:346-353`) still takes one share. A full four-suite run passes a model that breaks all 10 Takes: `pass: true`, json_validity 824 of 834. The builder named this under Known limits, but "What I did" calls it fixed. A real fix needs a brief that allows `harness.ts`.
- Finding 2 (Google-owned hosts): the builder is right that it needs a founder decision or a file off the list. It is still true on `main`. The doc wording is off the list. Refusing `blogspot.com` in `page-reader.ts` alone would go against the spec's allow-list and the `pex47` ownership. The right lines are doc 397-398 (list) and 786 (open point).

## Files changed
- .review/plmn12-r1.md
- .handover/plmn12-rev1.md

## Left or risky
- For Nilay: choose for finding 2 (widen the Google row and `NEVER_FETCH`, or reword the open point). Also decide whether finding 1 gets a fix brief with `harness.ts` on its list.

## Founder said
(nothing)
