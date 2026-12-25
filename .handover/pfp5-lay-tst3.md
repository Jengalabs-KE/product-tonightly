# pfp5-lay-tst3

Status: finished
Ran as: model sonnet, effort medium (as set in the task).
Report: `.review/pfp5-lay-tst3.md`.

## Result

Gate on A green: no; pairs: 2/60 against 3/60; no difference measured; whole runs in turn (three each): A 1 against B 2 failures; A is not failing more.

## What changed

Only this file and the report. No code, test, snapshot or time limit.

## Changes to the task (from the server orchestrator, not from the founder)

Pairs cut from 60 to 30 of each file before all had run; six whole runs in turn added; 20 pairs each of the two gate-failure files added; a reading of the changed parts added.

## Founder said

Nothing typed in this session.

## Tests run, with count lines

| Run | A | B |
|---|---|---|
| Gate (A first, then B) | 2 failed, 2 skipped, of 2659 | 0 failed, 2 skipped, of 2645 |
| Pairs, explore file, 30 | 0 failed of 1860 | 1 failed of 1860 |
| Pairs, night file, 30 | 2 failed of 3330 | 2 failed of 3330 |
| Whole runs, three each | 1 failed | 2 failed |
| Pairs, search file, 20 | 0 failed of 140 | 0 failed of 140 |
| Pairs, settings file, 20 | 1 failed of 1280 | 1 failed of 1280 |

Every run's count line or shard row is in the report.

## Done when, line by line

- First line with gate, pairs and verdict: done; the whole-run result is on the same line.
- Tables and count lines: done.
- Gate: all phone tests of A, then of B, two shards at a time: done.
- At least 60 pairs of each file: not done, on the orchestrator's word. 30 of each were run.
- Times of the three tests, median and slowest: done.
- Every failure, also of B, with test name and error: done.
- Added: six whole runs, shard times: done. 20 pairs of each gate-failure file: done. Changed parts read with file and line: done.

## Known limits

- `turbo` could not start in this container, so the shared packages were built with `pnpm --filter='@tonightly/mobile^...' run build`, the same way for A and B.
- 30 pairs and three whole runs can show a large difference, not a small one.
- A table push ran now and then beside the pairs; both copies ran under it alike.
- The queue script's last save failed (wrong folder for the report header). The report was rebuilt from the pushed version and the result files on disk; no run was repeated.
- The assigned branch name does not follow the repository's naming rule. It was used because the task allows no other.
- `STATUS.md` was not changed: the task asked for the hand-over and the report only.

## What is left

Nothing in this task. Several tests fail now and then on both copies; they are listed in the report and could get their own task.
