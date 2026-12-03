# Hand-over: puiplan-rev2 (review round 2 of the UI plan)

Status: finished

Model and effort I ran as: fable, high

## What I did

Reviewed round 2 of `design/PLANSY-UI-EXPLORE-2026-12-03.md` at `2550112e` (the fix is `68ed919e`). Report only; nothing was fixed. The report is `.review/puiplan-r2.md`.

**Result:** Round 2, 8 findings, 0 blockers, 2 majors, `Tests: pass`, `Verdict: fix needed`.

- All 16 round 1 findings are **fixed as asked**, each checked against its source (the report's table has a plan line and a source line for each). The blocker (the hold drawn against GD-5) is gone: no row builds or draws a hold.
- Both round 1 test failures now pass (the two names are labelled a shot and a kit helper; `AskBar.tsx` is marked new).
- The fix brought two new majors:
  1. **Booking now waits behind 33 rows of two other plans.** `pui19` is after `pui14` and `pui18`, which are after `pex111` and `pex109`. So `pui19` to `pui23`, `pui25`, `pui40`, `pui14` and `pui17` all wait for the Explore server chain plus `pex44` to `pex48` and `pex105` to `pex109`. The plan's "What waits" list does not say so, and the wait is not needed.
  2. **The "talked about" page and shelf have no data.** The plan says they are built on pltrend's contract, but that contract has no time window, no buzz label, no source and no link, and on `main` no contract or API file carries buzz at all. `pui38` and `pui39` also remove "Trending now" (a different score) with no question for Nilay.
- Five minors and one low: shared files that After does not order; four booking lines against the source; the quick re-vote's name and time (K18 says 20 minutes, "Quick re-pick"); "Plan this" on the thing-to-do page has no owner; three new rows are too large and Q8's cost is low; small wording.
- The fix's own choices, judged in the report: pills are sound; keeping the quick re-vote is right but its name and time are not; `pex109` and `pex142` as owners is right but is what causes major 1; the proposed cancelled words are fine but "The crew is told at once" and the fixed "9:00am" are not.

## Files changed

- `.review/puiplan-r2.md` (new)
- `.handover/puiplan-rev2.md` (new)

Nothing was pushed (this session's rule: commit only; the orchestrator reads the folder). No `claude/...` branch was assigned or made; the step 0 "early test push" was a commit of this file with `Status: started` (`3693da76`).

## Tests run and result

Document checks only, with one script kept outside the repo (`/tmp/claude-1001/s/722989890198/scratchpad/checks.py`) and plain `git` and `grep`. No installs, builds, package tests or servers. The full output is pasted in the report under "Document checks".

| Check | Result |
| --- | --- |
| Row ids in block 133 are each once and match the total (`grep -c "^\| 133\."` gives 39) | pass |
| Every After id is a row or a named outside row; no cycle; no later wave | pass |
| Every prototype id in part 1 is a screen id, or labelled a shot or kit helper | pass |
| Every Owns path is on `origin/main` or marked new or from a branch | pass (63 on `main`, 0 missing) |
| `grep -n -i "claude"` prints nothing | pass |
| The tracker table covers every state in `BOOKING_STATES` (24 and 24; source text equals `TRACKER_TEXT`) | pass |
| Only the fix's two files changed (`git diff --name-only 49e948e2 2550112e`) | pass |
| Only this part's two files changed (`git diff --name-only origin/oracle/puiplan HEAD`) | pass: `.handover/puiplan-rev2.md`, `.review/puiplan-r2.md` |

## Known limits

- I read the whole corrected plan, not only the diff. The fix rewrote most of the file, so the diff (139 KB) was the larger read.
- I opened one shot (`re-plan-light.png`). Finding 16's facts about the `explore` shots rest on round 1.
- Paths marked from `pex30`, `pex34` and `pex35` exist on no branch yet; I checked them only against those rows' Owns in the Explore plan.
- The row counts in major 1 come from the After columns of the Explore plan and the engagement plan as they stand on their branches today.
- All needed sources could be read; none was gone.

## What is left or risky

- A fix part is needed for majors 1 and 2. The brief says round 2 is the last full round, so that fix gets one targeted check.
- Major 2 needs a decision that is Nilay's: does "Trending now" (pltrend, published by a person) stay beside "What people are talking about", or does the new shelf replace it? And it needs a server row no plan has yet (buzz on the place and event replies, the sheet's sources, a list with a time window).
- Major 1 touches the order of two other plans. This plan edits neither; the scribe or the next planning session should see the report before the rows go into the build plan.
- One mismatch sits outside this plan and should go to the booking design: the agent on `oracle/p10b29-rev2-mac` sends a head-count note for a change of 1 or 2 with no new tap (`DESIGN.md` T49), while `plan/12` says a change of 1 is never sent and 2 or more needs a tap (finding 4c).

## Founder said

nothing
