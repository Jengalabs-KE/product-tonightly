pxl5a

Status: finished


## Founder said

Nothing.

## What changed

Started from origin/main at c4c1100f9. Work commit e6591535e. Nothing pushed (server rule).

- `services/agents/eval/ask50/`: the 50 questions (`questions.ts`), the run and sheet (`run.ts`), the command (`command.ask50.ts`, `vitest.config.ts`) and their test (`ask50.test.ts`).
- `services/agents/package.json`: one script, `ask50`. No new package.
- `services/agents/.gitignore`: a pretend run's sheet is not committed.
- `docs/quality/ASK50-2026-12-30.md` (the page) and `ASK50-SCORING-SHEET.md` (good, half, bad, and all 50 with their truths; a test keeps it equal to the questions).

The repository already had a set of 50 asks (`eval/picks/asks.ts`). It is 35 English and 15 others, judges picks from its own catalogue, and the API's tests use it. So it is unchanged, and 21 of its asks are used here by id, with their words kept there. The other 29 are new. This is the one judgement call to check.

The run counts its calls with the bake-off's existing meter (`eval/bakeoff/metered.ts`), so the cost-map guardrail is unchanged.

## Tests run

In `services/agents`, through the heavy gate, 2 workers:

```
vitest run (whole package)
 Test Files  62 passed (62)
      Tests  2923 passed (2923)
```

`tsc --noEmit` and `eslint .`: no errors. No database or browser. No test outside this package (nothing outside imports the new files).

The command, pretend reader:

```
A real run of 50 questions would cost at most about $0.115 ($0.08 in and $0.35 out per million tokens; up to 5 readings a question). Ceiling for this run: $1.00.
Asked 50 of 50. Model calls 33, failed 0.
Pretend cost (nothing was spent) $0.001285. Median time 4 ms, slowest 128 ms.
 Test Files  1 passed (1)
      Tests  1 passed (1)
```

## Done when

- The 50 stand there with their truths: yes. 20 English, 15 Swahili, 15 Sheng or mixed; a test checks every truth against the data or code.
- The command ran: yes, with the pretend reader. No real model was called.
- The real run needs one line: yes, `TILLY_ASK50_REAL=1 TILLY_EVAL_MAX_USD=0.50 pnpm --filter @tonightly/agents ask50`, with the model settings already in the shell as for any live run. That path has not been run against a real host.
- Pushed: not by this session; committed for the orchestrator to push.

## Known limits

- It asks the finder only: no booking, plan or bill split is run.
- Made-up places and events; one message per question.
- The Swahili and Sheng have not been read by a native speaker.
- On free hosts the run does not wait out rate limits; the `failed_calls` column shows calls the rules answered instead.

## What is left

- A real run and a person's scoring, when a model key is set.
