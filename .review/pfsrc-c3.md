# Check of the third fix: pfsrc, data sources switched on (rows PF15, PF16, PF41)

Checked: `origin/claude/pfsrc-fix3-097sh9` at `d6cfbe2d6`, merged locally into `origin/main`, not pushed. First into `e63183157`, then again into `d77526244`, because `main` moved during the review. Both merges were clean. File and line numbers are those of the reviewed branch. The checker did not write it. Only the fix changes and what they touch were read. No collector was run against a live site: every run used made-up answers and made-up names.

Round: 4
Findings: 4
Blockers: 0
Majors: 1
Minors: 3

The three findings of round 3 are closed for the cases they named. The one major is new in this fix: in one shape of title, a host's name is now stored, and it was not before.

## Major

1. **[major] `services/discovery/src/discovery/adapters/feeds.py:260` and `:263-277` (`NAME_ENDS`, `without_hosts`). New in this fix: a second host's name can be stored, and shown, when a Luma title starts with "Hosted by".** The fix keeps the words after the first name. With no colon in the title, it takes the first dash, bar or closing bracket as the end of the names. If another person's name comes next, that name becomes part of our title, or all of it.
   - Seen: a title of the form "Hosted by <business> | <person> - <event>" is stored as "<person> - <event>". "Hosted by <business> - <person>" is stored as the person's name alone.
   - Seen after three nights of stored runs, with every table searched: the name is in `discovery_items` and `discovery_item_sources`, on SQLite and Postgres. After a person approved the event, it was also in `events` (live), `candidates` and `ranking.event_docs`.
   - The code before this fix, given the same feed, stored no name in any table. It rejected the event with "no title".
   - The hand-over and the switches page write this down as a limit for a second name that "is not the organiser's". It also happens when the name is in the feed's organiser line, if that line names two hosts: only the whole line is taken out, not each name.
   - What limits it: few titles should have this shape (none of the 7 in the test sample does), and a Luma event with no other source waits for a person. It is major because the README (`services/discovery/README.md:113`) still promises "No host name is stored", and that promise is what meets the no-names rule (#46) for this source.
   - Smallest fix: keep the words after the name only when a colon ends the names, or when the closing bracket is the one that "(Hosted by" opened. After a dash or a bar we cannot tell a name from a title, so keep nothing, as before this fix. Add tests for a business then a person, with a bar and with a dash, and for an organiser line with two names. The other way is for Nilay to accept the limit in writing; then the README line must say so.

## Minors

2. **[minor] `services/discovery/src/discovery/adapters/feeds.py:280` (`hosts_named`). An organiser's opt-out is missed when the name is only in the title and other words follow it.** The names are split at commas, "&" and "and", but not at the colon, bracket, bar or dash where the fix now ends a name.
   - Seen: the opted-out person is named in a "Hosted by <person>: <event>" title and the organiser line names someone else. The event is kept. Before this fix it was rejected with "no title", so this shape is new. "... hosted by <person> (18+)" was missed before too.
   - It works when the name is in the organiser line, which is the main case, or when nothing follows the name.
   - Smallest fix: also split at `NAME_ENDS` in `hosts_named`.

3. **[minor] `services/discovery/src/discovery/normalise.py:198`. The event type is still worked out from the cut title.** Left over from round 3 finding 1, which did not name it.
   - Seen: "... hosted by <person> - founders conference" gets the type "events" (a guess), not "business". The always-a-person rule "business event with no named organiser" then does not fire. With the word before the host's name, it does.
   - Why minor: such an event still waits for a person on its score, unless a second source raises it. A type word in the first 300 characters of the description is also read.
   - Smallest fix: when the cut title gives no type, try the full title. Use it for the type only.

4. **[minor] `services/discovery/src/discovery/normalise.py:192`, `:222` and `:274`. New in this fix: a host's own name can set the status, free entry or the age label.** The hand-over says a host's name can set a flag, "the safe side". These three are not flags for a person: they change what we show.
   - Seen with made-up business names: a name that ends in "Free" marks the event as free entry; a name with "Cancelled" in it marks the event cancelled, which rejects a new one with no person asked; a name with "Family" in it sets the age label to "family".
   - Smallest fix: take the organiser line's name out of the full title before these three checks. Leave the flags as they are.

## Round 3 findings, one by one

| # | Said | Found |
| --- | --- | --- |
| 1 major, words after a host's name | Closed | **Closed for every case it named.** Cancelled, postponed, sold out, 18+, 21+, invite only, for kids, free, a partnership claim and a personal payment number all count again after a host's name, in the iCal feed and in RSS. An approved event whose title gains "- CANCELLED" after the name is marked cancelled the next night, on SQLite and Postgres. A title that starts with "Hosted by <name>: ..." keeps its words. The full title itself (`_title`) is in no table. What is left: findings 1, 3 and 4 |
| 2 minor, a takedown forgot a refusal | Closed | **Closed.** A page that refused us keeps an emptied row and is not asked again, for `--organiser` and `--url`, on both databases |
| 3 minor, `lu.ma` and `luma.com` | Closed | **Closed** in the takedown, the opt-out list and the matching of duplicates, both ways round. A similar address (`luma.com/x-30`, `notlu.ma/x`) is not caught by mistake. Two other places still compare the two as different: the ticket-link lookup in `writer.py:602` and the page check in `apps/api/src/modules/ask/runtime.ts:138`. Neither can show a taken-down Luma event: the writer goes through the opt-out list, and Luma pages are never read. Not a finding |

## Is a personal name stored by the fix?

**Yes, in one shape: finding 1.** In every other shape tried, no. The feed had made-up host names in the organiser line, in titles (before, after and in brackets) and in descriptions. After three nights, 22 tables on SQLite and 273 on Postgres, in every schema, held none of them. A name in an event's own title ("Supper with ...") is still kept, as written down in round 2.

## Did the fix break anything near it?

Findings 1, 2 and 4 are new behaviour. Nothing else was found. Feeds that keep their organiser (`ical`, `rss`) do not get the new field. `search-trends.sh` has the checks of both sides, in the order round 3 asked for.

Of the new tests, 18 fail on the code before this fix (SQLite) and all pass with it. None covers findings 1 to 4.

## Tests

```
services/discovery pytest, with Postgres:    1695 passed, 1 skipped (536 + 291 + 460 + 408, in four groups)   merge with e63183157
services/discovery pytest, SQLite:           1549 passed, 147 skipped (781 + 768, in two groups)              merge with d77526244
ops/tools/tests unittest:                    Ran 313 tests ... OK (skipped=9)                                 both merges
infra/jobs/test.sh:                          infra/jobs tests: 114 passed, 0 failed                           both merges
ops/sources/register_check.py:               OK: 126 sources checked, 0 problem(s)                            merge with d77526244
opscheck.py validate:                        OK: 10 data files checked, 0 problem(s)                          both merges
opscheck.py source-health:                   OK: 37 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 29 known gap(s)   both merges
```

- Postgres was a throwaway local PostgreSQL 16 with all 128 migrations of the first merge. In the test copy only: the `sparsevec` type was plain text, the `hnsw.iterative_scan` settings were left out, function bodies were not checked at creation, vault, auth, storage and realtime were small stand-ins, and everyone may run the extension functions. All of these are outside discovery.
- The first Postgres run had 14 failures in one group, because that last right was missing in the test copy. With it given, the group passed: 460 of 460.
- The Postgres run was not repeated on the second merge. The new `main` adds one migration (an index for reports) and changes nothing in discovery.
- Not run: the agents tests, `infra/monitoring/test.sh`, the systemd tests and the full repository suite. This fix changed nothing there.

Tests: pass
Verdict: not clean. 0 blockers, 1 major, 3 minors. This was the last round allowed, so what happens next is for the orchestrator and Nilay: make the small fix in finding 1, or accept the limit in writing and correct the README. Do one of them before the Luma feed is read on the server. Nothing is installed there yet, so no name is stored today. Google Trends is not touched by any finding.
