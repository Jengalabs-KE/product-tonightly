# pxneedskept5-test: test run of `mac/food-needs-kept` at 528b78ab9

Run on 24 Dec 2026. No code, test or snapshot changed. Shared packages built first.

## Result

**4 phone tests fail.** Web, API, contracts, type checks and lint pass. The server part was tested on a local database.

| Step | Result |
| --- | --- |
| needsAnyOrder alone | 12 of 12 passed |
| Phone: onboarding, settings, me | 4 failed, 395 passed (399) |
| Phone: all tests | 4 failed, 2556 passed, 2 skipped (2562) |
| 10 runs under load | the same 3 failures in every run, no other failure |
| Web: five named files | 85 of 85 passed |
| Web: all unit tests | 2925 of 2925 passed |
| API: eight files | 86 of 86 passed |
| packages/contracts tests | 378 of 378 passed |
| Type check: contracts, api, web, mobile | all passed |
| Lint: 22 changed code files | passed |

Snapshot differences: none. The work tree was clean after the runs.

The two failing files were also run on the base commit 845407c87 (main): 73 of 73 passed. So the failures come with the branch.

## Failures

Each failed the same way in every run that included it.

### 1. `src/features/me/__tests__/screens.test.tsx`
"Settings and privacy > food details changed on another device are shown before anything is saved over them; a save that was kept without an answer is called saved"

This test is new on the branch. Line 669, `press(await screen.findByText("Peanuts"))`.

- Expected: an element with the text `Peanuts`.
- Received: `TestingLibraryElementError: Unable to find an element with the text: Peanuts.`
- Page text at that moment: `Allergies, diet and faith | Diet and faith | None saved | Allergies | None saved | Edit | Never shown to friends or venues, and never used for ads. Always tell staff about allergies when you order.`

This test is not in the load step.

### 2. `src/features/onboarding/__tests__/twoPeople.test.tsx`
"two people in turn > limits still waiting to be saved are not saved for the next person" (line 56)

- Expected: `router.push` not called with `["/moved"]`.
- Received: 1st call `["/moved"]`. Number of calls: 1.

### 3. Same file
"one person who changes their answer > a slow yes never lands after the no that followed it" (line 160)

- Expected: an element with the text `Halal`.
- Received: `Unable to find an element with the text: Halal.`
- Page text: `Three quick taps | So we can filter places for you. Always tell the venue about an allergy. | Checking your food needs… | Food needs | Allergies are health facts: kept private, used only to filter. Other people see a count, never who set what. | Most I'll spend each (KSh) | 1,000 | 2,000 | 4,000 | No limit | Can't travel to | Westlands | Kilimani | Lavington | Karen | CBD | Kileleshwa | Parklands | Gigiri | South B/C | Anywhere is fine | Your limit and areas count in every plan. Change them any time in Me, Spending and travel. | Done`

### 4. Same file
"one person who changes their answer > what a no cleared does not come back with a later yes" (line 177)

- Expected: an element with the text `Halal`.
- Received: `Unable to find an element with the text: Halal.`
- Page text: the same as in failure 3, with `Skip` at the start.

In 3 and 4 the page shows "Checking your food needs…" and no food choices. This run did not check whether that is intended behaviour or a defect.

## needsAnyOrder time per test

It never failed, so there is no seed or step list to copy.

| Set | Alone, idle | Load run 1 | Load run 5 | Load run 10 |
| --- | --- | --- | --- | --- |
| 0 | 4.7 s | 8.8 s | 8.9 s | 8.2 s |
| 1 | 3.4 s | 6.4 s | 6.5 s | 6.0 s |
| 2 | 3.7 s | 6.8 s | 7.0 s | 6.6 s |
| 3 | 4.2 s | 6.6 s | 6.8 s | 6.8 s |
| 4 | 3.8 s | 6.1 s | 5.4 s | 5.5 s |
| 5 | 3.6 s | 6.0 s | 5.3 s | 5.0 s |
| 6 | 3.8 s | 6.6 s | 6.0 s | 6.3 s |
| 7 | 3.2 s | 5.6 s | 5.3 s | 5.2 s |
| 8 | 3.8 s | 6.4 s | 5.6 s | 6.1 s |
| 9 | 4.0 s | 6.1 s | 5.7 s | 6.3 s |
| 10 | 4.0 s | 6.3 s | 6.2 s | 6.4 s |
| 11 | 3.6 s | 5.5 s | 5.1 s | 5.1 s |

The time limit per test is 30 s. The whole file took 67 s alone.

## The 10 runs under load

Files: needsKept, lostAnswer, twoPeople and onboarding screens. needsAnyOrder was added in runs 1, 5 and 10. The machine has 4 processors; one load process kept 4 threads busy and was stopped by its process id.

| Runs | Count line |
| --- | --- |
| 1, 5, 10 | 3 failed, 95 passed (98) |
| 2, 3, 4, 6, 7, 8, 9 | 3 failed, 83 passed (86) |

## Database note

`scripts/db-start.sh` stopped on this machine (Docker 29.10.2) when its network did not exist yet: "network supabase_network_tonightly not found". The likely cause is that the failed `docker network inspect` also prints an empty line, so the value is not exactly `missing`. The network was created by hand with the same localhost-only option, and the script then worked. The API tests built their database from 164 migrations.
