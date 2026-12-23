Round: 2
Findings: 4
Blockers: 0
Majors: 0

1. [minor] apps/api/src/modules/weekly/summary.ts:185 One rare mix of times still gives away an exact 4. The list of times is held back only when one of its rows is 1 to 4, so "held back" itself says something. Input: 11 plans on. 5 Simply decide, all over 3 days. 6 full vote, four at 10 minutes and two over 3 days. The page shows 5 and 6 plans, typical times 4 days 4 h and 10 min, "All" 4 days 4 h, and the list held back. At least 4 plans took under 1 hour, and at most 5 took 3 days or less. If the fifth was also under 1 hour, the rows would be 5 and 6 and the list would be shown. So exactly 4 were under 1 hour. In 111,407 random weeks with this same answer it was 4 every time. Minor: it needs this exact split, and the 4 plans point at nobody. The builder's time tests use one way, or 5 + 5 + 5, so they miss 5 + 6. Smallest fix: hold back the "All" typical time whenever the list of times is held back, and add a 5 + 6 family to the test (the made-up week's 150 then reads "held back"). Not tried here. Or accept it.
2. [minor] apps/api/src/modules/weekly/summary.ts:143 Two shown numbers can still be subtracted to get a small count that has no row of its own. (a) 12 plans, 6 with a guest, 7 guests: the page shows 7 and 6, so exactly 1 plan had two guests. (b) 13 plans, 7 on, 6 stopped with no friend answering, 6 with a guest: 13 - 6 - 6 leaves exactly 1 plan that got going with no guest. No row of the page is given away and nobody is named. Smallest fix: hold back "Plans with a guest" when either difference is 1 to 4, then run the whole-answer test again with both differences in it. Or accept it and say in the notes that the rule covers the rows, not the differences between them.
3. [low] apps/api/src/modules/weekly/file.ts:111 `main` now lets a guest without an account delete their data (pfgdel). A guest who joined by the link is then removed, and a named guest goes back to a typed-in name, so both leave the guest count of a week that has already ended. The note speaks only of deleted accounts. Read in the code, not run. Smallest fix: add "Guests who deleted their data are gone from the counts too."
4. [low] apps/admin/README.md:99 Still says "held back" hides a second number so that a small one cannot be worked out from a total. Since the fix it can be any number, 0 included, and hides whole lists. Smallest fix: use the sentence from `NOTES`.

Tests: pass
Verdict: minors only

## Before it lands: one merge conflict

`main` at `ce05c6e89` (42 commits since the branch started) conflicts in one file, `apps/api/src/modules/admin/index.ts`, because of the tester codes (pt1). Keep both sides:
- Header comment: one sentence naming collections, tester codes and `GET /admin/weekly-summary`.
- Imports: keep `type TesterActionName`, `WEEKLY_SUMMARY_ROLES`, the `../auth/testers` line and the `../weekly` line.
- Keep `runTesterAction` from `main`, then `staffCaller` from this branch. Drop `main`'s first `runAction(...) {` line there: the function now starts further down.
- In `runAction`, take `main`'s four lines (`tester`, the unknown-action check, `spec`, `allowed`) and the role check with `who.roles`, not `roles`. Taking `main`'s line as it is does not compile.

I did this in a copy outside the repo and tested it: results below. Nothing else conflicts.

## Round 1's major: fixed

Run on the branch's own `count()`. "Held" means every row of that list reads "held back".

| Input | What the page shows now |
| --- | --- |
| (a) 4 plans: one each of three ways, 1 stopped | started "fewer than 5", all else held |
| own: 3 plans, 2 full vote, 1 stopped | the same |
| own: 1 RSVP plan, 1 guest, 1 confirmed booking | the three totals "fewer than 5", all else held |
| (b) 6 plans: 5 on, 1 stopped | 6 started; reached, stopped and typical time held |
| own: 9 plans, 8 on, 1 stopped; 11 plans, 10 on, 1 stopped | 9 and 11 started, the rest held in the same way |
| (c) 14 plans: 4 stopped, one at each step | reached, stopped and both stopped lists held |
| own: 16 plans, stopped 5, 1, 1, 1; 13 plans, stopped 4 and 1 | list held; "fewer than 5" twice (1 + 4 or 2 + 3) |
| (d) 6 plans, one with a guest | guests "fewer than 5", plans with a guest held |
| own: 12 plans, one with 6 guests; 12 plans, 11 with one each | 6 and 11 guests, plans with a guest held in both |

Wider searches of my own found no row given away: guests, sizes and "no friend answered" for 5 to 10 plans (1.5 million weeks); the same with three stopping steps, 11 and 12 plans up to 8 people, where sizes are shown; times for 5 + 5 and for 5 RSVP + 5. The 5 + 6 search gave finding 1. Finding 2 of round 1 (the test that could not see this) is closed too.

## Checked, no new gap

- The made-up weeks' answers were committed before the code (`a08861e35`) and have not changed since.
- The fix touches only the rules, the file's words and the tests. Access is as in round 1. The page and the file use the same words.
- Round 1's findings 3 to 8 are still open, as the fix brief asked. They are not counted again here. Finding 6 (open the same week twice and compare) also holds for a week that has ended, because its plans can still change.
- For Nilay to know: with 3 or 4 test groups the page shows almost nothing. The limit of 10 plans is one constant, `SPLIT_FROM`.

## Tests run, all through the heavy gate, on two private databases (dropped)

- Branch: `test/weekly`, `test/admin` and `test/route-table.test.ts`, 77 of 77 pass (59, then 18 once the shared packages were built). Console `weekly.test.tsx`: 7 of 7. API type check and lint: pass.
- Merged copy: weekly (without `rules.test.ts`, whose code `main` does not touch), admin and route table, 51 of 51 pass. Console `weekly` and `lib`: 22 of 22. Type check and lint, API and console: pass.
- Not run: the full suite, `next build`, a visit in a browser.
