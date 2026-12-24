# pf24load-fix1

Status: finished
Model: the one the brief set (name left out of pushed files, repo rule 8). Effort: medium.
Start: `origin/claude/pf24load-chk-review-19qf9b` at `d41f6e3de`. `origin/main` (`1c6f4ed8b`) was already in it, so the merge added nothing.

## What changed

- **M1, web home rows:** a made-up venue's card shows the "Made-up venue" badge (`TodayRows.tsx`).
- **M1, phone:** "Made-up venue" is its own line on list rows (For you, search, feeds), cards in a row, Today cards and Tilly's picks, with low data too. The last two also cut names to one line, so they are covered beyond what the review named.
- **Test comment** in the pf24load test now says what is true.
- **m1:** the guide now says the plan's headline no longer names a removed venue. The pages are unchanged.
- **m2:** the command refuses a `TONIGHTLY_ENV` other than local, test, staging, empty or unset (production is still refused with its own message).
- **m3:** the three Karen venues start nearer the centre the web's filter uses.
- **m4:** a venue somebody reported is kept hidden on take-away. Guide updated.
- **m5:** the builder's hand-over no longer names a model tier.

No database step.

## Tests run

Each new test failed first, then passed. Full suites not run.

```
API   test/integration/pf24load-made-up-venues.test.ts, test/venue-guard.test.ts
      Test Files  2 passed (2)     Tests  92 passed (92)
Web   today.test.tsx, today-states.test.tsx, plan/_tests/made-up-venue.test.tsx
      Test Files  3 passed (3)     Tests  19 passed (19)
Phone madeUpLabel (new), holdMenu, screens, pressFeedback, cardPhoto, feedsScreens,
      lowDataOneSwitch, all of features/tonight/__tests__
      Test Files  14 passed (14)   Tests  222 passed (222)
Type check: api, web, mobile: Done. ESLint on the changed .ts and .tsx files: no output.
Web first-screen: 67 measured, 0 over 300.0 KB; biggest /plans/… at 298.4 KB.
```

API tests ran on a local throw-away database.

## Done when

| Line | State |
| --- | --- |
| Start from the review branch and merge main | Done |
| M1 fixed on web home rows and phone For you rows, 320 px too | Done in code and tests. Not looked at on a screen at any width |
| Wrong test comment corrected | Done |
| Minors of a line or two fixed | m1 (guide), m2, m3, m4, m5 done. m6 (branch names) is for landing |
| A test that failed first | Done: web, phone, m2, m3, m4 |
| Tests of changed files and neighbours; type checks; first-screen | Done, above |

## Known limits

- The label was not checked by eye. It is a short line or badge of its own, not part of the name, so cutting the name can't cut it.
- A Take card about a made-up venue ("On …", one line on the phone) can still cut "(demo)" off. Not in the review, not changed.
- m1: the web headline still reads "The winner" and the phone "No longer listed" after take-away.

## Left

- Land under a clean branch name (m6): this one also breaks decision 146.
