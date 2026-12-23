# pxrep, safety reports are read before they are closed: first review

Round: 1
Findings: 7
Blockers: 0
Majors: 1
Minors: 6
Tests: pass

Reviewed: the build branch at `4f4fe692e`, merged locally with `origin/main` at `bb73ac4fc` (clean merge, not pushed), against findings 1 to 4 of `.review/pf22-c1.md`.
Reviewer: a fresh session that did not write this code.
"Seen" means run here against a local database, with made-up data. "Read" means found in the code and not run.

## The musts

| Must | Result |
|---|---|
| A safety concern added to a report is not closed by a decision made on older words | **Met** for places, events, parties and Takes. The decision is refused, and nothing is written. Seen. |
| Also when both arrive together | **Met** for a concern the same person adds. Seen: 150 tries with both sent together, none lost (table below). One narrow gap is left for a report by another person on the same Take (finding 2). |
| Party reports carry a category and due time | **Met.** Seen for all four reasons, for a report that moves up, and for open party reports saved before this. One gap in the first-look time (finding 4). |
| No report is lost | **Not met for Takes** (finding 1). It is met for places, events and parties, except when the words no longer fit (finding 3). |
| No report is shown to the wrong person | **Met.** Only the reporter, moderators and the founder can read a report (read; this work does not change it). Visitors and signed-in people cannot run the two new database functions (seen). The freshness check gets a number, never who reported (seen). |

Both sent together:

| What | Tries | Lost | Staff decision refused | Decided first, so a new report was filed |
|---|---|---|---|---|
| Place, from "wrong hours" to safety | 40 | 0 | 2 | 38 |
| Place, a safety report with new safety words | 40 | 0 | 9 | 31 |
| Party, from spam to safety | 40 | 0 | 1 | 39 |
| Take, from spam to safety | 30 | 0 | 9 | 21 |

With the new row locks taken out, the same check lost 6 of 40 (place, from "wrong hours") and 7 of 40 (party). So the check can see the fault, and the locks are what fix it.

## The four findings of `.review/pf22-c1.md`

1. **Closed by a decision on old words: closed**, for places, events, parties and Takes.
2. **Party safety reports last in the staff list: closed.** They now have a category and due time, so they are in the first part of the list.
3. **First fact dropped when a report moves up: closed.** The note says "Also: It has closed."
4. **Freshness counts rows, not people: closed.** Seen on the database with the discovery service's own narrow rights.

## Findings

1. [major] `apps/api/src/modules/takes/moderation.ts:201-204`. **A safety concern about a Take can be dropped, and the person is told our team will look at it.** This is on main today. This work does not cause it or make it worse, but the must says no report is lost. The phone app's "Report" sheet uses this route.
   - Why: a second report from the same person on the same Take is kept only if its due time is earlier than the first one's. That compares clock times, not how serious the reports are. Spam is due in 48 hours and safety in 24, so once a spam report is a day old, a new safety concern counts as "less urgent".
   - Seen: spam first, then safety with a note. At 0 and 20 hours it moved up. At 25 and 40 hours nothing was stored: the report still said spam, with only the old note.
   - Seen: a threat report first, then a safety concern with a note. Nothing of the second was stored, at any age.
   - Seen: a safety report without a note, then one with a note. The note was not stored.
   - The hand-over lists "same or lower urgency" as a known limit. It does not mention the day-old case, where a more urgent report is dropped.
   - Read: moving up also replaces the first reason, and its note if a new one is sent.
   - Smallest fix: do what the party route now does. Lock the open report. Move it up by category, not by due time. Always add new words and the earlier reason to the note. Keep the earlier of the two due times. Add tests for a day-old report, for threat then safety, and for safety twice.

2. [minor] `apps/api/src/modules/takes/moderation.ts:323,356`, with `versionOf` at 160-162. **Another person's report on the same Take can be closed without being read, if it was being saved while the queue was read.**
   - Why: a report's time is when its saving began, not when it became visible. The queue can miss a report that looks older than the moment it was read.
   - Seen, with the save held open on purpose: the queue listed one report, one dismissal closed two, and the second had words nobody had seen.
   - Why minor: normally the gap is a few milliseconds, no screen calls this route, and the staff console closes one report at a time. It becomes a major when a staff screen uses this route. The hand-over names it.
   - Smallest fix: send back the IDs and versions of the reports that were shown, and close only those.

