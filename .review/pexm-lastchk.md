# pexm-lastchk: the one last check of the partner moved-time fix

Round: last
Blockers: 0
Majors: 2
Minors: 5
Tests: pass, except 3 old admin browser tests that fail the same way on plain main

Checked: the branch `pexm-last-major-fixes-mq5uxe` at 3101856ec, merged locally with main
**90af6932a381c10a05430816ee662af75d59a76f** (clean, no conflict, not pushed). Made-up data, a real local database
built from all 139 migrations, and the console's own `admin_queue_decide`.
Code paths are under `services/discovery/src/discovery/`.

**In short:** each of the three majors is closed for the inputs the last check gave. Two cases beside them still show
people a wrong time: one the fix broke, one it left open. Nobody can meet them today, because every feed that
reaches this code is off. In neither case is the branch worse than main. Fix both before any of those feeds goes on.

## The three majors of `.review/pexmcc-r1.md`

| Major | Result | What was tried |
|---|---|---|
| 1. "Same event" leaves the old time on show | Closed for its input; finding 2 below is left open | 19:00 live, both times for 1 or 3 reads, then the new one alone; `merged` and a real Merge; earlier and later times; title, address or venue changed too |
| 2. A new time takes the wrong one of two | Closed for its input; finding 1 below is new | 17:00 live, 20:00 unanswered or rejected, then 21:00, and the mirror image; `approved`, real Publish, real Edit and publish, Merge on the card's suggestion |
| 3. Merge on the card hides an approved event | Closed | 24 real Merges on the card's own suggestion: 0 wrong (14 of 24 wrong before the fix). 48 answers by `approved` and Publish: 0 wrong |

## Majors

1. [major, the fix broke it] store.py `moved_from`, the `together` test: an event that moves twice leaves its old time
   on show when another showing was once listed beside it.
   - Input: 17:00 and 20:00 listed together. Approve 20:00; leave 17:00 unanswered, or reject it. The next read has only
     21:00, the next only 22:00. Then answer the 22:00 card with `approved` or Publish.
   - Result: people see both 20:00 and 22:00 on every later run, though the feed has only 22:00. The two are also stored
     as "different events". Before the fix only 22:00 showed.
   - Cause: only the nearest older time is taken (21:00, never listed). The 20:00 it had itself replaced is dropped.
   - Works: answering the 21:00 card first; choosing the 20:00 listing by hand and pressing Merge. The card no longer
     suggests that listing.
   - With 17:00 approved too, the result is the same, and it was so before the fix.
   - On main: wrong as well, in another way. `approved` leaves only the old 20:00 on show, and Publish is refused with a
     database error.
   - Fix: take the nearest one and the times that one itself replaced (follow `moved_pair` from it). Tried on a scratch
     copy: all these cases pass, and so do the three partner test files (`190 passed`).
2. [major, left open from major 1] store.py `resolve` and writer.py `_show_moved_time`: "same event" answered while both
   times are still in the feed leaves the old time on show for good.
   - Input: 19:00 live. One read lists 19:00 and 20:30, and the card goes up. Answer "same event" now. Later the feed
     drops 19:00.
   - Result: people see 19:00 on every later run, with no error. After `merged` our own record says 20:30.
   - When: always with `merged` on the command line. With Merge in the console, only when both times are also in the
     next read (tried with two more); if 19:00 leaves in the very next read, the new time shows.
   - Cause: the move is judged only at the moment of the answer. Later reads do not look again.
   - Already on main: yes, the same old time stays, by both ways.
   - Fix, not tried: keep the "same event" answer for both ways, and let the listing take the new time on the first read
     that has only the newer one.

## Minors

3. [minor] The next night of a daily show is taken for a moved time (old finding 4). Left by the job, as told.
4. [minor] The ticket link stays behind if staff hid the old listing by hand first (old finding 5). In the same case,
   Merge on the card shows nothing at all; that part is the same on main. The README warns against it.
5. [minor] After an approved move, a feed with both times shows one and nobody is asked (old finding 6).
6. [low] The card says the ticket link is left off, but Publish moves it (old finding 7).
7. [low] When the nearest older time was never listed, the card suggests no listing but still says "Merge shows the new
   time on it". The job says so itself.

3, 5, 6 and 7 come from the earlier check, the job's hand-over and reading the code. They were not run again.

## Did the fix break anything else

Nothing else found. A chain of 3 or 4 times never listed together still becomes one event. Two events a person approved
stay two. No config, migration or dependency file changes, and the partner source stays off. The same code also serves
calendar and RSS feeds that give no ids. Those sources are off in the Nairobi file too, so the two majors must also be
fixed before either of those goes on.

## Tests, on the merge

| What | Result |
|---|---|
| Discovery, all files, in four parts, database tests on | `149 passed`, `142 passed`, `424 passed`, `1178 passed, 1 skipped` (1,893 passed) |
| Admin unit | `Tests 128 passed (128)`; claims `33 passed (33)`; collections `38 passed (38)` |
| Admin database | `Tests 154 passed (154)`; claims `9 passed (9)`; collections `53 passed (53)` |
| Admin type check and lint | clean |
| Admin browser flows | 10 of 13 pass; claims `4 passed`; collections `5 passed` |
| My own cases | `8 failed, 123 passed, 7 skipped`; before the fix `53 failed, 85 passed` |

- The one skipped discovery test is the plain-file copy of a test that runs only on Postgres.
- The 3 browser failures are "sees only their screens" for curator, ops and founder. The test's list lacks the Trending,
  Editorial and Categories screens. The same 3 fail on plain main, and this branch does not touch them.
- The browser flows ran on the browser already on this machine, not the exact build the repository pins.
- Of my 8 failures, 6 are finding 1 (2 of them failed before the fix too) and 2 are finding 2. The 7 skipped are Merge
  cases where the card suggests no listing.
- The discovery package has no type checker set up, so there was none to run.

## Needed for landing

- Main moved to 936f6ee3e after the tests. The branch still merges with it without a conflict. Its three new commits touch
  no file of this work and nothing in discovery, the admin app or the database. The tests were not run again on it.
- No migration, config or setting to apply.
- Land as one new commit. The branch name, and the message of its merge commit 88a4fe691, break the repository's naming
  rule (rule 8).
- Whether to land with the two majors open is the orchestrator's choice. My view: it is safe to land while every such
  feed is off, since it is not worse than main in any case I compared. Write both down as "fix before a feed without ids
  goes on".

Verdict: the three named majors are closed for their inputs; two majors are open beside them.
