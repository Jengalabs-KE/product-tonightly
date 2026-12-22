# Check of the second fix: pfsrc, data sources switched on (rows PF15, PF16, PF41)

Checked: `origin/claude/pfsrc-fix2-discovery-db-kvt2ee` at `08d832ec5`, merged locally into `origin/main`, not pushed. First into `76cfb9e5c` (clean), then again into `e63183157`, because `main` moved during the review (one conflict, see "Landing"). The suites and the checks for the two old majors and for findings 2 and 3 ran on both, with the same results. The cancelled and flag checks of finding 1 ran on the first only; the new `main` does not change the code they use. File and line numbers are those of the reviewed branch. The checker did not write it. Only the fix commit and what it touches were read. No collector was run against a live site: every run used saved or made-up answers and made-up names.

Round: 3
Findings: 3
Blockers: 0
Majors: 1
Minors: 2

Both majors of round 2 are closed. The new major comes from this fix.

## Major

1. **[major] `services/discovery/src/discovery/adapters/feeds.py:287` (used at `:406` and `:452`, and at `:487` and `:514` for RSS). New in this fix: words after a host's name in a Luma title are lost before the safety checks read them.** The fix cuts "hosted by ..." or "organised by ..." out of the title, up to the end of the line. The flags for adults only, children and private parties are worked out after the cut. The cleaner (`normalise.py`) also reads cancelled, postponed and free from the title that is left.
   - Seen on Postgres: a person approved an event and it was live. The next night its Luma title ended in "- CANCELLED" after the host's name. Our listing stayed "scheduled" and live. With only the cut taken out, the same run marks it "cancelled".
   - Also seen: "(18+)", "for kids" and "invite only" after the host's name no longer set the age limit or the flag. The reason "looks like a private party" or "aimed at children" is gone from the queue. Those two always need a person.
   - Also seen: a title that starts with "Hosted by <business>: ..." becomes empty, and the event is rejected with "no title".
   - What limits it: a Luma event with no other source scored at most 0.80 here, below the 0.90 needed to publish, so a person sees it first. An event Luma marks cancelled in its status field is still caught, and so is a word repeated in the description (for the flags). How many real Luma titles say "hosted by" is not known; none of the 7 in the test sample does. It is major because a cancelled event can stay live, and because two always-a-person rules can be missed.
   - Smallest fix: work out the flags, status, age limit and free entry from the full title, then cut the name. Pass the full title on in a field that is read and dropped, as `_text` is. When the cut leaves nothing, keep the words after the name if there are any. Add tests for a cancelled, an 18+ and an invite-only title, and for one that starts with "Hosted by".

## Minors

2. **[minor] `services/discovery/src/discovery/store.py:638`. New in this fix: any `takedown --organiser` also forgets that Luma refused us.** When a page refuses us, the page memory keeps that for 30 days and we do not ask again. The takedown now deletes the whole Luma row, so the next night asks again.
   - Seen on SQLite and Postgres: refused on night 1, not asked on night 2. After a takedown for an unrelated organiser, asked again on night 3. It is one request.
   - Smallest fix: leave rows marked "refused" in place. The delete is no longer needed in any case, because Luma is never read from memory now.

3. **[minor] `services/discovery/src/discovery/store.py:626`, with the new advice at `cli.py:223`. `takedown --url` does not treat `lu.ma/x` and `luma.com/x` as the same event.** This was so before, but the fix makes "its Luma link" the main way to take down a stored Luma event at once.
   - Seen: the event is stored with its `luma.com` link and the takedown is given the `lu.ma` form. The result is "0 items", and the event is still there after the next run. The `www.` form, a trailing slash and a query string all work.
   - Smallest fix: treat the two hosts as one in the takedown and in the opt-out list, or say in the message that the link must be the one stored.

## Round 2 findings, one by one

