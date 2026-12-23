Round: 1
Findings: 4
Blockers: 0
Majors: 1
Minors: 3
Tests: pass

Reviewed: `origin/claude/product-tonightly-fix-hze66t` at `2a0c9d074`, only the commits after `5a970c9ce` (the tip of `origin/claude/pf20-fix3-4oxzai`). Tested as it is, without the current `main`.
Reviewer: a fresh session that did not build this. Report only, nothing fixed.
Verdict: fix needed. The engine changes are right, and no limit is loosened. But Tilly's picks for a Plan can still choose a place that has not opened.

## The musts

| Must | Result |
|---|---|
| A closed place is never picked | **Met** on every path checked. |
| A place not yet open is never picked | **Not met.** Met on For You, Nearby, Right now, Pitch a spot and Let Tilly pick. Broken on Tilly's picks for a Plan and in Tilly's chat (finding 1). |
| No food or safety limit is loosened | **Met.** See "Limits" below. |

## The four fixes

| ps39 finding | In the engine | For a person using the app |
|---|---|---|
| 6 opening soon | Fixed | Fixed on five paths, not on Tilly's picks or chat (finding 1) |
| 7 notice, no area set | Fixed | No change yet: no live caller gives the engine a notice (finding 3) |
| 8 no price, budget asked | Fixed | No change yet: no live caller gives the engine a budget. The hand-over says so |
| 9 Tilly's third pick | Fixed | No change: the fixed function is not the one the app uses (finding 2) |

## Findings

1. [major] `apps/api/src/modules/ask/engine.ts:153` (`thingPlaceItem`). **Tilly can still pick a place that has not opened, and the group is not told.**
   - Tilly's picks for a Plan (`ask/routes.ts:113`) take their places from `find_things`. That code builds the engine's item without the place's status, so the new rule never sees `opening_soon`.
   - Nothing later stops it. The live checks in `pitches/candidates.ts` (`rank`) and `ask/suggest.ts` (`savePicks`) refuse only the two closed statuses. The Huddle check does not read the status.
   - Checked with a scratch test: the real `find_things` and pick code, with a stand-in for the search and the group score. One open place and one opening soon: both were picked. The second said only "Worth a look · Westlands" and "hours not confirmed". The "Opening soon" notice is on the search card but is lost on the pick.
   - This was so before the branch. It counts here because it is the must for finding 6. The hand-over names the chat finder only, and says the notice is shown. It misses the Plan picks, where it is not. Its line for STATUS.md, "picks no longer include places that have not opened", is not true yet.
   - Fix: carry the status from `ask/catalog.ts` (`toPlace`) into `thingPlaceItem`, and add `opening_soon` to the statuses refused in `rank` and `savePicks`. Test it through `exploreCandidates`. The chat test "opening soon is said on the card" (`ask/test/ask.test.ts:250`) allows such a place today, so change it too.

2. [minor] `apps/api/src/modules/places/picks.ts:294`. **The fix for the third pick is on a path the app does not use.**
   - `tillyCandidates` has two callers. `suggestPorts.rankCandidates` is skipped whenever the Explore port is set, and the only live caller sets it. Let Tilly pick keeps to the chosen area before it calls, so nothing changes there. The hand-over does not say this, and its STATUS.md line says Tilly keeps its third pick.
   - If that path is used again, the asked area does not always lead, though the new test's comment says it does. The engine puts the asked area first, but `choosePicks` sorts again by score alone. Checked: three Westlands places with unknown hours, against two in Parklands and one in Kileleshwa with known hours and a better taste match, gave no Westlands pick at all (numbers below). The start point would have given two. The new test uses equal places, so it cannot show this.
   - Fix: say in the hand-over and STATUS.md that this path is not live, or remove it. If it stays, keep the asked area first in the score that `choosePicks` reads, and test it with unequal places.

3. [minor] `apps/api/src/modules/places/picks.ts:299-314`. **The new note for a place with no area would be lost on Tilly's path.**
   - The engine now keeps a place with no area during a "hide" notice, and puts the note on the pick. `tillyCandidates` copies the score and the reason but not `warnings`, so the place would be picked with no note.
   - No harm today: no live caller gives the engine notices. They are applied before it, in `modules/advisory`, which also looks up the area from the map. The hand-over says this.
   - Fix: add the engine's warnings to `publicFlags` before anyone passes notices in.

4. [minor] `packages/ranking/src/engine/suggest.ts:170`. **A place stays out of picks after its opening day until staff change it.**
   - The rule reads the status only, never `opens_on`. I found no job that turns `opening_soon` into `open` when the date passes. The "Opening soon" list drops the place on that date too, so a new place can vanish from both.
   - Never picking it early is right, and the safe side. Fix: no change to the rule. Put places past their `opens_on` in the staff check queue, or record the gap in STATUS.md.

Finding 2's example in full: Westlands 1 km, taste 0.4, hours unknown, score 0.459 each; Parklands 2.5 km, taste 0.8, score 0.495 each; Kileleshwa 4 km, taste 0.9, score 0.482. Picks: Parklands, Parklands, Kileleshwa.

## Limits

I compared the engine before and after on 6,000 made-up asks of 8 items each. They mixed diet, allergy, age, alcohol, group size, kids, budget, hours, status, notices and the new `keepOtherAreas` option.

- Items picked now that broke a hard rule before: 0.
- Closed or opening-soon items picked: 0.
- Items that lost a flag they had before: 0.

`keepOtherAreas` acts only after the hard rules, so it can bring back a place left out for its area and nothing else. The group check still decides who is eligible. An unknown price with a budget asked is still kept, now with a flag. That is not looser than before.

## The builder's question for Nilay

A place with no area, during a "hide" notice: show it with the note, or leave it out. The question is fair and still open. It changes nothing in the app today (finding 3).

## Rules

- Six files changed, all in scope. No migration, workflow, personal data or secret. Commits carry no AI credit.
- `.handover/pfrankm.md` names the model and the branch by the vendor's name. Reword both at landing, as rule 8 asks.

## Not counted

- pf20's own open findings, and ps39 findings 10 to 12, which the hand-over leaves open.
- The 50-ask score of 44, down from 48 in the ps39 review. It is 44 on the start point too, so this branch did not cause it.
- Older than this branch: when someone confirms Let Tilly pick, `plans/tilly-pick.ts` (`addConciergePitch`) checks that the place is still listed, not that it is still open. A place marked closed in the minutes between the offer and the tap would go through. Read, not run. Worth fixing with finding 1.

## Tests run

- `packages/ranking`, `engine-minors`, `engine`, `today`: `Test Files  3 passed (3)`, `Tests  56 passed (56)`
- `apps/api`, `picks-minors`, `engine-paths`, `picks-wiring`, `picks-eval`: `Test Files  4 passed (4)`, `Tests  21 passed (21)`
- The two new test files on the start point: `Tests  5 failed | 3 passed (8)` and `Tests  2 failed (2)`, so each fix has a test that failed first.
- 50-ask set, before and after: `Total: 44 of 50 pass (88%)`, `Swahili, Sheng and mixed: 11 of 15; failure rate 26.7%`
- Type checks of ranking and the API: no errors. Lint of the changed source and test files: no errors.
- Not run: anything that needs the database (no Docker here), the full suite, GitHub Actions. Finding 1 was therefore checked without a real database.
