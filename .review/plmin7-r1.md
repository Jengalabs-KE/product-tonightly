# Review: plmin7, round 1

Reviewed: `git diff origin/main...origin/oracle/plmin7`, tip 87d1bec9 (forked from main at 801de84d; main now at b3db25e2).
Files changed: `ops/messages/partner-feeds/README.md` (+4 lines, 1 changed), `.handover/plmin7-fix1.md` (new).
Reviewer: a fresh session that did not write this code. Model opus, effort high. Report only; nothing was fixed.

Round: 1
Findings: 4
Blockers: 0
Majors: 0
1. [minor] ops/messages/partner-feeds/README.md:44 (new line) **"A no to reading: add the partner's site to the opt-out list" removes all of that partner's events, not just our reads.** An opted-out domain drops every item whose `ticket_url`, `url`, `website` or source link points at it (services/discovery/src/discovery/optout.py:136-153, and again before publishing at :155-160). So a ticketer that says "no, do not read our pages" but is happy to sell tickets would vanish from Plansy entirely, including events we learn from venue posts, submissions or forwarded posters that link to its ticket pages. That is a takedown, which they did not ask for, and it contradicts the drafts' "Every event shows 'via X' with a link". The "no reader" outcome already exists without it: every ticketer parser stays switched off (`enabled = false`) until the founder says yes (sites.py:3-5). Suggested fix: "A no to reading: keep that site's reader switched off in the city config and log the no. Use the opt-out list only if they also ask us to hide or stop (the takedown line below)."
2. [minor] ops/messages/partner-feeds/README.md:49 (new line) **Finding 1's list of extra facts is incomplete, so a founder who "adds these to the draft's list" would still under-disclose.** It names only `Event` fields. Missed for events: end time, the free flag and the online flag (adapters/jsonld.py:229-243; models.py:165, :179, :185). Missed entirely: the place facts that draft 05 (listing guide) covers, which the source review named (pex06-c2 finding 4): phone, opening hours, cuisine, price level, website and Instagram link (jsonld.py:275-285). The hand-over says "fixed in part" and leaves the decision to the founder, which is right, but the line it hands him is short. Suggested fix: extend the line to "events also: end time, free and online flags; listings (draft 5): phone, opening hours, cuisine, price level, website, Instagram link".
3. [minor] ops/messages/partner-feeds/README.md:50 (changed line) **Finding 4 is not closed: the click totals still have no owner for the time they exist, and the rule contradicts the drafts.** "The founder shares the totals, until the curator starts on 1 Feb" names an owner only up to 1 Feb, but no totals exist until the beta opens on 1 March, so the line names nobody for the only period it matters. The fix brief asked for "the founder until the curator starts on 1 Feb", i.e. the founder, then the curator; the second half was dropped. And "only when a partner asks" narrows the promise every draft makes ("We share click totals once the beta opens", line 13 of all seven), which reads as unconditional. A partner who said yes will expect totals without asking. Suggested fix: "From 1 March the curator shares a partner's click totals when the partner asks (the founder until then)", and either add "on request" to the drafts or drop "only when a partner asks" from the README.
4. [low] ops/messages/partner-feeds/README.md:45 (new line) "The founder decides whether a reader goes on without one (`plan/10`, section 6)": plan/10 section 6 is the robots.txt table and says nothing about a partner's silence. The rule that a ticket reader stays off until the founder says yes is in `services/discovery/src/discovery/sites.py:3-5`. The line was copied from the fix brief's suggested words, so it is not the builder's error. Suggested fix: point at sites.py, or at plan/10 sections 6 and 8 together.
Tests: pass
Verdict: minors only

## Was round 1 earned
- Build brief "Done when": present; for documents the "test" is that the source checked is named. Met: the hand-over names `models.py` and the CSV read.
- Tests the diff touches: the diff is two Markdown files, so no TS package and no Python code changed. The builder ran `python3 -m unittest ops.tools.tests.test_opscheck` (28 tests, OK) and `opscheck.py validate` (9 files, 0 problems) and pasted both. No pnpm typecheck or lint: `--filter='...[origin/main]'` would select no package, so that is fine.
- Self-check and known limits: present and honest ("Finding 14's row-level claim was checked by kind counts only").
- Round 1 was earned.

