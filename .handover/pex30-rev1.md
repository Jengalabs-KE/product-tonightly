# pex30 review, round 1: hand-over

Status: finished

- Session: pex30-rev1-a1 (review, round 1 of build part `build`)
- Model: fable. Effort: high.
- Branch: `oracle/pex30-rev1-a1` (committed only; nothing is pushed, the orchestrator reads the folder)
- Code under review: `git diff 761daea1...origin/oracle/pex30` (collected at 54017231)
- Report: `.review/pex30-r1.md`

## Result

Verdict: fix needed. 19 findings: 0 blockers, 2 majors, 13 minors, 4 low. Tests pass.

The two majors:

1. The same row sent twice gets round the status rule and the hard limits (`explore.ts:846`). The copy with the higher score wins before anything is checked, so a cancelled copy or a copy with an allergy limit is thrown away and the clean copy is shown. With equal scores the input order decides, which also breaks "same input in any order gives the same output".
2. The mix rule breaks "at most 3 of one category in a row" where a plain reorder keeps it (`explore.ts:730`, Known limit 1). Five restaurants scored above 15 bars give 14 bars in a row inside the first 20 cards.

Three findings need Nilay's choice, not only a fix: Tonight with more than 40 events (finding 10), unknown price under a cap (finding 4), unknown hours in `now` (finding 5).

## Was round 1 earned

Yes. The build hand-over has a self-check that names a test for each "Done when" line, the test count lines, and 16 known limits. One weak point: the lint and typecheck proof is the turbo summary only (finding 19, low).

## Tests run

- `pnpm install --frozen-lockfile`: exit 1 with `ERR_PNPM_IGNORED_BUILDS` after all 1192 packages were added. Expected, as the brief says.
- `heavy -- timeout 900 pnpm --filter @tonightly/ranking exec vitest run test/explore.test.ts test/mix.test.ts`:
  ```
  Test Files  2 passed (2)
       Tests  78 passed (78)
  ```
- `heavy -- timeout 900 node_modules/.bin/turbo run lint typecheck --filter=@tonightly/ranking`:
  ```
  @tonightly/ranking:typecheck: $ tsc --noEmit
  @tonightly/ranking:lint: $ eslint .
   Tasks:    4 successful, 4 total
  ```
- No database tests, no repo-wide suite, no GitHub Actions.
- My own checks: two small scripts outside the repo that call `explore.ts` as it is (duplicates, mix rule, wrong types, missing time zone under two machine zones, edges at 04:59, 05:00, 16:59, 17:00, 23:59 and 24:00, the holiday weekend with rows). Their results are quoted in the findings as "Checked". Nothing in the repo was changed for them.

## What I checked and found right

- Scope: four files changed. `index.ts` only adds one export block. No older test, no `test/db/**`, no `client.ts`, `mix.ts`, `types.ts` and no SQL changed. No new dependency (`fast-check` was already there). No real person in the fixtures. No AI credit or mention in the four files or in the commit messages.
- Window edges in Nairobi time: 04:59 is still the day before, 05:00 starts the new day, 17:00 exactly is "daytime is over", Sunday 24:00 ends the weekend and the next request gets the next weekend.
- Holiday chains: Monday holiday, Friday holiday, both, a mid-week holiday, a Friday and Saturday weekend. Clock changes in London both ways.
- `day`: a past date gives no spans and no cards; a bad date throws a RangeError.
- Cancelled and ended rows with valid single copies are never returned and never counted, in all six windows.
- Tonight: every fitting event is returned ahead of places and things to do; the mix rule loses and doubles nothing.
- No clock and no network read. The machine's time zone is read only in the two odd cases of findings 6 and 7.

## The 16 known limits, judged against the spec

| Limit | Judgement |
| --- | --- |
| 1 Greedy mix rule | Not accepted: major, finding 2. |
| 2 Fitting a window (60 and 30 minutes, or all of the shorter) | Accepted. One gap: a short row across 17:00 fits neither side, finding 9. |
| 3 A span under the minimum takes its largest day part | Accepted. Without it a short event would have no day part at all. |
| 4 Unknown hours kept | Needs Nilay's choice for `now`; one real gap when the window has no day part left. Finding 5. |
| 5 Unknown price kept, no tolerance | Needs Nilay's choice. Finding 4, and wrong types in finding 3. |
| 6 A row counted once, under the first limit | Fair, but the spec says "each". Finding 12. |
| 7 Time text must carry its offset | Accepted. The check itself is too loose, finding 7. |
| 8 `today` from midnight to 05:00 gives `dayOver` | Accepted. It follows the 05:00 city day. |
| 9 Picked day under way starts now; past day is empty; bad date throws | Accepted. |
| 10 Weekend as "weekend days" plus "starts 1 day before at 17:00"; holidays chain | Accepted. It gives Friday 17:00 for the default and needs no release for other cities. |
| 11 Same row twice shows once, higher score | Not accepted as built: major, finding 1. |
| 12 Tonight returns every event, also above 40 | Needs Nilay's choice. Finding 10. |
| 13 Travel, where, categories, group size, kids, setting, bookable and cursor left to the database | Accepted for this half. The SQL half must carry them. |
| 14 Default limit 8 for Tilly, else 20 | Accepted. It matches the spec. |
| 15 Odd screen size uses the rounded-down half | Accepted. |
| 16 Labels are English only | Accepted for now. |

## Founder said

Nothing was typed in this session by Nilay.

## What changed because of the founder's words

Nothing.
