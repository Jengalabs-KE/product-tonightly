Round: 1
Findings: 12
Blockers: 0
Majors: 3
1. [major] ops/sources/source-register.csv:44 Legal status "Ask Nilay" on 25 rows where plan section 2 says the status is unknown and off: British Institute in Eastern Africa (line 44, plan 2e "Off until a feed or markup is found"); Thika Road Mall and Prestige Plaza (55, 56, same words in 2f); Westgate and The Junction (57, 58, plan 2a and 2f say "[U], off"; the facts note could not read robots.txt at one of each mall's addresses); the nine business-list rows KAM to Startup Grind (90 to 98, plan 2f "[U], off", "Not probed yet"); the eleven media rows with no feed, Nation Africa to Africa Business Communities (108 to 118, plan 2g "Off until a feed is found"). Plan 2a defines "Ask Nilay" as "robots.txt allows, but the terms could not be read" and lets such a row switch on after the named decision. For these sites robots.txt was not read, could not be read, or the site was not probed, so the label states a fact the plan does not have and puts the rows one decision away from "on". Fix: add an unknown status (for example "Unknown [U]") to LEGAL_STATUSES, treat it like No for the switch rule, and use it on these 25 rows. Keep the decision column as it is.
2. [major] ops/sources/register_check.py:91 The switch rule blocks only No and Never. A Paused row (the paid vendor file of Google data, register line 13, decision 8 "stays paused"), any "Ask Nilay" row (for example Ticketsasa, line 24, decision 1 open) and any "Feed terms [U]" row (for example Kenyans.co.ke, line 99, decision 3 open) can be set to "on" and the check still prints OK (probe run in this review: all three PASS). Plan 2a, column "May a row switch it on?", says Feed terms [U] only after decision 3 and Ask Nilay only after the named decision. Fix: allow "on" only for Clear rows, plus a named exception list in the check holding Luma Nairobi (src-027, on today while decision 2 is open, plan 1a and 8a); any other non-Clear row switched on fails. Add planted-row tests for Paused, Ask Nilay and Feed terms [U] switched on.
3. [major] ops/sources/source-register.csv:14 Switch "off" on sources that are live. Venue and promoter submissions (line 14), posters forwarded on WhatsApp (15), claimed venues (16) and takes, saves, plans, RSVPs and bookings (18) are "on" in ops/sources/sources.csv (keys submissions, claims, user-signals), and plan 1a says submissions are on main with a person deciding each one. Overture Maps (line 2) is "on" in sources.csv and "loaded by hand" in plan 1a. The builder read "Luma is the one source that is on" (plan 8a decision 2, and 1a "One outside event source is on") as covering our own data too. Row pbp20 depends on pbp01 and says "an off source never alerts", so the curator's "Queue overdue" check on submissions (plan 2i) would never fire. Fix: set the switch from the live state for the own-data rows and Overture, and say in the register's notes or a README line which file holds the live switch. Where sources.csv and plan 1a disagree (sources.csv also has ical-venues, jsonld-seeds, press, aggregators and business-events "on"), list the disagreement for Nilay rather than pick one.
4. [minor] ops/sources/source-register.csv:2 Owner "curator" on Overture Maps, OpenStreetMap, Overpass API, Wikidata, Wikivoyage (lines 2 to 6) and MET Norway (line 7). Plan 2i, column "Who acts when it goes red", says "Build queue" for open data and weather. A user's own Instagram, X or TikTok (line 122) says "curator"; 2i says "Nilay (Meta), build queue" for social APIs. Fix: owner "build queue" on the open data and weather rows, and the 2i owner on line 122.
5. [minor] ops/sources/register_check.py:75 Any non-blank owner passes: "TBD", "nobody" and "-" all print OK (probe). Plan decision 40: "A check with no owner is not a check." Fix: a fixed set of owners (curator, Nilay, build queue) and a planted-row test for a placeholder owner.
6. [minor] ops/sources/register_check.py:44 Malformed rows get through. Extra cells after the last column are dropped without a word (the None key is filtered). A header that repeats a column (a second "switch") hides the first value. Duplicate sources that differ only in case or spacing ("overture maps", "Overture  Maps") pass. terms_read "yes" with terms_as_read "[U]" passes. Blank and space-only owners, unknown statuses, case variants of "on" ("ON", "On", " on ") and full duplicate rows are caught (probe). Fix: fail when a row has more or fewer cells than the header, fail on a repeated header name, compare names case-folded with spaces collapsed, fail on terms_read yes with "[U]".
7. [minor] ops/sources/source-register.csv:123 Terms shown as read where the plan read none. Facebook events (line 123) has terms_read "yes" with "Facebook's robots.txt forbids it", and Instagram pages (line 124) has "Instagram redirects to a login". A robots.txt file and a login redirect are not terms; plan 2h gives no terms for either. Overture Maps (line 2) says "Open licence; credit shown" with terms_read "yes", but the plan gives that line no [F] or [S] mark. Fix: terms_read "no" and "[U]" on lines 123 and 124, with the robots.txt and login facts kept in notes; on line 2 either cite the facts note or mark it [U].
8. [minor] ops/tools/opscheck.py:226 `validate` does not run the register's column rules. The register is on the SELF_CHECKED list (pbp19 design: "the row that adds the file adds its check"), so `validate` reads it only for personal data. The plan row's "validate passes" is met as written, and opscheck.py is outside this part's files. But the lean test path in CLAUDE.md rule 11 runs `validate`, not register_check.py, so a later edit that blanks an owner or switches a No row on passes the usual gate. Fix (a later part, outside these files): have cmd_validate call register_check.check_rows, or run each SELF_CHECKED file's own check.
9. [minor] .handover/pbp01-build.md:2 (as committed in 67d807a) The early hand-over commit names the exact model identifier, which carries the AI vendor's name (CLAUDE.md rule 8, decision 146). The final file (cfe8c04) says only the tier. No user, money or security exposure; the text stays in the history of oracle/pbp01 and reaches main on a fast-forward. Fix: do not rewrite history now. Nilay decides at landing: accept it, or land the part as one squashed commit from the merge seat.
10. [minor] ops/tools/tests/test_register_check.py:121 The planted-row tests miss edge cases this review found by hand: space-only owner read through the file reader, case variants of "on", extra or repeated columns, duplicate names by case, Paused or Ask Nilay rows switched on, placeholder owners. The builder also says the tests were written after the code. The section 2 name list (EXPECTED) was made by the builder from the same reading as the register, so it cannot catch a missed source; this review counted section 2 independently and found none missing (2b 12, 2c 10, 2d 8, 2e 20, 2f 47, 2g 20, 2h 8 = 125). Fix: add the tests named in findings 2, 5 and 6.
11. [low] ops/sources/source-register.csv:19 The things-to-do list (src-018) has legal status "Ask Nilay" and decision "pex05 check"; plan 2c says "In check", and pex05 is a check, not a Nilay decision. Fix: say in notes that the plan's status is "In check" and each row's source site must be Clear or approved.
12. [low] merge commit 136de0b The orchestrator's merge subject names the build branch, whose name starts with the AI vendor's name (rule 8). Not the builder's doing. Fix: the orchestrator's merge subjects name the part only.
Tests: pass
Verdict: fix needed

## Test output (run in this review, 4 Dec 2026, each under `timeout 900`)

```
$ python3 -m unittest discover -s ops/tools/tests -p test_register_check.py -v
... 18 lines "... ok" (12 planted-row tests, 6 real-file tests) ...
Ran 18 tests in 0.088s
OK

$ python3 ops/sources/register_check.py
OK: 125 sources checked, 0 problem(s)
exit 0

$ python3 ops/tools/opscheck.py validate
OK: 10 data files checked, 0 problem(s)
exit 0
```

The tests pass, but they pass on a register with the wrong statuses and switches in findings 1 and 3, so a passing run does not clear those.

## Was the round earned?

Yes. The build hand-over has a self-check against each "Done when" line, the three test commands with their result lines quoted, the default applied for decision 40 and where it lives, and known limits (including the sources.csv mismatch in finding 3 and the commit in finding 9). Edge-case tests are thin (finding 10), so that is a minor, not a missing step.

## Done when, line by line

| Plan "Done when" line | Verdict | Proof |
| --- | --- | --- |
| Every source named in section 2 has a row | Pass | Counted from plan section 2 by hand, not from the test's list: 12 + 10 + 8 + 20 + 47 + 20 + 8 = 125 names, each in the register once. Grouped plan cells (for example "Nature Kenya; East African Wildlife Society") are split into one row each; the National Museums feed stays one row, as in the plan. |
| Terms not read say [U] | Pass, with finding 7 | Every terms_read "no" row says "[U]" (check line 81). Two Never rows claim terms read that the plan did not read. |
| The check fails on a planted bad row and passes on the real file | Pass, with findings 2, 5, 6 | 12 planted-row tests fail as meant; probe in this review: 27 planted files, 11 caught; of the 16 that passed, the real gaps are in findings 2, 5 and 6 (the rest, such as a large freshness value or a blank notes cell, are allowed). Real file: 0 problems. |
| No source marked No or Never has switch "on" | Pass | 15 No rows and 4 Never rows, all "off"; check line 91 and its tests. |
| `validate` passes | Pass (to be confirmed by the run below) | See Tests. Rules not wired in: finding 8. |
| Decision 40 default, curator in one named place | Pass | CURATOR_OWNER = "Nilay" at register_check.py:25; rows say "curator". |

## Answers to the brief's questions

- Q3, Luma "on" with "Ask Nilay": the row is right as a record. Plan 1a ("Only Luma Nairobi is on"), 2d ("Ask Nilay (decision 2). On today") and 8a decision 2 all say it is on now while decision 2 is open; plan 2a would not let a new row switch on before the decision. The problem is that the check treats it as normal, not as the one named exception (finding 2).
- Q6, personal data: none. No phone numbers, emails or private people's names in the CSV (searched with the repo's own phone and email patterns and by eye). The only person named is Nilay, as owner.
