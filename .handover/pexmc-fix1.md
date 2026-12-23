# pexmc-fix1 hand-over

Run: pexmc-fix1-a1. Model: sonnet (claude-sonnet-5-6). Effort: medium.
Branch: oracle/pexmc-fix1-a1. Commits only, nothing pushed. The partner source stays off; no config,
migration or source register change.

Status: finished

## Founder said

(nothing)

## Findings of `.review/pexmc-r1.md`

All new tests are in `services/discovery/tests/test_partner_moves.py`. The final file, run on the old
code (399468e2c): `28 failed`. On the merged tree: `28 passed`.

| Finding | State | Test |
|---|---|---|
| 1, second showing taken for a moved time | fixed | `test_a_second_showing_is_not_taken_for_a_moved_time` |
| 2A, undone merge overruled | fixed | `test_approving_both_after_an_undone_merge_keeps_two` |
| 2B, two live events joined | fixed | `test_a_new_time_never_joins_two_approved_events` |
| 3, "same event" keeps the old time | fixed | `test_same_event_stores_the_new_time_when_more_than_the_time_changed`, `test_the_listing_shows_the_new_time_after_same_event` |
| 4, Publish loses the ticket link | fixed | `test_publish_on_a_moved_time_keeps_the_ticket_link` |
| 5, both times listed after an approved move | not done: needs a change to how reads are re-merged | none |
| 6, second branch refused until the next sync | not done: the card would have to look up other open cards | none |
| 7, 8 | left, as the brief says | |

What differs from the report's fixes:
- 2B: the report limits "nearest start only" to older items a person kept apart. It also applies here
  when two of them are both live, asked about or not.
- 3: a "same event" answer also passes over an earlier `keep_apart` between the two (the later answer
  wins). A guess never does.
- 4: the link moves only on Publish or Edit and publish, only when the old listing was hidden just then,
  is not under a takedown, and the new one has no link of its own.

Small thing left: on a moved-time card the note still says the ticket link "is left off this one".
Publish now moves it over.

The README's "Answering a moved time" now says what the code does.

## Merge with main (b31b34a46)

Main had not changed the three files since the review. No older matching test was edited.
- `writer.py`: kept main's `_match_events`, with `apart` leaving those ids out of its rows; dropped
  `_match_live`; kept `_listings_told_apart`; main's ticket-link test plus `not in apart`.
- `queue.ts`: main's `notes: string[]` and `isTakedownNote`; `askReasons` without the capital first
  letter; the branch's two `notes` lines in `parseEvidence` removed (no conflict marker there).
- `QueueBench.tsx`: both helpers imported; the "Why you are asked" block removed; main's line uses
  `askReasons`. `queue-why.test.tsx` (this branch's own test) has the new words.

## Test counts, merged tree

All through the heavy gate, on SQLite and a throwaway database `tonightly_pexmc_fix1` (dropped).
- Discovery, 15 files (moves, answers, event matching, partner, partner feeds, writer, writer live match,
  store freshness and takedown, merge review, two review files, series, event sources, basics, clean and
  score): `4 failed, 710 passed in 83.70s`. The 4 were the new publish tests failing in their own setup
  (database role). Only that test helper changed afterwards.
- `event pairs: wrong merges 0 of 30; true merges 27 of 30`
- `test_partner_moves.py` after the helper fix: `28 passed in 8.54s`
- Admin `queue-why`, `queue-notes`, `lib`: `Test Files 3 passed (3)`, `Tests 21 passed (21)`
- Admin typecheck and lint: `Tasks: 3 successful, 3 total` (fixtures build from cache; both checks ran)

No full suite, no CI.
