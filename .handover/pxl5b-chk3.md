# Hand-over: pxl5b-chk3

Status: finished

Model: the same one for the whole run, no helpers; its name is in the closing message of the session, not in this public file. Effort: high.

## Founder said

(nothing)

## What changed

- `.review/pxl5b-r3.md`: the report. 0 blockers, 4 majors, 7 minors. May it land: no, by the measure of this check.
- This file. No code was changed. All trial runs were in throwaway copies, now removed.

## Tests run

On `d427b1073`:

```
services/agents, all                  Tests  4235 passed (4235)   64 files
apps/api, ask (21 files, 3 parts)     Tests  48 passed (48)   90 passed (90)   93 passed (93)
apps/web, ask page and guest panel    Tests  57 passed (57)   2 files
apps/mobile, answer view              Tests  13 passed (13)   1 file
packages/contracts                    Tests  379 passed (379)   30 files
```

New tests without their change:

```
said-net.test.ts on the source of f4adbb81d     Tests  384 failed | 130 passed (514)
API, ask safety, old source                     Tests  2 failed | 27 passed (29)
web, ask page and guest panel, old source       Tests  2 failed | 55 passed (57)
mobile, answer view, old source                 Tests  3 failed | 10 passed (13)
```

NOT run: types and lint, the other API, web and mobile tests, the browser tests of the repository, the phone build. No GitHub Actions. No real model was called.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The local test database was stopped.

## Known limits

- The 300 sentences are one person's idea of what people type. Some of the Sheng is a guess.
- Which sentence is ordinary and which is hard was fixed before the first run, and not changed after.
- The phone was read in its code and tests, not seen on a real phone with large letters.
- None of the fixes named in the closing message was tried.

## What is left

- The owner or the orchestrator decides whether it lands now with rows, or after the four majors.
- `docs/OPEN-ITEMS.md` has a conflict with today's main. Keep both sides.
- The ready rows stand at the end of the report.
