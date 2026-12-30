# pxpriv2, check round 2: keep times of form entries carried out

Reviewed commit: `e168b5554` (pxpriv2-fix1), against `ec1d5e675` (round 1) and `origin/main` `d9959bbac`. It holds main up to `e3e7d0d6f`. The two merge without a conflict, and main has changed nothing in the database since.
Blockers: 0
Majors: 0
Minors: 4 (2 minor, 2 low; none is on main too)
Tests: pass
Verdict: may it land: **yes**. All eight findings of round 1 are closed. The four below can wait as rows.

The checker did not write this work. Report only: nothing was fixed. "Tried" means on throwaway local databases with made-up rows; none is committed.

"The step" is `supabase/migrations/20261224090600_pxpriv2_01_form_entry_keep_times.sql`.

## Findings

1. **[minor, new] A waiting or refused entry keeps its words after its listing was removed, if its event had been merged into that listing.** The step, `:61-67` and `:135`
   - Trigger: an entry marked received, in review or refused is tied to an event. That event was merged into another one, and the kept one is removed. An accepted entry loses its words that night. These three keep them until their own 12 months are over. The page says: while the listing is on Plansy.
   - Why it is not a major: no code ties an entry of the website's form to an event. Somebody has to do it by hand and leave the entry unaccepted. If the entry's own event is removed, the words go at once in every state.
   - Tried: yes, all three states.
   - Smallest fix, tried: let "its listing is removed" count for every state, and let the step that empties words also take a waiting entry that still has a contact. All three are then emptied, and the new test stays at 90 of 90.
   - The same happens to an entry with a yes to reuse a poster: its words stay 7 years after it was sent. That is the written choice of round 1, #3, and only staff can set that mark. The fix above does not change it.
   - Main too: no. Main never empties entries at night.

2. **[minor, new] Six rules can be broken without the new test turning red.** `supabase/tests/pxpriv2_form_entry_keep_times_test.sql`
   - The rules work today. My own comparison notices all six; the test does not:
     - the end of a night that runs past midnight
     - the end of a later night
     - the entry's own day, when it is later than the listing's
     - an escalated request counts as open
     - a merge that was undone no longer counts
     - the day is Nairobi's, not UTC's (this one shows only between 21:00 and 24:00 UTC)
   - The hand-over's "32 of 32" is about its own list of broken rules, which does not name these.
   - Smallest fix, not tried: one made-up entry for each.
   - Main too: no.

3. **[low, new] The question "which entries are over" is slow when there are many merges.** The step, `:47` and `:50`
   - Trigger: many entries with an event each, and many merged venues. For every event, all merges are read. Round 1, #8 is solved for many entries about few events; this is another case.
   - Tried: 5,000 events and 5,000 merges: about 7 seconds. 2,000 events and 30,000 merges: about 44 seconds. Both times include filling the tables, which took about 1 second without merges. The clean-up asks this question twice. Real numbers are far smaller.
   - Smallest fix, tried: an index on `public.merges (merged_id)`. The same two then take 0.2 and 0.4 seconds, with the same answer.
   - Main too: the index is missing there too, but the slow question is new.

4. **[low, new] What is left of round 1, #6: after its last step, the clean-up must finish quickly.** The step, `:156`; `apps/api/src/worker/handlers.ts:107-111`
   - Trigger: the codes go last, but the nightly job does two more small things before it lets go. If those ever get slow, one waiting visitor holds up all others, because all forms share one row of the spam limit.
   - Tried: held open for 3 seconds on purpose, every new form entry waited to the end, of all four kinds. In a normal run nobody waited (part 4).
   - Smallest fix, not tried: remove the codes in a transaction of their own, after the clean-up. No need now.
   - Main too: no. There the codes are not removed at night.

## 1. Round 1, each finding by its own trigger

| Finding | Round 1's version | Now |
| --- | --- | --- |
| 1, received, night in 30 days | gone | stays whole; its contact goes on time |
| 1, in review, changed yesterday | gone | stays, with its contact |
| 1, refused, changed a month ago | gone with its contact | words gone, contact stays |
| 2, request open 8 years, closed today | gone, or without its contact | stays whole |
| 3, yes to a poster, 20 years old | stays for ever | gone |
| 4, hidden, a later night to come | words gone | stays |
| 5a, kept listing only hidden, a merged one removed | words gone | stays |
| 5b, open request names the venue | words gone | stays |
| 6, a visitor during a clean-up | could wait for it | no wait seen; see finding 4 |
| 7, waitlist setting at 500 days | still there after 400 days | gone |
| 8, many entries | slow | closed for that case by the hand-over's figures, not measured again; see finding 3 |

## 2. Every kind and every state

My rule, written from the page before comparing. Where the page is silent, it follows the choice written in the step.

- **Event entry, words.** They stay while the listing shows, or the one it was merged into. They stay while a request about the event, its venue, or one merged with either is open. A yes to a poster holds them for 7 years after sending.
  - Accepted: they go when the listing is removed, or when the last of all nights is before today in Nairobi.
  - Refused: they go 12 months after sending.
  - Waiting: sent 12 months ago, unchanged for 12 months, and the last night past.
- **Event entry, contact.** 12 months after the last change. The row goes when words and contact are both over.
- **Venue claim.** 7 years after it ended, never while it is open. Contact: 12 months after the last change.
- **Removal request.** 7 years after it was closed, never while it is open. Contact: 12 months after closing.
- **Codes of the internet address.** Gone every night. The count for everyone stays.
- An entry from the app, a listing, a venue and a merge are never touched.

Made-up entries in random states, compared with that rule in a program of my own:

