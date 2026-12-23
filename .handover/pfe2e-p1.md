# pfe2e-p1: old browser tests that fail on main

Status: started

Model: Sonnet (claude-sonnet-5-6), effort medium. Run: pfe2e-p1-a1. Branch: oracle/pfe2e-p1-a1.

Starting point: the branch was made at 76cfb9e5c (16 commits behind origin/main, none of its own). The order says
start from origin/main, so it was moved to origin/main 098a9d0b7 with `git reset --keep` before any commit.
My own work is `098a9d0b7..HEAD` only.

## Founder said
(nothing yet)

## Where it stands (not finished: second passes and the walk scripts are still to run)
On hold for the orchestrator's "go on" (order 39). Nothing of mine is running.

Full pass with all fixes ("two"):
- consumer web: `33 passed`, `1 failed` (page weight)
- guest mock: `64 passed`
- guest real API: `24 passed`

Other lists, one run each so far: journey `16 passed` (ten of them are known faults, expected to fail);
`tests/e2e/web` `14 passed`, `101 skipped` (`fixme` stubs).

To run: consumer and guest a second time, journey and `tests/e2e/web` a second time, and the three walk
scripts (`(venue)/_e2e/f10.mjs`, `(guest)/_e2e/flow.mjs`, `(guest)/_e2e/party.mjs`) twice.

## Failures on main, their cause and what was done
All were test faults. No page code changed.

| Test | Cause | Done |
| --- | --- | --- |
| f02 home, both sizes | "Events tonight" heading went when pb3 made home the Today feed | checks the events row and an event card |
| f02 Ask, both sizes | Failed at 04:45: Ask keeps to opening hours, so "tonight" shows "Closest we have" | asks about this weekend |
| f03-place-page event | Passed or failed by the hour: not every fixture event has a ticket link | opens a listed event that has one, checks the address |
| f03-report-claim, reports once | Reopened the sheet while it was still sliding away | waits for it to go |
| f03-report-claim, all four low-end | A slowed phone never goes quiet on the dev server; all passed on a production build | config builds and serves production |
| f04 group plan, lock step | Square up is now the night screen: no "Work it out", no tip by default | picks 10%, reads the live shares |
| guest-real.e2e, simple mode | Reloaded before the tap was saved | waits for the saving line to go |
| journey, 13 of 16 | Signed-out `/plans` has its own box, not `account-ask` | looks in either box |
| consumer config | Web port fixed at 5180, which another program holds here | follows `TONIGHTLY_WEB_URL` |

Already fixed on main (skipped): f04 "Phone number" label; the locked-plan case in guest-v2.
The ordinary voting plan is walked from New plan to a locked place by `f04-group-plan.spec.ts`; it passes.
i-decide desktop light timed out once under load and passed alone (22.6 s).

## Still red
| Test | Proof | Owner |
| --- | --- | --- |
| `weight.spec.ts` (needs `E2E_PROD=1`) | JS 284 to 315 KB against 270; total over 450 KB on five of six pages (`/ask` 427) | page weight row (follow-up to PF26); limits not touched |

PF26's 300 KB first-screen check measures something else; it was not re-run here.

## Seen, not changed
- The guest mock config and the consumer config reuse any server already on their ports. Another session's
  first-screen check on 5188 made 20 guest tests fail once; with free ports all 64 passed.
- A report sheet reopened while it is still closing shows the old thank-you (a fraction of a second).

## Notes for the next run
- Ports 5180 and 5187 are held by other programs: web 5181, API 5183.
- Own databases on the local Supabase stack: tonightly_pfe2e_web, _guest, _venue, _walk (drop at the end).
  Journey uses the repo's fixed tonightly_journey_test. `fastsetup` has no database set up for this project.
- Run scripts in `~/Work/run/pfe2e-p1-a1/`: `run-all.sh <label>`, `run-journey.sh <label>`, `run-walks.sh <label>`.
