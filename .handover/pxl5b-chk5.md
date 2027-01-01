# pxl5b-chk5: check of pxl5b-fix4 (review only)

Status: finished

Model: the one the brief names, for the whole run, no helpers; its name is in the closing message of the session, not in this public file. Effort: high.

Reviewed: `5e0c35fa8` against `93a5399f1` and `origin/main` at `14a90f3ab`. Verdict: may it land: **no**, by the measure of this check. 0 blockers, 5 majors, 6 minors.

## Founder said

(nothing)

## What changed

Two files, no code: `.review/pxl5b-r5.md` and this hand-over. The sentences, lines and fixes of open safety faults are in the closing message only.

## Tests run

```
services/agents, said-last, said-ways, said-safety, said-kinds, said-net   Tests  2861 passed (2861)
apps/api, said-safety, local database                                      Tests  33 passed (33)
apps/web, Ask page and guest extras                                        Tests  59 passed (59)
apps/mobile, premium                                                       Tests  15 passed (15)
```

Red without the change:

```
services/agents, said-last and said-ways   Tests  492 failed | 1047 passed (1539)
apps/api, said-safety                      Tests  2 failed | 31 passed (33)
apps/web                                   Tests  2 failed | 57 passed (59)
apps/mobile                                Tests  2 failed | 13 passed (15)
```

My own sentences: 84 from the brief with near forms, 330 new ones, 81 aimed ones, each asked six ways on three versions. Scripts and lists were not committed. NOT run: the other tests, types, lint. No GitHub Actions, no real model.

## Done when

- The six majors of round 4, by the brief's sentences and near forms: yes, all of the brief's are right.
- At least 300 new sentences, written before the rules or tests were read: yes, 330.
- The lines and the number to call, seen on phone, website and guest page: yes, drawn in a real browser from the pages' own code. Not on a real phone.
- Worse than main or `93a5399f1`: yes, in the report.
- New tests red without their change, and the older guest test: yes; the new expectation is right.
- The report is pushed: yes.
- No test runs any more: yes. The local database and its server are stopped.

## Known limits

- The aimed sentences were written after reading the rules. They show how wide a gap is, not how often people meet it.
- Nobody who speaks Swahili or Sheng every day read the sentences.

## What is left

- The orchestrator decides on landing, and adds the ready rows from the report.
