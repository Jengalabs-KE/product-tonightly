Round: 1
Findings: 7
Blockers: 0
Majors: 3

Checked: `oracle/pexmcc` at 0882c3329, alone and merged with main. Made-up data, SQLite and throwaway Postgres, the console's real `admin_queue_decide`. Code paths are under `services/discovery/src/discovery/`. All times are one partner feed with no ids and one ticket link.
Not blockers only because every feed that can reach this code is off. **Fix 1 to 3 before any partner source goes on.**

1. [major] store.py:591: "same event" leaves the old time on show when both times were in the feed for one read. New in this fix: the same input worked on 399468e2c.
   - Input: 19:00 approved and live. One read lists 19:00 and 20:30, the next only 20:30. Answer `merged`, or Merge in the console.
   - Result: people see 19:00 on every later run, with no error, though the feed no longer has it. After `merged` our own record says 20:30.
   - Cause: the new "first seen after the last read" test also applies when a person has said "same".
   - Fix: with `said_same`, compare with the newer record's own `fetched_at`. Keep `first_seen` for the guess.
2. [major] store.py:609: a new time still replaces the wrong event when only one of the two older ones is live (the rest of old finding 2B).
   - Input: 17:00 and 20:00 listed together. Approve 17:00; leave 20:00 unanswered, or reject it. The next read has only 21:00; approve it.
   - Result: all three become one event at 21:00. The approved 17:00 is gone. The nearest one, 20:00, should have moved.
   - Fix: take only the nearest whenever two older items are not themselves a moved pair (they were once listed together). A chain 19:00, 20:30, 21:30, never listed together, still becomes one.
3. [major] writer.py:1193 and store.py:643: Merge on a moved-time card can hide one of two events a person approved.
   - Input: 19:00 at two addresses (or two branch names), both approved and live; the second moves to 20:30. Also 19:00 and 21:00 at one venue, the second moves to 20:00. Press Merge on the card's own suggestion.
   - Result: in 8 of 24 tries the card suggested the event that had not moved, while its note says "Merge shows the new time on it". Merge then hid the moved event: only 19:00 shows. It depends on random listing ids. Older than this fix (14 of 24 on 399468e2c), and missed by the last check.
   - Publish and `approved` were right each time.
   - Fix: suggest the listing of `older[0]` first, and do not run the `moved_from` guess in `resolve` when `apart=False` (a Merge).
4. [minor] store.py:591: the next night of a daily show is taken for a moved time.
   - Input: 9 Dec 19:00 approved. After it is over the feed lists only 10 Dec 19:00. Approve it.
   - Result: the 9 Dec event becomes the 10 Dec one. Merge and Publish also replace it; only Reject keeps it, and that drops the new night. Same on 399468e2c.
   - Fix: do not guess a move when the old start was already past when the new one was first seen.
5. [minor] writer.py:1433: the ticket link moves only if the old listing was live. If staff hid the old listing by hand first, Publish leaves the new one with no link. The card does say the link is left off. Fix: also move it from a hidden listing that is not under a takedown.
6. [minor] known, listed by the job as not done: after 19:00 to 20:30 is approved, a feed with both times shows only 19:00 and nobody is asked (old finding 5).
7. [low] writer.py:1189: on a moved-time card the note still says the link "is left off this one", but Publish moves it. The job says so itself.

The fixes for 1 to 4 were tried together on a scratch copy: those cases pass, and so do the job's tests, the matching tests (0 wrong merges of 30) and the ten files beside the change.

## The brief, point by point

| Point | Result | Input used |
|---|---|---|
| Old finding 1, second showing | Done | 19:00 and 20:30 together, then 20:30 alone; `approved` and real Publish: both stay |
| Old finding 2A, undone merge | Done | undo, then real Publish of both: both show |
| Old finding 2B, two events joined | Done when both are live; not in 2 above | 17:00 and 20:00, then 21:00 |
| Old finding 3, "same" shows the new time | Done for a changed title, venue or address; not in 1 above | the job's cases; one overlapping read |
| Old finding 4, ticket link on Publish | Done | real Publish, two moves in a row, a time typed in "Edit and publish" |
| Tests failed before, pass now | True: `28 failed` on 399468e2c, `28 passed` merged | the job's file on both |
| No matching test loosened | True: `test_event_matching.py` and `test_partner_answers.py` unchanged | diff |
| Old 5 and 6 done or listed; 7 and 8 left | True | hand-over |
| Source off, no config or migration | True | diff; city file |

## Merge with main

Clean, no conflict, tried again at the end of this check. Main's changes since the job's merge do not touch the changed files.
The job's own merge is right: main's takedown checks are kept, `notes` is there once, and the card shows each reason once.

Tests: pass
Merged with main c74a453c4: new and matching files `279 passed`; ten files beside the change `321 passed`; admin queue `21 passed`; admin types and lint clean (from the build cache). My own 67 cases: `18 failed` merged, all under findings 1 to 6; `26 failed` on 399468e2c; on the scratch copy with the fixes 2 fail (5 and 6, not tried).

Verdict: fix needed
