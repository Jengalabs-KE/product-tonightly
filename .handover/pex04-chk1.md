Status: finished
Model and effort I ran as: fable, high
What I did: Reviewed pex04 round 1 at 8f4997db (`origin/oracle/pex04-seeds1-mac`): read all 68 rows, attacked the new validation rule with made-up rows, ran the two targeted tests, and spot-checked 12 rows against the live sites, logged out.
Report: `.review/pex04-r1.md`. Nothing in the work was changed.
Verdict: fix needed (Round 1; Findings 14; Blockers 1; Majors 2; Tests: pass)
Tests run and result: `timeout 900 python3 ops/tools/opscheck.py validate`: pass ("OK: 9 data files checked, 0 problem(s)"). `timeout 900 python3 -m pytest ops/tools/tests/test_opscheck.py -q`: pass ("18 passed in 0.05s"). Both run on the work's own copy at 8f4997db.
What is left or risky: The list is not ready for pex11: 34 of 68 rows have no feed address, 31 different addresses at most can be read, and pex11 needs 40. Several rows name the wrong organisation or a wrong page (row 46 now redirects to an unrelated domain). A fix part is needed, then round 2. It merges cleanly into main (761daea1) but should not be merged yet. Not checked: the other 56 rows live; the terms of use of Meetup (its terms page answered 403) and Luma; row 25's iCal link (the site answered 403, so I stopped on that host).
Main findings in one line each: (1, blocker) the done line is met by row count only and pex11 cannot reach 40 sources; (2, major) rows 22, 37, 40, 42, 46 and others are the wrong organisation or not a Nairobi events source; (3, major) 11 "events page" links are a form, a news article, room-hire pages, a single event or another company's site.

## Founder said
nothing
