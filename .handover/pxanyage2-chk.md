# pxanyage2-chk: check of the "going out in general" age-rating branch

Status: finished
Model and effort: the model the brief set, high, as the brief set them. The session cannot confirm its own effort setting.
Kind: review. No `## Founder said`: Nilay typed nothing here.

Report: `.review/pxanyage2-chk.md`

## Result

Blockers 0, majors 4, minors 12. **Fix needed before the store form is filled in.**

1. Tilly, on her written rules, misses "bars", "pubs", "clubs", "nightclub" and "beers". New with this branch.
2. Tilly shows bars and clubs nobody asked for when no time is given. Same as main.
3. The website's own "Date nights" and "Big groups" lists open onto bars and clubs.
4. The store answers rest on 2 and 3. They also leave out casinos and strip clubs (which the importer can bring in), and Apple's rule that AI answers count.

## What changed

- Merged the branch (`54c93140d`) with `origin/main` twice: stack-g (`1c6f4ed8b`), then stack-h (`b474be546`), which landed during the check. The merge is `a32a25b40`.
- Clashes: `STATUS.md`, both times (every entry kept), and `apps/web/app/(consumer)/events/page.tsx` (main's API call and the branch's filter kept).
- Refreshed three web snapshots the branch had left out of date (`12a900c9e`). Only the two new drawings differ.
- Wrote the report. No other product file was changed.

## Tests run

Tests: fail. The 2 failures are on `origin/main` too, without this branch. No failure left that comes from this branch.

- API advisory: `Tests  2 failed | 37 passed (39)`; main alone: the same 2; the branch alone: `Tests  39 passed (39)`
- API ask: `Tests  146 passed (146)`. Contracts: `Tests  378 passed (378)`. Agents, booking: `Tests  1261 passed (1261)`
- Web, changed parts: `Tests  259 passed (259)`. Phone Tonight: `Tests  101 passed (101)`. Phone Explore: `Tests  62 passed (62)`
- Whole suites, before stack-h: web `5 failed | 2824 passed`; phone `5 failed | 2469 passed | 2 skipped (2476)`. The snapshots were fixed, and every other failure passed when run again.
- `First screens: 67 measured, 0 over 300.0 KB`
- Type checks clean. The full list is in the report.

## Done when

- Hand-over read, branch merged with main, each clash named: done.
- Nightlife off the first screen: yes. Not a default suggestion: no, majors 2 and 3.
- No drinks promotions or drinking in our words and pictures: none found.
- Nobody asked an age, and under-18s still protected: yes.
- Store answers true, with nothing left out: no, major 4.
- Nothing else broke: search, filters and night-out plans still find bars. Asking Tilly does not always, major 1.
- Tests of changed files and neighbours, database tests, type checks, first-screen check: done.
- Report written: done.

## Known limits

- Tilly was tried on her written rules only. There was no model key.
- I did not check whether the real place data holds casinos or strip clubs.
- Apple's two age pages could only be read through a tool that shortened them.
- The whole web, phone, agents and ranking suites were not run again after stack-h; the parts that meet it were.

## What is left

- Fix the 4 majors.
- On main: fix `apps/api/src/modules/advisory/test/tilly.test.ts`, which stack-g's pause check breaks.
- Land from `a32a25b40` or later, so the snapshots and both merges come with it.
- For Nilay: the store name "Plansy: Plan Your Night Out", and whether 16+ or 18+ is acceptable if a store gives it.
