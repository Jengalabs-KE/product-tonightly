Round: 2 (check of the first fix)
Blockers: 0
Majors: 0
Minors: 6 (all from round 1, none new)
Tests: pass for everything the fix touches. The cost map test still fails here; that comes from older `main` code and is already repaired on `main`.
Lint: pass

# pf20m: check of the first fix

Checked: `origin/claude/pf20m-fix1-bv3x4v` at `cd0e35062`, as it is. `main` was not merged. Compared with the build branch at `b19859971` (10 files changed, 2 of them reports).
Reviewer: a session that wrote neither the code nor the fix. Report only, nothing fixed. Made-up data only.

**Verdict: both majors are closed, lint passes, and the fix broke nothing I could find. Ready to land once pf20 is on `main`.**

## The two majors

1. **"How was it?" disappeared from Activity at 9pm: closed.** `services/notify/src/api.ts:143` leaves `review_nudge` out of the expiry filter.
   - Proved with the real 10am job on a test database. The ask is listed at 8:59pm, at 9:01pm, the next morning and three days later. It can still be opened, and stays in the list as opened.
   - The new test is a true one: put on the code before the fix, it fails because "How was it?" is missing. With the fix it passes.
   - Other expired messages still leave the list: the same test covers an old alert and a passed reminder.
   - An ask that was never sent before 9pm is still dropped and not listed, as before.

2. **Lint failed in `contracts` and `agents`: closed.** The unused `MONTHS` and `formatKes` are gone. Nothing else in those two files changed. Lint is clean in all 11 packages I ran.

## Finding 3, fixed in the same go

**WhatsApp said "Ideas for Saturday": closed.** It now says "Ideas for this weekend with…" in the catalogue, the plain-English pack and the file for Meta. I rebuilt the pack from the catalogue and got no difference. The variables, consent and category are unchanged. No product code still has the old words. Some product documents do (for example `docs/product/22-habit-loop.md:324`); no person sees those.

## Still open from round 1 (minors, not in the fix's brief)

The fix did not touch these. Details are in `.review/pf20m-r1.md`.

- 4: "about" is missing before some travel times and distances (U48).
- 5: "trending this week" is saved on a pick for good (U42).
- 6: the site's terms page still says "data we buy" (U60). Legal text: Nilay decides.
- 7: two old lines are left on the phone (U29, U62).
- 8: "Seen in a source 3 Dec" never shows the year.
- 9: some tests read the source file and not the page.

## What was run

| Check | Result |
| --- | --- |
| Lint: contracts, agents, notify, whatsapp, API, admin, web, phone, huddle-engine, ranking, site | clean |
| Type checks: contracts, agents, notify, whatsapp, API, admin, web, phone | clean |
| contracts, all | `Tests 349 passed (349)` |
| notify, all database tests | `Tests 107 passed (107)` |
| notify, all unit tests | `Tests 1 failed \| 275 passed (276)`: cost map |
| whatsapp, all | `Tests 2 failed \| 866 passed (868)`: cost map, and one timeout, see below |
| agents, all | `Tests 4 failed \| 2217 passed (2221)`: cost map |
| API: wiring2, route-table, screen-claims | `Tests 50 passed (50)` |
| phone: Activity | `Tests 7 passed (7)` |
| web: explore, activities, takes panel and screen-claims files | `Tests 235 passed (235)` |
| copy checker's own tests | `Ran 50 tests`, `OK` |
| The new Activity test on the code before the fix | `1 failed`, as it should |

The failures, and why they are not counted:

- **Cost map** (4 in agents; notify and whatsapp each run the same file as one test). It says `apps/api/src/lib/limits.ts` is not in the cost map. The same 4 fail on `main` at `bb73ac4fc`, the last commit merged into this branch. `main` repaired the test in `a632c975d`. With that repaired test file, the build branch gives `Tests 54 passed (54)`.
- **WhatsApp `people/machine.test.ts`**, one random-run test, passed its 5-second limit while five suites ran at once. Alone the file passes in under 2 seconds: `Tests 35 passed (35)`. The fix does not touch it.

Not run: the full web, phone, API and admin suites, the browser journey, the Playwright specs, a real phone, and a trial merge with today's `main`. The first review ran the full web and phone suites. Since then the only change that reaches them is one removed import and the Activity filter.

## Before landing

- pf20 must land first. Its own open findings were not checked here.
- After merging with `main`, run the cost map test once. It should pass.
- One thing to know, not a finding: the ask now has no time limit, as before this work. If the winning activity has since been taken off the list, it reads "How was last night?", and can be read days later. The web shows the message's age beside it.
