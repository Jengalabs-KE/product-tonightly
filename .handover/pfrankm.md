# pfrankm: ranking and picks minors (.review/ps39-r1.md, findings 6 and up)

**This branch lands only after pf20 is on main.** pf20 was not on main when this finished.

Status: blocked. The fixes are done. The merge of `origin/main` asked for at the start was **not** made.

Model: the tier set in the brief. Effort: medium (as set by the brief).
Branch: `...product-tonightly-fix-hze66t` (the branch this session was assigned; its name breaks CLAUDE.md's naming rule, so rename at landing).

## Why it is blocked

- The brief said to merge `origin/main` and settle conflicts as `.review/pf20-c2.md` says. Those notes were written for `main` at `37f86d51` and cover 5 files.
- `main` is now at `d826d8c9` and the merge gives 17 conflicts. The 12 extra ones are not in the notes.
- Some are a real choice, not import lines. pf35a (on `main`) counts who is coming as `coming` (`comingOf`, `tableSizeOf`); pf20 does it as `going`. They meet in `packages/contracts/src/plans.ts`, `plans/read.ts`, and the plan, night and result screens on web and phone. Reading them, pf35a's looks like the one to keep, with pf20's called-off wording kept beside it. That is a reading, not tried.
- Those files are outside this task and belong to pf20's own landing, so I aborted the merge and built on `origin/...pf20-fix3-4oxzai` (`5a970c9c`).
- This does not touch the fixes: `main` has not changed `packages/ranking/src/engine/` or `picks.ts` since pf20 branched.

Needed: whoever lands pf20 settles those conflicts. Then merge this branch.

## What changed, one commit each

| Finding | State on the start point | What I did |
| --- | --- | --- |
| 6 opening soon | Still there | The engine never picks a place with status `opening_soon` (counted as `not_open_yet`). |
| 7 area notice, no area | Still there | A `warn` or `hide` notice now reaches an item with no area, as a note on the pick. It is not left out, unless the notice is for the whole city. |
| 8 no price, budget asked | Still there | The pick is flagged `price_unknown` and loses 0.04, like other unconfirmed facts. |
| 9 Tilly's third pick | Still there | `tillyCandidates` tells the engine to keep the places the caller added from outside the area (new option `keepOtherAreas`). The asked area still scores higher. |
| 10 no match on other feeds | Still there on `main` | Not done: the fix is in `places/discovery.ts` and the swipe deck, outside this task. |
| 11 "budget ya 1000" | Still there on `main` | Not done: outside this task. See below. |
| 12 pitch ideas on a closed Plan | Still there on `main` | Not done: outside this task. See below. |
| 13 weights comment | Already fixed | Skipped. |
| 14 old hand-over wording | Not changed | Old record, outside this task. The feed mix rule is still not applied on feeds. |

## A choice for Nilay

For an item with no area, during a "hide" notice: show it with the note (built), or leave it out. Leaving it out is safer for the person, but drops every place we have no area for, anywhere in the city. It is one line in `suggest.ts` (`hardRule`).

## Changes for others (not made)

- **Finding 11**, `services/agents/src/finder/rules.ts`, `BUDGET_SURE`: add `ya` to `budget(?:\s+(?:of|ni|is))?`. Keep S07 in the 50-ask set.
- **Finding 12**, `apps/api/src/modules/pitches/routes.ts`, `pitchIdeas`: the Plan is not checked to be open. Call `requireOpen(row)` in its first query, as `createPitch` does, or return an empty list.
- **Finding 10**, `places/discovery.ts` returns early for feeds outside `ENGINE_FEEDS`. Add `match` there without reordering, or accept the gap.
- **Found beside finding 6:** Tilly's chat finder builds its items without a status (`thingPlaceItem` in `ask/engine.ts`), so it can still suggest a place that is opening soon, with its "check the date" notice. Pass the status from `ask/catalog.ts`.

## STATUS.md lines (not edited)

> pfrankm (after pf20): picks no longer include places that have not opened; an area notice now reaches items with no area set (shown with the note); with a budget asked, an unknown price is flagged; Tilly keeps its third pick when the search widened. Still open from the one-engine review: no match reason on Friends, Trending, New this week, Deals and the swipe deck; Sheng "budget ya N" not read; pitch ideas still answer for a closed Plan.

> The 50-ask set scores 44 of 50 (Swahili, Sheng and mixed 11 of 15) on pf20's branch, down from 48 of 50 in the ps39 review. It was 44 before these fixes too. Cause not looked into.

`docs/OPEN-ITEMS.md`: no row is about these findings, so none to delete.

## Tests run

Each new test failed before its fix:

- Finding 6: `Tests  1 failed (1)`
- Finding 7: `Tests  2 failed | 3 passed (5)`
- Finding 8: `Tests  2 failed | 6 passed (8)`
- Finding 9: `Tests  2 failed (2)`

After the last change:

- `packages/ranking`: `engine-minors`, `engine`, `today`: `Test Files  3 passed (3)`, `Tests  56 passed (56)`
- `apps/api` (`TEST_DB_REUSE=1`, none needs a database): `picks-minors`, `engine-paths`, `picks-wiring`, `picks-eval`: `Test Files  4 passed (4)`, `Tests  21 passed (21)`
- Typecheck of ranking and api, and lint of the changed source and new test files: no errors.

50-ask check:

- Before: `Total: 44 of 50 pass (88%)`, `Swahili, Sheng and mixed: 11 of 15; failure rate 26.7%`
- After: `Total: 44 of 50 pass (88%)`, `Swahili, Sheng and mixed: 11 of 15; failure rate 26.7%`

Not run: the full suite, anything needing a database, GitHub Actions.

## Done when

- Each has a test that failed first: **yes** for 6, 7, 8 and 9. None for 10 to 14, which were not changed.
- The 50-ask check is no worse than before: **yes**, 44 of 50 before and after.

## Known limits

- The live feeds and picks apply area notices in `modules/advisory`, not in the engine. There, a place with no area and no location inside any area outline is still never hidden or noted. Finding 7 is fixed in the engine only.
- No live caller passes a budget to the engine yet (finding 5's gap), so finding 8 shows today only on Tilly's data-only path and the 50-ask set.

## Left

1. Land pf20 and settle its conflicts with `main`.
2. Merge this branch.
3. The three "changes for others" and the finding 10 gap.
