# pxl5b-chk6: check of the last repair of Tilly's safety answers

Status: finished
Model and effort: as the brief names them (the name stands in the closing message, not in this public file). Effort: high.
Kind: review, report only. Branch: `claude/product-tonightly-review-sumi23`, from main `780db35d6`.

This file is public. An open safety fault stands here by page and severity only.

## Founder said

(nothing)

## What changed

Two files: `.review/pxl5b-r6.md` and this one. No code was touched.

Result: 0 blockers, 5 majors, 5 minors. May it land: **no**, by the measure of the brief. Two things got worse in the change and are small to mend. The rest is better than, or the same as, before.

## Tests run

- services/agents, six files on these kinds: `Tests  2134 passed (2134)`, `Tests  1322 passed (1322)`
- services/agents, the 50 questions: `Tests  31 passed (31)`; types clean
- API, `said-safety.test.ts` and one throwaway test: `Tests  34 passed (34)`
- Website and guest page, Ask: `Tests  75 passed (75)`
- Phone, Ask: `Tests  18 passed (18)`
- New tests without their change: `Tests  136 failed | 459 passed (595)`, `Tests  1 failed | 2 passed (3)`, `Tests  2 failed | 16 passed (18)`

Not run: all other tests, lint, GitHub Actions, a real model.

## Done when

- 1, at least 330 new sentences, main and `5e0c35fa8` beside them: done, and `93a5399f1` too.
- 2, the kinds the repair was for: done, 52 before and 199 after reading the rules.
- 3, the older lists: done for all that are in the repository.
- 4, the lines and the number to call, on phone, website and guest page: done, in a browser.
- 5, new tests red without their change, older ones, the join: done.
- The report is pushed: yes.
- No test runs any more: yes. The local database and Docker are stopped.

## Known limits

- The lists of older check sessions are not in the repository and were not asked again.
- The aimed sentences show how wide a gap is, not how often people meet it.
- Some of the Sheng is a guess. No daily speaker has read it.

## What is left

- The owner or the orchestrator decides: mend the two things that got worse, then land, or land as it is.
- The ready rows are at the end of the report.
