# Review: hrsfix, round 1

DRAFT, written before the test runs. Counts and verdict may still change.

Round: 1
Findings: 4
Blockers: 0
Majors: 0
1. [minor] services/venue-crawl/src/venue_crawl/load.py:203 The "fewer days never replace more" rule compares counts only, and a closed day now counts. A later read that gains closed lines but loses days with times can tie, and then wipes known times with null and asks nobody. Suggested fix: also hold when a day known in the stored week is null in the new one.
2. [minor] apps/api/src/modules/venue/rules.ts:233 The venue editor shows an unread day as Closed. "Still right", or saving only a holiday, records it as the venue's own Closed. Suggested fix: carry "not known" to the editor and ask for that day before saving.
3. [minor] services/venue-crawl/src/venue_crawl/facts.py:205 "Daily 10am-10pm, Sunday closed" gives Sunday 10:00-22:00. Same result as before this change. Suggested fix: a named closed day beats an every-day group on the same page.
4. [low] .handover/hrsfix-p1.md The list of readers left as before does not name services/trust, which refuses a "Visited" Take as closed on an unread day. Same as before.
Tests: not run yet
Verdict: minors only
