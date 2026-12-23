Round: 1
Findings: 4
Blockers: 0
Majors: 0

Reviewed: `oracle/pfe2ec` (f2cb9674a) against its base 098a9d0b7. Tests ran on the branch merged with `origin/main` at ce05c6e89,
in a throwaway copy, made-up data only. Counted test runs were done one list at a time with one browser. The one exception is part
of the Ask-by-hour check (Wednesday to Sunday hours), which ran while the server was busy; it gave answers, not failures.

1. [minor] apps/web/src/consumer/e2e/specs/f03-report-claim.spec.ts:77 The old test had found a real page fault, and the new wait steps around it. The hand-over says the old thank-you shows "for a fraction of a second". It does not go away. Input: send a report, close the sheet, press "Report a problem" again after 0, 150 or 300 ms. In all three, 4 s later the sheet still showed the old answer and no form. After 600 ms it was right. Cause: `ReportForm` keeps its state while the sheet slides away (`PlaceActions.tsx`, "Mounted only while the sheet is open" is no longer true); "Claim this page" is built the same way (read, not run). The person must close it and open it again. The page fault is older than this branch. Smallest fix here: correct the hand-over line and give the fault an owner. Page fix: a new `key` on the form each time the sheet opens, then drop the wait.
2. [low] apps/web/app/(guest)/_e2e/guest-real.e2e.ts:66 "Each failed before its fix" did not show for this file: the old version passed 20 of 20 on the same build. It is a race, so the wait is sensible and removes no check. The new comment says a tap can be lost if the guest leaves while "Saving" shows; the hand-over does not list that as a risk for guests. Smallest fix: say both in the hand-over.
3. [low] apps/web/src/consumer/e2e/playwright.config.ts:61 With no settings the config still uses port 5180 and reuses whatever answers there. On the shared server that is another running site, so a plain `e2e` run would test that site and could send it sign-in requests (read from the config, not run). Older than this branch, but the job met it and changed the line above. Smallest fix: `reuseExistingServer: false` for the web server, or a default port that is free on the server.
4. [low] apps/web/app/(guest)/README.md:125 The run steps still set `GUEST_PARTY_MOCK=1`, and line 143 says it turns on a party mock. The party page no longer reads it. The steps still work. Smallest fix: remove the setting from both lines and add `--api` to line 127.

## Each point of the job's brief
| Point | Result | Input used |
| --- | --- | --- |
| Home test, both sizes | done | new passes, old fails |
| Ask test, both sizes | done | asked the API with the clock moved to 03:00 Wed, 00:30, 02:00, 04:30 Mon: "tonight" finds nothing, "this weekend" finds picks each time. Also right at 09:00 Wed, 10:00 Sat, 20:00 and 23:30 Sun, 05:30 Mon |
| Event with no ticket link | done | new passes, old fails, both sizes; the link's address is now checked, which is stricter |
| Report test | done, cause understated | finding 1 |
| Group plan, New plan to a locked place | done | new passes 7 of 7; old fails at Square up. 3,000 with a 10% tip gives 3 x 1,100 |
| Guest page on the real API | done | new 20 of 20; old also 20 of 20 (finding 2) |
| Journey, `createAccount` | done | 16 of 16 on the merged tree, one browser |
| Venue walk | done | new: 10 checks. Old: "member got 404" on the listing. Still wants 403, now from the real API |
| Party walk | done | new passes, old fails. With the host refusing the guest, the walk fails as it should |
| Weight limits untouched, still red | true | JS 286 to 317 KB (limit 270) on all six pages; total 443 to 556 KB (limit 450), over on five |
| Every red test has a cause and an owner | done | two rows; the owners are suggestions |
| Only allowed files, no page code, no check deleted | true | 10 files: tests, one test config, one hand-over |

The Square up check no longer presses "Work it out" because that button is gone; the same sum is still checked.

## Not run here
- The dev-server cause given for the slow-phone failures. I ran the old tests on a production build only.
- The guest list on the mock, the i-decide list, `tests/e2e/web` and the old guest walk `flow.mjs`: the branch does not change them. Their results are the job's own.
- The job's "run twice" claim, beyond one counted run of each changed list.

## Merge
Clean with `origin/main` at ff1ab6e55; git joins `tests/journey/support/steps.ts` by itself, nothing to resolve. Main moved
from ce05c6e89 to ff1ab6e55 during the review. In web and test files that is `Decided.tsx`, two unit tests and
`faults.journey.ts` (F7 and F9 now fixed). None is a file of this branch, and the journey was not run again on them.

## Counts
Journey `16 passed`. Consumer: every new test and the small-phone tests passed; red were 7 old versions, the weight test and my
own probe (its selector was wrong after the fourth measurement). Guest `40 passed` (20 new, 20 old). Lint clean on the changed
web files; no type error in `steps.ts`.

Tests: pass
Verdict: minors only