| # | Said | Found |
| --- | --- | --- |
| 1 major, a host's name in the page memory | Closed | **Closed.** Three nights of stored runs with new made-up host names: in the organiser line, in titles, and in descriptions on the same line and on the next. Every table was then searched: 22 on SQLite, 274 on Postgres in every schema, the console's queue included. No name was found. Text left by an earlier version is wiped, also when robots.txt cannot be read. A name in an event's own title ("Supper with ...") is still kept, as written down |
| 2 major, an organiser's opt-out and takedown | Closed | **Closed.** Trigger A: both events are dropped and none is stored. Trigger B: the stored event is taken down on the next run, with an unchanged feed and the opt-out read from the database. On Postgres its public listing also goes to "hidden", and another host's event stays live. Every date of a repeating event goes too. The command says that Luma needs `--url` or `--item`, and `--url` works (but see finding 3) |
| 3 minor, a robots.txt fault read as "blocked" | Closed | Closed. A timeout or server error is "failed"; a no, a login page or a bot check is "blocked". Nothing is fetched in either case |
| 4 minor, no database address | Closed | Closed. Missing, empty and blank addresses exit 1, and the command is not started |
| 5 minor, credit names on an existing database | Closed | Closed, on Postgres. A source with no name in the config keeps its own |
| 6 minor, every Luma business event waits | Written down | Written down, in the switches page |

With the source changes taken out, 7 of the new tests fail on SQLite: 5 for the two majors and 2 for minor 3. With them in, they pass.

The written limits are fair, with two notes:

- The switches page says only a "Hosted by ..." **ending** is cut. The code cuts everything after it, whatever it says (finding 1).
- In a description, a host is matched only when the name is on the "Hosted by" line with nothing else after it. The organiser line, which is the main one, always works on the whole name.

## Is luma:nairobi on only if every condition is met?

**Yes. Every source condition is now met:**

| Condition | Found |
| --- | --- |
| Decision | #53, 22 Dec 2026, recorded in the source block as the founder's decision |
| No names kept (#46) | Met |
| Takedown within 24 hours (#46) | Met by the nightly run, or at once with `--url` or `--item`. If the run fails or the event has left the feed, only `--url` or `--item` does it. The command and the runbook say to use them |
| Feed only, slow rate | Met. One feed request a night; Luma pages stay closed |
| Kill switch | Met. Not changed by this fix; its tests pass |

Finding 1 is a fault in what is read, not an unmet condition. Fix it before Luma's first night on the server. Nothing is installed there yet, so nothing wrong is stored today. No other source was switched on by this fix.

## Landing: one conflict with the new main

`services/discovery/deploy/search-trends.sh` now conflicts, because `main` (pfjobs) changed the same lines. Keep the checks of both sides, in this order: file missing, file private, main's trial read of the file, load it, database address empty. Taking only main's side would lose the missing-file, private-file and empty-address checks (round 1 major 1 and round 2 minor 4). `infra/jobs/test.sh` tests all three. The merge was tested with both sides kept.

## Tests

Run on the local merge with `e63183157`, the conflict solved as above.

```
services/discovery pytest, SQLite:           1528 passed, 141 skipped (471 + 381 + 349 + 327, in four groups)
services/discovery pytest, with Postgres:    1668 passed, 1 skipped (502 + 414 + 361 + 391, in four groups)
ops/tools/tests unittest:                    Ran 313 tests ... OK (skipped=9)
infra/jobs/test.sh:                          infra/jobs tests: 114 passed, 0 failed
infra/jobs/systemd/test-systemd.sh:          infra/jobs/systemd tests: 56 passed, 1 failed
register_check.py:                           OK: 126 sources checked, 0 problem(s)
opscheck.py validate:                        OK: 10 data files checked, 0 problem(s)
opscheck.py source-health:                   OK: 37 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 29 known gap(s)
```

- Postgres was a throwaway local PostgreSQL 16 with all 128 migrations. In the test copy only: the `sparsevec` type was a text stand-in and the `hnsw.iterative_scan` settings were left out (old vector extension). Vault, auth, storage and realtime were small stand-ins, and everyone may run the extension functions. All of these are outside discovery.
- On the first merge, with `76cfb9e5c`, the counts were 1523 passed and 137 skipped, and 1659 passed and 1 skipped. They match the hand-over. No suite covers findings 1 to 3.
- The one systemd failure is `systemd-analyze verify`, which cannot start in this container. It fails the same way on `main` alone, so it is not from this branch. The brief did not ask for that suite.
- Not run: the agents tests and `infra/monitoring/test.sh` (this fix changed nothing there), and the full repository suite.

Tests: pass
Verdict: not clean. 0 blockers, 1 major, 2 minors. Both round 2 majors are closed. Fix finding 1 before the Luma feed is read on the server. Google Trends can run. Solve the conflict as described when landing.