| | Entries | Differences |
| --- | --- | --- |
| Event entries | 14,100 | 0 |
| Venue claims | 5,200 | 0 |
| Removal requests | 5,720 | 0 |

- 13 rounds. Many times lie exactly on the limit, one second before it, or one second after it: 12 months, 7 years, and midnight in Nairobi.
- In the mix: all states, nights to come, changes since, listings live, hidden, removed and not yet shown, up to three more nights, chains of merges, merges undone, and requests by event, venue, item or link.
- No step failed. A second run in the same night found nothing. No entry's last change moved.
- The comparison can fail: with 28 of 34 rules broken on purpose it found differences. The other 6 are things it does not look at.
- My rule treats a waiting entry like the step does. Finding 1 came from separate cases.
- Waitlist, day by day: there on day 90, gone on day 91 unless joined. There one day short of 12 months, gone on the day. With the setting at 5,000 days: gone at 12 months.

## 3. Closing a removal request

- Every way was used: remove, correct, refuse, one item, one item with "close", the purge of a source, left open and closed by its last item, escalated and then refused, changed by hand, and stored closed at once. The day is stored each time.
- A request that is only hidden has no such day.
- A later reply or another change does not move the day. The console refuses every action on a closed request (50 of 50).
- Opened again, by hand, as no page can: the day is emptied. Closed again in each way: it gets a new one.
- Requests closed before the step, closed in the same ways and answered later: all but one get the real day, within 0.05 seconds. One changed by hand has no log and gets its last change, which is later, never earlier.

## 4. Rights, two runs, waiting, the database

- Rights: the only difference to main is two new functions, and only the owner may run them. Tried as visitor, signed-in person, service key, warehouse and event collector: all refused. Only the service key may run the clean-up. A visitor can neither read nor set the closing day, nor send a request that is already closed, nor set the poster mark. The signed-in person sees the same columns as before.
- Two at once, over 60,000 event entries and 4,000 claims: one counts all 60,000, the other 0, and no step fails. Without the lock, the script for two runs is red.
- Waiting: in that run of 1.6 seconds, 24 form entries of all four kinds took 0.1 seconds at most, as on main.
- From zero: 171 steps, last `20261224090600`.
- Over a filled database of the step before (170 steps): 0.1 seconds with 100,000 event entries, 2,000 requests and 300,000 log rows. 1,500 closed requests got a day. No entry and no last change moved. Put in again over another filled one: not a row changed.

## 5. The tests

- The new test on round 1's version: 17 red, then it stops at the column that is not there. On the step before: 2 red, then it stops at the function that is not there.
- 34 rules broken one at a time: 28 turn it red. The other six are finding 2.
- Older checks: none is weaker. Those for refused and in-review entries follow the new rule and still look at both sides. Those for requests count from the closing day. In the script for two runs only the made-up entries changed. No test of another piece was touched.

## Tests: pass

| What | Count |
| --- | --- |
| all SQL tests, on four copies side by side | `files 81 ok 6051 notok 0` |
| the new SQL test in it | 90 of 90 |
| `supabase/scripts/concurrency-check.sh`, on a copy | 14 of 14 ok, `All concurrency checks passed.` |
| `scripts/test/role-rights.test.mjs` | `tests 4, pass 4, fail 0, skipped 0` |
| apps/api: worker, console actions, submissions | `Test Files 7 passed (7)`, `Tests 158 passed (158)` |
| apps/api: takedown everywhere, kept photos, privacy | `Test Files 4 passed (4)`, `Tests 25 passed (25)` |
| apps/api: listings, editorial, album, venue listing | `Test Files 4 passed (4)`, `Tests 70 passed (70)` |
| apps/admin, with the database: takedowns, actions, history, review fixes | `Test Files 4 passed (4)`, `Tests 80 passed (80)` |

## Not checked:

- The takedown drill in infra/jobs. The hand-over says one check is red there and on main; I did not repeat it.
- The rest of the API, WhatsApp, website, console and agents' tests, types and lint. No code of theirs changed.
- The hand-over's own speed figures with 200,000 entries.
- Entries stored by the website's host, copies in backups, and the real database.
- Whether 12 months is right for entries that never became a listing. That is the owner's choice and has its row.

## Ready rows for docs/OPEN-ITEMS.md

| Piece | Where | What | Size |
| --- | --- | --- | --- |
| pxpriv2 round 2, #1 | `.review/pxpriv2-r2.md`; `private.event_entries_over()` and the step `event_submissions.details` | An event entry that is waiting or refused keeps its words until its own 12 months are over, although the listing its event was merged into was removed. Only possible when somebody ties it to an event by hand. Fix, tried: a removed listing counts for every state. Do it before a page for these entries is built. | minor |
| pxpriv2 round 2, #2 | `.review/pxpriv2-r2.md`; supabase/tests/pxpriv2_form_entry_keep_times_test.sql | Six rules have no check that turns red: the end of a night past midnight, the end of a later night, the entry's own later day, an escalated request, a merge undone, the day in Nairobi. Add one made-up entry for each. | minor |
| pxpriv2 round 2, #3 | `.review/pxpriv2-r2.md`; `public.merges` | The nightly question about event entries reads all merges once for each event: about 44 seconds with 2,000 events and 30,000 merges. Fix, tried: an index on `merged_id` (0.4 seconds). | low |
| pxpriv2 round 2, #4 | `.review/pxpriv2-r2.md`; apps/api/src/worker/handlers.ts (`system.retention_sweep`) | Whatever is added to the nightly job after the clean-up keeps every sender of a form waiting. Keep it short, or remove the connection codes in a transaction of their own. | low |
