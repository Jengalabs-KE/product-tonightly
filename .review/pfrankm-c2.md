Round: 2 (check of the first fix)
Blockers: 0
Majors: 0
Minors: 8 (5 from this round, 3 still open from round 1)
Tests: pass (every test of this change; one other Ask test fails, and fails the same on the start point and on `main`)

Reviewed: the pfrankm-fix1 branch (`...-82iadq`) at `cca5680fe`, only the commits after `2a0c9d074`, the code round 1 read. Tested as it is, without the current `main`.
Reviewer: a fresh session that did not build this. Report only, nothing fixed.
Verdict: the major is closed and nothing is loosened. It can land once pf20 is on `main`. The five new minors are all gaps where a closed or unopened place can still get through. Fix minor 1 first.

## The three questions

| Question | Answer |
|---|---|
| Is the major closed? | **Yes.** Tilly's picks for a Plan and fresh answers in Tilly's chat no longer hold a place that has not opened. |
| Can any pick path still choose a place that is closed or not open yet? | **Yes, one.** "Let Tilly pick", if the place's status changes in the 15 minutes between the offer and the tap (minor 1). Three chat gaps and one booking gap are listed too; they suggest a place, they do not pick one for a Plan. |
| Is any limit loosened? | **No.** |

## Every path checked

On a real test database, for each of opening soon, closed for now and closed for good, with one open place and two bad ones in the same area. Run twice: with the search index refreshed after the change, and without.

| Path | Bad places let through |
|---|---|
| Tilly's picks for a Plan, first run and "More ideas" | 0 |
| The Explore request behind them, and its "closest" list | 0 |
| Pitch a spot ideas | 0 |
| Let Tilly pick, the offer | 0. With only bad places left it says there is nothing |
| Let Tilly pick, the confirm | **All three statuses go through** (minor 1) |
| For You, Nearby, Right now (opening soon and closed for now, index refreshed) | 0. The open test place did not show on Right now either, so that one proves little |
| Tilly's chat, a fresh answer | 0 opening soon |
| Tilly's chat, a saved answer | **Opening soon goes through** (minor 2) |
| Tilly's chat with the live web on | **Closed goes through** (minor 3). Opening soon: 0 |
| Tilly's chat, events | **Events at a closed venue go through** (minor 4) |
| Similar venues after a failed booking | **Opening soon goes through** (minor 5) |

Asked for by name, a place opening soon is still shown, with "Opening soon: check the date before you go." That is on purpose and is right.

## Findings

1. [minor] `apps/api/src/modules/plans/tilly-pick.ts:224` (`addConciergePitch`). **Confirming "Let Tilly pick" can lock a Plan on a place that has closed.**
   - The confirm step checks that the place is listed, not its status. An offer lasts 15 minutes.
   - Run: offer made, status changed, then the tap. All three statuses gave a created, locked Plan at that place.
   - Older than this branch. Round 1 read it and did not count it. Minor because the status must change inside those 15 minutes. The result is bad when it does: friends are invited to a closed place.
   - Fix: refuse the two closed statuses and `opening_soon` there, and give a fresh offer, as the step already does for a hidden area.

2. [minor] `apps/api/src/modules/ask/stream.ts:103` (`stillShowable`). **A saved answer can show a place that has not opened, with no notice, for up to 12 hours.**
   - Run: ask, set one place to opening soon, ask again. The place is still there, and its cautions are empty.
   - The builder's hand-over says this can happen. It does not say the notice is missing.
   - Fix: drop `opening_soon` there, unless the person named the place. Then add the notice.

3. [minor] `apps/api/src/modules/ask/catalog.ts:297` (`findByName`) with `services/agents/src/finder/router.ts:894`. **With the live web on, Tilly offers a place we know is closed as a new find.**
   - The name look-up skips closed places. So a web page that still lists one looks like a new place: it is shown with no caution, and sent to staff as new.
   - Run with made-up web pages: closed for now and closed for good were both offered. Opening soon was not, because this fix covers it.
   - No harm today: the live web has no key and is off. **Fix it before the search key goes in** (the plan holds that for 3 January).
   - Fix: let the look-up return closed places with their status, and leave them out in `placeCandidate`, as this fix does for opening soon.

