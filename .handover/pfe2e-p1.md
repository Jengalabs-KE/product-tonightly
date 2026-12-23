# pfe2e-p1: old browser tests that fail on main

Status: finished

Model: Sonnet (claude-sonnet-5-6), effort medium. Run: pfe2e-p1-a1. Branch: oracle/pfe2e-p1-a1. Not pushed.

Starting point: the branch was made at 76cfb9e5c (16 commits behind origin/main, none of its own). The order says
start from origin/main, so it was moved to origin/main 098a9d0b7 with `git reset --keep` before any commit.
My own work is `098a9d0b7..HEAD` only. Only test files, one test config and this file changed; no page code.

## Founder said
(nothing typed by Nilay; the messages in this window were the orchestrator's)

## Results, each list run twice on this branch
| List | First | Second |
| --- | --- | --- |
| consumer web (`apps/web/src/consumer/e2e`: desktop, low-end, weight) | `33 passed`, `1 failed` (weight) | same |
| guest, mock API | `64 passed` | same |
| guest, real API (with i-decide) | `24 passed` | same |
| journey (`tests/journey`) | `16 passed` | same (10 of the 16 are known faults, expected to fail) |
| `tests/e2e/web` | `14 passed`, `101 skipped` | same (the skipped are `fixme` stubs) |
| venue walk `(venue)/_e2e/f10.mjs` | `10 checks` passed | same |
| party walk `(guest)/_e2e/party.mjs` | `PASS` | same |
| guest plan walk `(guest)/_e2e/flow.mjs` | failed: no "Send code" | same |

## Failures on main, their cause and what was done
All were test faults or test set-up. Each failed before its fix.

| Test | Cause | Done |
| --- | --- | --- |
| f02 home, both sizes | "Events tonight" heading went when pb3 made home the Today feed | checks the events row and an event card |
| f02 Ask, both sizes | Depends on the hour: before places open, "tonight" shows "Closest we have" | asks about this weekend |
| f03-place-page, event page | Depends on the hour: the first listed event may have no ticket link | opens a listed event that has one, checks the address |
| f03-report-claim, reports once | Reopened the sheet while it was still sliding away | waits for it to go |
| f03-report-claim, all four low-end | A slowed phone never goes quiet on the dev server | config builds and serves production |
| f04 group plan, lock step | Square up is now the night screen: no "Work it out", no tip by default | picks 10%, reads the live shares |
| guest-real.e2e, Simple mode | Reloaded before the tap was saved | waits for the saving line to go |
| journey, 13 of 16 | Signed-out `/plans` has its own box, not `account-ask` | looks in either box |
| venue walk, member refused | Listing moved to the real API (ps2010); the mock answers 404 | asks the real API, still wants 403 |
| party walk | Party page moved to the real API; the mock party is gone | makes a real party; the host lets the guest in |
| consumer config | Web port fixed at 5180, which another program holds here | follows `TONIGHTLY_WEB_URL` |

## Still red
| Test | Cause and proof | Owner (suggested) |
| --- | --- | --- |
| `weight.spec.ts` (only runs with `E2E_PROD=1`) | Pages are over its limits: JS 284 to 315 KB against 270; total over 450 KB on five of six pages (`/ask` 427). Limits not touched | page weight row (follow-up to PF26) |
| `(guest)/_e2e/flow.mjs` | Old: `/p/<code>` now opens the no-sign-up guest page. The phone-code page it walks shows only if the API has no guest routes | guest page row (B19 area): rewrite or retire. `guest-real.e2e.ts` covers joining and voting, not this walk's get-the-app prompt or load and time budgets |

PF26's 300 KB first-screen check measures something else; it was not re-run here.

## The order's "Done when"
- Full list run twice with the same result: yes, the results table.
- Ordinary voting plan walked from New plan to a locked place: yes, `f04-group-plan.spec.ts` passed in both runs.
- Every test still red has a cause and an owner: yes, the two rows under "Still red".

Already fixed on main (skipped): the f04 "Phone number" label; the locked-plan case in guest-v2.
One timeout: i-decide desktop light, once under load; passed alone (22.6 s) and in both full runs.

## Main has moved
origin/main changed `tests/journey/support/steps.ts` (pf35trimc, `memberVote`): other lines than mine. It also
added `(guest)/_e2e/my-data.e2e.ts` (pfgdel) and changed `faults.journey.ts`. None of these were run here.
Main was not merged.

## Seen, not changed
- The guest mock config and the consumer config reuse any server already on their ports. Another session's
  server on 5188 made 20 guest tests fail once; with free ports all 64 passed.
- A report sheet reopened while it is still closing shows the old thank-you for a fraction of a second.
- `(guest)/README.md` still says to start the party walk with `GUEST_PARTY_MOCK=1`; the walk now needs `--api`.
- `fastsetup` has no database set up for this project; own databases on the local Supabase stack were used
  and dropped. `tonightly_journey_test` (the repo's shared journey database) was left in place.

## STATUS.md lines for whoever edits it (not edited here)
- Line 75: "the last step of the group-plan browser test is out of date" is fixed.
- Line 143: the old browser tests in PF13 are fixed or were already fixed. Red now: page weight and the old
  guest plan walk.
