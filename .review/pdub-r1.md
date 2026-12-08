# Review: pdub, round 1 (in progress)

Reviewer: fresh session, opus, effort high. Branch reviewed: `origin/oracle/pdub` at 3ca55ece against `e85520bc`.

Round: 1
Findings: 1
Blockers: 0
Majors: 1
1. [major] design/prototype-v3-data/screens-tiers.js:24 The free-tier limit stops the 13th person voting ("on a free plan they say Going or Can't instead of voting"). That keeps a member of the group out of deciding, which breaks "a limit never blocks making, joining or deciding a plan" and contradicts the B2 decision row (`docs/business/08-business-model.md` v2 on oracle/pbb1, section 7: "never to who can join, vote or decide"; the cap is on the people Tilly messages, 15 free and 40 Plus). The README does not say it contradicts that row; it calls the choice safe. Fix: redraw `plan-people-near` and `plan-people-limit` around "Tilly sends reminders to up to 15 people; everyone still votes; the organiser shares the link", and update the comparison, `me-plus`, `plus-upgrade`, journey 5 and open question 2.
Tests: not run yet
Verdict: fix needed
