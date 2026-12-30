pxl5a-rev

Status: finished

Ran as: opus, effort high.

## Founder said

Nothing.

## What changed

- `.review/pxl5a-r1.md`: the report on `ca4d723d9`. Verdict: may it land, **no**. 0 blockers, 4 majors, 13 minors.
- This hand-over. No code was changed.

## Tests run

In `services/agents`, on a throw-away copy, since deleted:

```
ask50, the old 50, the evaluation, the cost map, no personal data
 Test Files  5 passed (5)
      Tests  140 passed (140)

the command, pretend reader
 Test Files  1 passed (1)
      Tests  1 passed (1)

the break tests against a made-up host on this machine
 Test Files  1 passed (1)
      Tests  9 passed (9)

the whole package, with seven broken copies and one mended copy beside it
 Test Files  6 failed | 65 passed (71)
      Tests  7 failed | 2998 passed (3005)
```

The 7 failures are all in the copies. The package's own 62 files passed. `tsc --noEmit` and `eslint eval/ask50`: no errors. The whole package ran because of a wrong filter; it was not needed.

## Done when

- The report is pushed: yes.
- No test runs any more: yes.

## Known limits

- No real model was called.
- The checker is not a native speaker of Swahili or Sheng.
- The new words for Q02, Q35 and Q50 were not run.

## What is left

- Mend the four majors, and minor 10 before the real run.
- Somebody from Nairobi reads the 15 better questions.
- The safety detail for Q17, Q35 and Q50, and the words for Q35, Q50 and minor 1, are in the closing message, not in this public repository.
