Round: 2
Findings: 7
Blockers: 0
Majors: 1
1. [major] ops/sources/register_check.py:93 The Luma exception skips the status check entirely: `sid not in ON_EXCEPTIONS` lets src-027 be "on" whatever its legal status. Probe: Luma (src-027) set to No, Never, Paused, Unknown [U] or Feed terms [U], switch left "on": the check prints OK for all five. Before this fix the No/Never rule applied to every row, Luma included, so this is a regression, and the plan's Done-when line "no source marked No or Never has switch on" no longer holds for src-027. This is normal use: decision 2's recommended answer (b) is "off if you want no risk"; the curator who records it as "No" and forgets the switch gets a clean check. The README (line 18) promises the exception holds only "while decision 2 is open", but nothing enforces that. Fix: make the exception conditional, for example `ON_EXCEPTIONS = {"src-027": "Ask Nilay"}` and allow "on" only when the row's status equals that value; keep No and Never failing for every row with no exception at all. Add planted tests: Luma marked No with switch on fails; Luma marked Never with switch on fails.
2. [minor] ops/sources/register_check.py:30 The exception is keyed on the id alone, not on the source. Probe: swap the ids of Luma and Ticketsasa, switch Ticketsasa on and Luma off: OK. Give Mookh (No) the id src-027 and switch it on: OK. Rename src-027 to "Some other site", still on: OK. An id with spaces (" src-027 ") is stripped by the reader and still matches. A forged or careless re-numbering moves the exception to another site. Fix: key the exception on id and name together (`("src-027", "Luma Nairobi")`), and test that a swapped id fails.
3. [minor] ops/sources/README.md:16 "If the two files disagree, `sources.csv` wins until Nilay says otherwise" picks a winner, which round 1 finding 3 asked the fix not to do. Today `sources.csv` has nine keys "on" that the register keeps off: ical-venues, jsonld-seeds, press, aggregators, business-events, venue-sites, partner-hotels, ig-watch-list and staff. Read with this sentence, they are live, yet plan 1a says "Only Luma Nairobi is on", plan 2d says 10times and aggregators are "Ask Nilay (decision 6). Off", and the check itself refuses "on" for those rows' statuses. The README contradicts the plan and the check. Fix: say the two files disagree on the listed keys, that the disagreement is open for Nilay, and point to the list (or copy it into the README); drop "sources.csv wins".
4. [minor] .handover/pbp01-fix1.md:27 The disagreement list for Nilay is mostly true but not complete. (a) Item 3 reads plan 1a's "On main (merged 3 Dec, `plb43`)" for OpenStreetMap as a switch state; in 1a "On main" means the code is merged (Overture's row says "On main. Loaded by hand"), so the real gap is only that `sources.csv` says "waiting" while the data may already be loaded. (b) Item 5 says "No disagreement" for Facebook, Instagram pages and TikTok pages. The switches agree, but the route to "on" does not: `sources.csv` rows fr-c, fr-d and fr-e are founder's-risk options that a "founder's written yes" can switch on, while plan 2a says Never means "No, whatever anyone says". (c) Missing: `sources.csv` has mookh and quicket "waiting" on "per-site parser (B26) and terms of use read", and fr-f ("ticketing sites whose terms forbid collection") switchable on a founder's written yes; plan 2d says Mookh is "No. Only with written consent" (the site's consent) and Quicket "No". Fix: correct item 3, and add (b) and (c) to the list for Nilay.
5. [minor] ops/sources/source-register.csv:16 Claimed venues (src-015, line 16) and takes, saves, plans, RSVPs and bookings (src-017, line 18) are now "on" with a 1-hour freshness target and health check "No check in plan 2i; the part that builds it sets one". pbp20 raises "stale" when the last good run is older than the target and "never" after 3 nights on with no item. Before launch these sources have little or no volume, so pbp20 built on this register would alert the curator every night on our own quiet data. Fix: say in these rows' notes that freshness is not a staleness alarm for event-driven own data (or give a health check that pbp20 can read as "queue only", as submissions has), so pbp20 does not page on zero volume.
6. [low] ops/sources/source-register.csv:66 The 18 venue and organiser rows, Carnivore to Institute of Economic Affairs (src-065 to src-082), keep "Ask Nilay" although plan 2f gives no robots.txt result for them ("No feed found [S]", terms "Not read [U]"), the same basis on which the fix moved 25 rows to "Unknown [U]". Plan 2f names decision 4 and pex10 for them, so "Ask Nilay" is defensible, and the check now treats both statuses alike for the switch. Wording only; `test_25_unknown_rows_are_unknown_and_off` locks the set at 25, so a later change needs the test changed too. Fix: Nilay picks; no change needed for safety.
7. [low] ops/sources/source-register.csv:28 Luma's note still says "the one source that is on today"; after the fix six rows are on (Overture and four own-data rows). Fix: "the one outside event source that is on today (plan 1a)".
Tests: pass
Verdict: fix needed