3. [minor] `apps/api/src/modules/listings/routes.ts:71-78`, also used by parties. **When a note is full, the earlier safety words are cut, and nobody is told.**
   - Seen on a place: two safety notes of 300 characters each: the end of the first was gone. Two of 500: all of the first was gone. Both times the answer was "received".
   - Seen on a party: a long harassment text was fully replaced by a later long safety text.
   - Why minor: it needs more than 500 characters from one person on one listing before staff decide, and the report stays open as safety. It was like this for places before this work.
   - Smallest fix: allow a longer stored note (say 4,000 characters) and keep 500 as the limit for each message. If it is still full, say so to the person.

4. [minor] `apps/api/src/modules/parties/routes.ts:407-415`. **Harassment added to an open safety report gets no one-hour first look.**
   - Seen: the words are kept, but the category stays "safety" and there is no first-look time. The same words in a first report get one hour.
   - Why minor: the report is already in the urgent part, and no screen calls this route yet.
   - Smallest fix: when harm is added, set the first-look time if there is none.

5. [minor] `apps/api/src/modules/listings/routes.ts:110-113` and `apps/api/src/modules/parties/routes.ts:412`. **Moving up to safety can make the due time later.**
   - Seen on a place: a report due in 8 hours became due in 24 when a safety concern was added. The party route does the same (read).
   - Why minor: it still moves to the urgent part of the list.
   - Smallest fix: keep the earlier of the two times.

6. [minor] `apps/api/test/parties/parties.test.ts`. **No test holds the party row lock.**
   - Seen: with the lock taken out, all 25 party tests still pass, while 7 of 40 concerns were lost in the check above. The place test does catch it.
   - Smallest fix: copy the place test ("files a new report when the old one is decided while the safety concern is being saved") for parties.

7. [minor] `apps/api/src/modules/parties/routes.ts:13`. **Parties now import a helper from inside the listings routes file.** The helper has a listings limit built in, so a change for places would change parties without notice (read). Smallest fix: move `joinNotes` to a small shared file, together with the fix for finding 3.

## For whoever lands it

- **Merge conflicts: none** with main at `bb73ac4fc`. 133 migrations, all applied in order on an empty database. The new one ran twice more without trouble.
- **Order:** as the hand-over says: migration, then API and console straight after, then discovery. In between, the old console cannot decide any report. Nothing is lost.
- **After the new API is up, run the migration file once more.** A party report saved by the old API in the gap has no category, so it would be last in the list.
- **Rolling back only the API and console** needs the old four-part `admin_report_decide` back, or staff cannot decide reports.
- The branch name names a vendor, against decision 146. Land under another name, as one new commit.
- **Not from this work:** one API test fails on main too: `test/cost-map.test.ts`, because `apps/api/src/lib/limits.ts` "makes outbound calls and is not a listed adapter in the cost map". Seen on main at `bb73ac4fc`, the same four checks. It needs its own small fix.

## Tests

The tests that belong to the changed files all pass.

```
apps/api listings, privacy, parties,
  route-table, admin                 Test Files  8 passed (8)      Tests  97 passed (97)
apps/api takes (whole module)        Test Files  3 passed (3)      Tests  62 passed (62)
                                     Test Files  7 passed (7)      Tests  71 passed (71)
apps/admin unit                      Test Files  13 passed (13)    Tests  107 passed (107)
apps/admin db                        Test Files  8 passed (8)      Tests  154 passed (154)
apps/admin claims                    Test Files  2 passed (2)      Tests  42 passed (42)
discovery test_schedule.py           19 passed in 8.88s
discovery (all, on Postgres)         749 passed in 39.86s
                                     945 passed, 1 skipped in 40.65s
supabase/tests, fresh database       001: 1861 ok, 006: 70 ok, 012: 49 ok, b30: 52 ok,
                                     b31: 46 ok, pbp_good_for: 468 ok; 0 "not ok", 0 errors
apps/api (all)                       Tests  1 failed | 1535 passed | 10 expected fail (1546)
  the one failure on main alone      Tests  4 failed | 50 passed (54)
```

- Type check: api and admin exit 0. Lint of the changed folders in api and admin exits 0.
- On a database that other tests had already used, three of the database test files each had one count wrong. On a fresh one, all passed.
- Not run: the web and phone suites (no file there changed), the console in a browser, a phone, any deploy.

Verdict: not ready yet. The four findings are fixed and hold when both arrive together. One major is left, about Takes. It is older than this work, so landing first and fixing straight after would not make anything worse; that choice is the orchestrator's.