## The build's "Done when", line by line
- Every numbered finding has one line in the hand-over: **met**. 14 lines, each fixed / fixed in part / already fixed, with why.
- Each code fix has a test; documents name the source: **met**. No code fix; README lines name `models.py`, `freshness.py`, the handbook and plan/10.
- No existing test weakened: **met**. No test file changed.
- Only listed files changed, commands pass, `Status: finished`, pushed: **met**. README plus the hand-over; tests pass (below); merged into `oracle/plmin7`.

## Each fix1 finding: the hand-over's claim checked
1. "fixed in part": the README line exists, but its list is short (finding 2 above). Founder's decision named under "What is left": right.
2. "already fixed": true. All seven drafts say "We share click totals once the beta opens." (line 13); README says no monthly report.
3. "already fixed": true. 01-04 name "JSON, CSV or iCal" and ask for a referral code; 05 and 07 name the formats; 06 offers "an iCal feed ... or a monthly email".
4. "fixed here": partly. Owner line added but it lapses before totals exist, and "only when asked" contradicts the drafts (finding 3 above). Per-partner sum named: yes, and true (linkouts.sql:9-15 keys on place or event, target and day).
5. "already fixed": true. Every draft ends "Not interested? Reply and we will not write again." and `[PLANSY LINK]`; README lists the placeholder. Word counts 120-149 including heading lines.
6. "already fixed": true. README "Sending rule" (mailbox read every day; clock starts on arrival) and the takedown line (log, hide in 24 hours, opt-out list, ticketing company to the founder; handbook section 5 step 6 says the same).
7. "already fixed": true. The data rule line quotes repo rule 1 and points to docs/product/08.
8. "fixed here": the two lines are added as the brief worded them. The first has a side effect the brief did not foresee (finding 1 above); the second's pointer is weak (finding 4).
9. "already fixed": true. ops/sources/README.md:11 says 69 rows, all with a feed address (2 iCal, 57 RSS, 10 markup), the check was automatic on 3 Dec 2026, and a person must open each row. Counted: 69 rows; rss 57, schema_org 10, ical 2.
10. "already fixed": true. 69 distinct `feed_url`, 69 distinct `site_url`, 69 distinct names. One National Museums row, one Capital FM row, one The Standard row.
11. "already fixed": true. Two rows are `ical` (Lets Drift, Strathmore). The Kenya Museum Society row is `off` and its note says the iCal link returned an empty body and to check again by hand.
12. "already fixed": true. Every note starts `events` (21) or `press leads` (48).
13. "already fixed": true. Luma and Meetup notes say terms not read and Nilay decides; Luma's says drop people's names; Kenyans.co.ke's notes the robots.txt conditions.
14. "already fixed": true. `university` exists (1 row); the rail operator, brewer and bank association are gone. Kinds now: media 35, organiser 18, venue 7, mall 4, culture_centre 4, university 1. (Baraza Media Lab stays a culture centre; that is a judgement call, not a defect.)

Findings 9 to 14 were fixed on `oracle/pex04` before it merged; the CSV on main matches the pex04 tip exactly. The fix1 part added nothing to `ops/sources/`, which is right.

## Rules
- No change outside the listed file plus the hand-over. No `main` change. No workflow file, no CI run.
- No personal data, secrets or hard-coded paths in the diff. No AI vendor name in the diff or its commit messages.
- Plain English: yes, apart from the garbled clause in finding 3.

## Tests (run at the reviewed tip, 87d1bec9, plus this review's own files)

```
$ timeout 900 python3 -m unittest ops.tools.tests.test_opscheck
Ran 28 tests in 0.018s
OK

$ timeout 900 python3 ops/tools/opscheck.py validate
OK: 9 data files checked, 0 problem(s)
```

No pnpm package changed, so no typecheck or lint was run. No database test applies. Nothing was fetched from the web.

## For the merge seat
Minors only; none blocks merging these as drafts, because nothing is sent. Finding 1 should be settled before any draft is sent: as written, a polite "no" from a ticketer would hide all its events.