## Round 1 majors

| Round 1 major | State | Probe or test that shows it |
| --- | --- | --- |
| 1. "Ask Nilay" on 25 rows that plan section 2 calls unknown and off | **Fixed** | `Unknown [U]` added to `LEGAL_STATUSES` (register_check.py:27). The 25 rows named in round 1 (src-043, 054 to 057, 089 to 097, 107 to 117) now say `Unknown [U]`, all "off"; decision column unchanged (diff read line by line). Probe: exactly 25 Unknown rows, all off; an Unknown row switched on fails. Status spelled "unknown [u]" or with doubled spaces fails as an unknown status. |
| 2. Paused, Ask Nilay and Feed terms [U] rows could be switched on | **Fixed for every row but Luma** | Planted-row probe: Paused (src-012), Ask Nilay (src-007), Feed terms [U] (src-031), Unknown [U] (src-043), No (src-024), Never (src-122) each switched on: all six caught. Case and spacing variants through the file reader: switch "ON", "On", " on ", "on ", "on\t" all caught; status "ask nilay", " Ask Nilay ", "Ask  Nilay", "clear", "CLEAR" with switch on all caught (" Clear " and "Clear " are stripped to Clear by the reader, which is right). Ticketsasa (Ask Nilay) switched on while Luma is on: caught. **But** the exception for Luma ignores its status: new finding 1 (major) and 2 (minor). |
| 3. Live own-data rows and Overture switched off | **Fixed** | Row by row against `ops/sources/sources.csv`: overture on → src-001 on; submissions on → src-013 and src-014 on; claims on → src-015 on; user-signals on → src-017 on; luma-nairobi on → src-027 on; shared-links waiting → src-016 off; osm waiting → src-002 off. No row is switched on that is not Clear, except src-027. The nine other `sources.csv` "on" keys have no "on" row in the register and are listed for Nilay (with gaps: findings 3 and 4). |

## The three areas the brief asked about

- **"Unknown [U]" status.** Works as a no-go status: off on all 25 rows, on fails. Only wording points remain (finding 6).
- **"Clear only plus named exception" rule.** Correct for all rows except the exception itself, which bypasses status checks and is keyed on the id alone (findings 1 and 2). This is the one major in this round.
- **Switches set from `sources.csv`.** Compared row by row (table above). Nothing switched on without being Clear or the Luma exception. The README sentence that `sources.csv` wins goes further than asked (finding 3); two newly-on rows will create noisy alerts once pbp20 reads them (finding 5).

## Disagreement list for Nilay (fix hand-over, "What is left or risky")

- Items 1 and 2 (feed adapters and venue-sites, partner-hotels, ig-watch-list, staff on in `sources.csv`, off or absent in the register and plan): true, and complete for switch states. I checked every "on" key in `sources.csv` against the register.
- Item 3 (OpenStreetMap): misreads plan 1a's "On main" as a switch state (finding 4a).
- Item 4 (Overture): true.
- Item 5 (Facebook, Instagram pages, TikTok pages): the switches agree, but the statuses and the route to "on" disagree (finding 4b). Mookh, Quicket and fr-f are missing (finding 4c).

## Did the fix do anything extra?

No. Files changed: the register, the check, the README (new section "The live switch"), the tests, and the fix hand-over, all inside the fix brief. No minors from round 1 were touched, as the hand-over says. Commits are by "Jenga Labs" with the cloud noreply address. No secrets, personal data, absolute paths or vendor names in the added lines (searched the diff). No change reaches `main` (d30a66eb is on `oracle/pbp01` only). The orchestrator's merge subject (d30a66e) again names a build branch whose name starts with the AI vendor's name; that is round 1 finding 12, not new.

## Checks run (this review, 4 Dec 2026, each under `timeout 900`)

```
$ python3 -m unittest discover -s ops/tools/tests -p test_register_check.py -v
... 27 lines "... ok" ...
Ran 27 tests in 0.143s
OK

$ python3 ops/sources/register_check.py
OK: 125 sources checked, 0 problem(s)

$ python3 ops/tools/opscheck.py validate
OK: 10 data files checked, 0 problem(s)
```

Probe script (kept out of the repo): plants rows in a copy of the register in memory and through temporary files read by the CLI. Results quoted in the table above and in findings 1 and 2: 6 of 6 non-Clear statuses on caught; 14 of 14 case and spacing variants caught or correctly stripped; Luma with any of 5 non-Clear statuses on: 5 of 5 pass (finding 1); 3 id swaps or renames: 3 of 3 pass (finding 2). No database test applies to this part (not run).

The tests pass, but they do not cover finding 1, so a passing run does not clear it.
