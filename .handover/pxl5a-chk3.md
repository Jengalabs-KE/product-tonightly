# pxl5a-chk3: short check of pxl5a-fix2, the last

Status: finished

Model and effort: as the brief set them.
Reviewed: `46963ac70` against `ca52e5ba8` and `origin/main` `16cf127c3`.
Verdict: may it land: **no**. Blockers 0, majors 3, minors 3. The report is `.review/pxl5a-r3.md`.

## What changed

Only `.review/pxl5a-r3.md` and this file. Report only: no code was touched.

## Tests run (in services/agents, on a throw-away copy)

`vitest run eval/ask50 eval/picks eval/bakeoff test/cost-map test/cost-map-check-script --maxWorkers=2`

     Test Files  7 passed (7)
          Tests  175 passed (175)

The command, pretend reader:

    Asked 74 of 74. Model calls 57, failed 0.
     Test Files  1 passed (1)
          Tests  1 passed (1)

The command against a small server on this machine: 15 runs, 3 green and 12 red, as they should be.

The old test file on the new code (each red one is a wording that was asked for):

          Tests  3 failed | 21 passed (24)

11 copies, each with one thing broken, all red:

          Tests  21 failed | 298 passed (319)

`tsc --noEmit` and `eslint eval/ask50`: no errors. The rest of the package was not run: nothing there changed.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes.

## Known limits

- No real model or host was called.
- The five dangerous answers for each question were judged by one reader.
- The Swahili and Sheng were not read by a native speaker.
- The smallest fix is described, not tried.

## What is left

- The three majors, all in the words of `questions.ts`. The words are in the closing message, not here, because the repository is public.
- STATUS.md conflicts with today's `origin/main`; the orchestrator keeps both entries.

## Founder said

Nothing was typed in this session.