4. [minor] `apps/api/src/modules/ask/catalog.ts:427` (`eventsByIds`) and `stream.ts:107`. **Tilly's chat offers an event at a venue that has closed, with no caution.**
   - Both check that the venue is listed, not its status. Run: closed for now and closed for good were both offered. At a venue opening soon the notice is shown.
   - It cannot become a Tilly pick for a Plan: those are places only. Older than this branch.
   - Fix: leave out events at a venue closed for good. For one closed for now, leave out or add a caution.

5. [minor] `services/agents/src/booking/agent.ts:1049` (`findAlternatives`). **After a failed booking, a similar venue can be one that has not opened.**
   - Run on the made-up venues: the first of three, set to opening soon, was still offered. The builder named this gap from reading.
   - No harm today: no app code uses this booking agent yet. Fix: one line with `isNotOpenYet`, before it is wired in.

6. [minor, open from round 1, finding 2] The third-pick fix is on a path the app does not use. The new hand-over now says so.
7. [minor, open from round 1, finding 3] The engine's note for a place with no area would be lost in `tillyCandidates`. No caller sends notices today.
8. [minor, open from round 1, finding 4] A place stays out of picks after its opening day until staff change its status. Now true of more paths, and still the safe side.

## Limits

- The ranking engine, the database and the group check are not touched by the fix. Round 1's comparison of the engine still holds.
- Old and new code on the same made-up database: 108 Explore requests mixing area, kind, diet, allergy, no alcohol, budget, age 16 and group size. 45 gave cards.
  - Cards added: **0**.
  - Cards removed: 169, every one a place opening soon.
  - Closed or opening-soon places on the new cards: 0.
  - Counts of what was left out: the same on all 108.
- The two later checks (`rank`, `savePicks`) each refuse one more status and allow nothing new.

## The line for STATUS.md

The builder's line starts "no pick or Tilly suggestion includes a place that has not opened". Minors 1 and 2 make that too strong. Suggested: "no new pick or fresh Tilly answer includes a place that has not opened; still open: the Let Tilly pick confirm step and saved answers."

## Rules

- 12 files changed, all in scope. No migration, workflow, personal data or secret. Commits carry no AI credit.
- The branch name breaks rule 8. Rename at landing, as the hand-over says.

## Not counted

- `plans/repeat.ts:197`: repeating an old Plan suggests its last place if it is listed, whatever its status. A person's own choice, older than this branch. Read, not run.
- The one failing test: `ask/test/level1.test.ts`, "with every free host at its limit". The Ask is now read by rules first, so no host is called, and the test still expects three calls. It fails the same on the start point and on `main`.
- Merging this branch into today's `main` still conflicts, as the first hand-over said. That belongs to pf20's landing. After it, run the tests below again.

## Tests run

The new and changed tests on the code before the fix, so each failed first:

- `services/agents`, `not-open-yet`: `Tests  2 failed | 1 passed (3)`
- `apps/api`, `picks-minors`, `pitches-candidates`: `Tests  4 failed | 6 passed (10)`
- Ask module, the changed test: `Tests  1 failed | 32 skipped (33)`

On the fix:

- `packages/ranking`, `engine-minors`, `engine`, `today`: `Test Files  3 passed (3)`, `Tests  56 passed (56)`
- `services/agents`, all of `test/`: `Test Files  48 passed (48)`, `Tests  2186 passed (2186)`
- `apps/api`, picks, pitches, plans, engine paths, today, scenarios and the plans contract: `Test Files  36 passed (36)`, `Tests  468 passed | 10 expected fail (478)`
- `apps/api`, the whole Ask module, fresh database: `Test Files  1 failed | 9 passed (10)`, `Tests  1 failed | 91 passed (92)`. The start point gives the same line and the same failing test
- 50-ask set, before and after: `Total: 44 of 50 pass (88%)`, `Swahili, Sheng and mixed: 11 of 15; failure rate 26.7%`
- Type checks of ranking, the agents and the API: no errors. Lint of the changed files: no errors.

An earlier run of the Ask module on a database already used by other tests gave `Tests  12 failed | 80 passed (92)`. Eleven of the 12 came from leftover rows: they pass on a fresh database.

The database was a real local one built from all 130 migrations. The scratch checks were deleted, not committed. Not run: the rest of the API suite, the apps, GitHub Actions.
