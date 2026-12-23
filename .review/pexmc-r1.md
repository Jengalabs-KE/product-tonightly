Round: 1
Findings: 8
Blockers: 0
Majors: 4

Checked: `oracle/pexmc` at 399468e2c against 37f86d51f. Made-up data, SQLite and throwaway Postgres, the console's real `admin_queue_decide`. Paths are under `services/discovery/src/discovery/`. "Listing" is what people see.
Not blockers only because every feed that can reach this code is off. **Fix 1 to 4 before any partner source goes on.**

1. [major] store.py:566-589: a second showing is taken for a moved time, and the first one disappears.
   - Input: feed lists 19:00 and 20:30 (no ids, one link). Approve 19:00. The next read has only 20:30 (19:00 sold out). Approve or publish 20:30.
   - Result: 19:00 is gone, only 20:30 shows. The card wrongly says "this looks like a new time", and no answer keeps both. The old code kept both records.
   - Fix: in `moved_pair`, return False when the newer item was first seen at or before the older one's last read.
2. [major] store.py:581-589, 620-625: "these are two events" is overruled by the next approval.
   - Input A: 19:00 moved to 20:30, merged by mistake, `undo-merge`, then approve both. Result: one event; `keep_apart` is overwritten by `same`. After a "merged" answer the old code kept two.
   - Input B: 17:00 and 20:00 both approved and live, next read has only 21:00, approve it. Result: 17:00 and 20:00 are joined to each other and only 21:00 shows.
   - Fix: `moved_pair` returns False for a `keep_apart` pair. When two older items kept apart both qualify, `moved_from` takes only the nearest start.
3. [major] store.py:572, 631 and writer.py:1271: "same event" still leaves the old time on show when one more word changed.
   - Input: 19:00 to 20:30, and the title becomes "Quiz Night (new time)", or the venue or address gains a word. Answer `merged`, or Merge in the console.
   - Result: the listing says 19:00 on every later run, no error. After `merged` our own record says 20:30. The README states this limit, but the order says the new time must be shown.
   - Fix: when a person says "same", skip the `_facts_but_time` test. Keep it for guessing (approve, and the card's note).
4. [major] writer.py:1048-1055, 1283-1287: Publish on a moved-time card loses the ticket link.
   - Input: 19:00 live, moved to 18:00 or 20:30, Publish or Edit and publish in the console.
   - Result: the new listing has no ticket link; the old one is hidden and still holds it. Later runs do not repair it. The old code refused this publish. The hand-over says "Not tested".
   - Fix: when the writer hides the old listing there, move its ticket link to the new one.
5. [minor] store.py:640: after 19:00 to 20:30 is approved, a feed listing both times shows one event at 19:00. 20:30 is gone and nobody is asked. Fix: if both times come in one read, ask.
6. [minor] writer.py:1048: two branches published in the console in one sitting: the second is refused (one listing per link) until the next sync takes the link off. Then it works. Fix: say so on the card.
7. [minor, older] after `undo-merge`, approving both on the command line shows neither: both attach to the hidden listing. Same on the old code.
8. [minor] store.py:541: `asked_about` scans the whole queue table for each open event, for every source: 31 ms with 20,000 past rows, so about 30 s a sync with 1,000 open. Fix: search by text only when the item has no reason of its own, or add an index later.

The fixes for 1 to 4 were tried on a scratch copy: those cases pass, and so do all of the job's new tests and `test_event_matching.py`.

## The brief, point by point

| Point | Result | Input used |
|---|---|---|
| Two approved events stay two | Done for the named case; not after a move or an undo (1, 2) | two addresses, two names, three branches, partner ids, a staff-made listing, real Publish |
| New time stored and shown, old kept | Done when only the time changed; not in 3 | 18:00, 20:30, three moves in a row, back to 19:00, real Merge, Reject |
| Card says why | Done | rendered card; notes from the writer |
| Failed first, then three runs | True: old code `138 failed, 4 passed`, new code all pass | the new test file on both |
| No matching test loosened | True: no old test file changed | diff; wrong merges 0 of 30 |
| Source off, no config or migration | True | diff; city file |

## Merge with main (f4032ee60): conflicts in 3 files

Main now has pf18 (takedown checks, and its own notes on the card). Resolved on a scratch copy like this:
- `writer.py`: keep main's `_match_events`, add `apart: frozenset[str] = frozenset()` and leave those ids out of `rows`. Keep `_listings_told_apart`, delete `_match_live`. In `_publish_event` pass `apart`, and use main's ticket-link test plus `str(link["id"]) not in apart`.
- `queue.ts`: keep main's `notes: string[]` and `isTakedownNote`, add `askReasons` without its capital first letter. **No conflict marker here:** `parseEvidence` ends up with `notes` twice; delete the branch's two lines.
- `QueueBench.tsx`: import both helpers. Delete the branch's "Why you are asked" block (also merged silently, it would show every note twice) and use `askReasons(otherNotes)` in main's line. Change the words in `queue-why.test.tsx` to match.

Tests: pass
New and matching files `352 passed`; ten files beside the change `339 passed`; admin `16 passed`, types and lint clean (types and lint from the build cache, same files). Trial merge: the discovery test files of both sides pass, admin `21 passed`. My own cases: 27 fail (findings 1 to 5 and 7), on the branch and on the trial merge.

Verdict: fix needed
