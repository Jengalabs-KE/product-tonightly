# pxwaage-chk: first review of the WhatsApp age question

Status: finished
Model and effort: as set in the brief's header line, not changed during the session.
Report: `.review/pxwaage-chk.md`

## Result

- Reviewed `whatsapp-age-confirmation-n470te` at `b7438b81e`, merged locally with `origin/main`, not pushed. `main` moved twice meanwhile: `40d5c1d1a82c46126403e460932bde377ed7e7df`, then `909259897b0b1d202d52b325b6d4cbda6399f0d0`, then `1a34c5bd438a3c882160a0659b633ad677c3f336`. Only web files changed, so the web tests were run again.
- **One merge conflict with today's `main`**, in `apps/web/src/consumer/plan/PlanHome.tsx`. Keep both sides; the exact lines are in the report under "Before landing".
- Blockers 0, majors 0, minors 5.
- **The 18+ rule is not weaker.** No answer, "Not now", typed words and "No" all leave the place blocked.
- **Needs Nilay's yes before landing:** the organiser is now told that an age answer is missing, and can often work out whose, in a plan of any size. The earlier pxage checks did not allow that. The brief asked for it, but `DECISIONS.md` does not record it.
- **Old, not from this branch, suggested major:** an event with no age limit of its own does not take the 18+ limit of its venue, against `DECISIONS.md` row 7. It needs its own task before launch.

## What changed

Only this file and `.review/pxwaage-chk.md`. No code.

## Tests run

Made-up data, databases built from the 143 migrations. The full table is in the report.

- WhatsApp service: `Test Files  29 passed (29)`, `Tests  877 passed (877)`
- Contracts: `Test Files  26 passed (26)`, `Tests  358 passed (358)`
- API modules, each with its own settings:
  - whatsapp: `Tests  89 passed (89)`
  - whatsapp offline: `Tests  29 passed (29)`
  - ask: `Tests  118 passed (118)`
  - takes: `Tests  143 passed (143)`
  - seen: `Tests  20 passed (20)`
  - advisory: `Tests  39 passed (39)`
  - consents: `Tests  31 passed (31)`
  - editorial: `Tests  6 passed (6)`
  - freshness: `Tests  20 passed (20)`
- API main suite, three parts:
  - `Tests  616 passed | 1 expected fail (617)`
  - `Tests  2 failed | 612 passed | 9 expected fail (623)`
  - `Tests  658 passed (658)`
- Web, on the newer `main`: `Tests  2497 passed (2497)`; `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB.`
- Phone: `Tests  1 failed | 2095 passed | 2 skipped (2098)`
- Type checks: API, WhatsApp service, contracts, web, phone: no errors. Lint on the changed files: no errors.

The 3 failures are old: one late-close test and one phone snapshot fail the same on `main`; one more late-close test failed once in 4 runs, a race in its own set-up.

## Done when

- First review, high risk, report only: yes.
- The 18+ rule is not weaker, no answer is not confirmed: yes, tried on a real database.
- Merged locally with `origin/main`, not pushed, shas named: yes.
- Tests of each changed package: yes, all five in full.
- All API module tests with their own settings: yes, all nine pass.
- Type checks: yes, all pass.
- Counts and the tests line at the top of the report: yes.
- No steps to abuse anything: yes.

## Known limits

- No real WhatsApp message was sent. The web and phone lines were not looked at by eye.
- Tests ran between 20:52 and 21:15 Nairobi time. The late-close tests give other results at other hours.

## What is left

- Nilay: findings 1 and 5 in the report.
- The landing: resolve the one conflict as the report shows.
- A small fix for findings 2, 3 and 4, before or after landing.
- Own tasks: the event age limit; the three unsteady or out-of-date tests.
