Status: finished
Model and effort I ran as: sonnet, medium
What I did: Checked all 14 findings against main. Most were already fixed there. Added four lines to ops/messages/partner-feeds/README.md (no-to-reading, no-reply-is-not-yes, kept fields, click-total owner).
Files changed: ops/messages/partner-feeds/README.md, .handover/plmin7-fix1.md (no migration)
Wiring files touched: none

Findings:
1. fixed in part (README): README now lists what the reader keeps beyond the draft list (models.py Event). Which way to close the gap (widen the drafts or limit the reader) is the founder's call, so the drafts are unchanged. Left for Nilay.
2. already fixed (drafts say "share click totals once the beta opens"; README says no monthly report).
3. already fixed (all drafts name JSON, CSV or iCal and ask for a referral code; draft 6 offers the monthly email).
4. fixed here (README names who shares totals, when, and that the per-partner sum must exist before 1 March). The "From 1 March we count clicks" wording is not added; the drafts keep "once the beta opens", which is accurate.
5. already fixed (every draft has the stop line and [PLANSY LINK], listed in README; under 150 words).
6. already fixed (README rules cover log, hide in 24 hours, opt-out list, tell the founder, mailbox read daily).
7. already fixed (README Data rule uses repo rule 1 words and points to docs/product/08).
8. fixed here (two lines added under "Rules for every draft").
9. already fixed (sources README says 69 rows all have a feed address, automatic check, a person must open each row).
10. already fixed (no repeated feed_url, site_url or source_name; the row count is 69).
11. already fixed (the iCal rows are filed as ical; 2 ical rows; the Kenya Museum Society iCal note says it returned an empty body).
12. already fixed (every note starts "events" (21) or "press leads" (48)).
13. already fixed (Luma and Meetup notes say terms not read, Nilay decides, drop names; Kenyans.co.ke notes the conditions on use).
14. already fixed (a `university` kind exists; the Explore plan's universities are filed under it; rows 22, 24, 26, 32, 42, 49 no longer in the list as listed).

Tests run and result:
- python3 -m unittest ops.tools.tests.test_opscheck: pass, "Ran 28 tests ... OK"
- python3 ops/tools/opscheck.py validate: pass, "OK: 9 data files checked, 0 problem(s)"
Self-check against the brief: every finding has a line above. Only documents changed (source checked: services/discovery/src/discovery/models.py, event-feeds.csv read by script). No test changed.
Known limits: no code fix, so no new tests. Finding 14's row-level claim was checked by kind counts only, not row by row.
What is left or risky: finding 1 needs Nilay's decision (widen drafts or limit what the reader keeps). The per-partner click sum does not exist yet (README now says it must before 1 March).

## Founder said
nothing
