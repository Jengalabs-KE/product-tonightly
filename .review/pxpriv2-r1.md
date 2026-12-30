# pxpriv2, check round 1 of 2: keep times of form entries carried out

Reviewed commit: `ec1d5e675` on `pxpriv2-keep-times-m7dt05`, against `origin/main` `e3e7d0d6f`. It starts from `467162255`; the two merge without a conflict. Main has changed only the website and papers since.
Blockers: 0
Majors: 1
Minors: 7 (2 are on main too)
Tests: pass
Verdict: may it land: **no**, not before finding 1 is repaired, or the owner confirms it as it is. The repair is two conditions in one function, and was tried.

The checker did not write this work. Report only: nothing was fixed. "Tried" means on throwaway copies of a local database with made-up rows; none is committed.

## Findings

1. **[major, new] An event entry that still waits for a person goes, even when its night is still to come or somebody worked on it yesterday.** `supabase/migrations/20261224090600_pxpriv2_01_form_entry_keep_times.sql:42`
   - Trigger: an entry marked as received or in review, sent a little over 12 months ago. Only the day it was sent counts. The night and the last change are not looked at. The form takes dates up to 400 days ahead, so 35 days of them fall past the limit. No page handles these entries, so an entry stays "received" unless somebody marks it by hand.
   - Tried: yes. Sent 366 days ago, night in 30 days, received: gone. The same in review, changed yesterday: gone.
   - The contact goes with the row. The page gives it 12 months after we last spoke, so here it goes up to 12 months early. The same holds for a refused entry whose last change was a month ago.
   - The hand-over names 12 months as the owner's choice. It does not say that this also takes entries with a night to come or with recent work.
   - Smallest fix, tried: a received or in-review entry goes only when the last change is also 12 months old and its night is past. Both entries above then stay, and a refused one goes as before. One check of the new test, "in review, after", then needs an older last change in its made-up entry, and one count changes with it. Whether a refused entry's contact should wait for its own 12 months is a question for the owner.
   - Main too: no. On main these entries never go.

2. **[minor, main too] The 7 years of a removal request run from the day it was sent, not from what we did.** Same file, `:85-88`
   - Trigger: a request closed long after it was sent. If it was open for 7 years, it goes the night after it is closed, contact included. The page says the contact goes 12 months after closing, and that we keep what we did for 7 years.
   - Tried: yes. Main is worse: there an open one goes too.
   - Smallest fix, not tried: store the day it was closed and count from there. The day of the last change will not do, because the clean-up's own contact step moves it.

3. **[minor, new] An entry with a yes to reuse a poster stays for ever, with its words and the organiser's name.** Same file, `:35`
   - Trigger: that mark on an entry from the website. The form cannot set it (tried as a visitor and as a signed-in person: refused) and no code does, so only staff could by hand. `docs/legal/07` keeps proof for 7 years, then deletes it.
   - Tried: yes, 20 years old and still whole. Its contact goes on time.
   - Smallest fix, not tried: let the proof hold the row for 7 years, not without end.

4. **[minor, new] A hidden listing with more nights to come counts as past after its first night.** Same file, `:25`
   - Trigger: a listing hidden for now whose later nights are stored as separate dates. The entry's words go, though the hand-over says it stays until the date is past.
   - Tried: yes. Smallest fix, tried: count the listing's stored nights in the last day. The entry stays and the tests stay green.

5. **[minor, new] Two more cases where the words of an entry go although its listing may come back.** Same file, `:24` and `:26-30`
   - Trigger a: the listing is only hidden and still to come, but one that was merged into it was removed.
   - Trigger b: the night is past, the listing is hidden, and the open removal request names the venue, not the event.
   - Tried: yes, both. The listing and the request themselves stay. Smallest fix, not tried: look at the kept listing's own state for a, and also match the event's venue for b.

6. **[minor, new] While a clean-up runs, a form entry can wait for it to end.** Same file, `:81`
   - Trigger: an entry from a connection whose code was just removed, or from any connection if a code older than a day was there. That is likely on the first night only. The step keeps its lock until the whole clean-up is done.
   - Tried: yes, with a clean-up held open for 4 seconds. The entry waited 2.9 seconds, against under 0.1 on main. With a limit of 3 seconds on a request, a longer clean-up would refuse it. A clean-up over 4,000 event entries takes under a second.
   - Smallest fix, put in place on a copy, its gain not measured: make this the last step.

7. **[low, main too] The waitlist's time can be set longer than the page allows.** The older waitlist step in `private.retention_sweep`; the new one is at `:71`
   - Trigger: the setting for days after launch is raised above 365. It is 90 today, and nothing in the console or the API names it.
   - Tried: yes, at 500 an entry is still there 400 days after launch. Smallest fix, tried: the new 12-month step for everybody, not only for those who joined.

8. **[low, new] The question "which entries are over" gets slow with many entries and many open requests.** Same file, `:17-44`
   - Tried: 200,000 event entries and 200 open requests. The question takes 34 seconds and the whole clean-up 66, in one piece. Real numbers are far smaller. No fix needed now.

## 1. Every kind, by myself

"Before" and "after" are one second either side, in one clean-up.

| Entry | The page | Before | After |
| --- | --- | --- | --- |
| Waitlist, not joined | no longer than 12 months after opening | stays on day 90 | gone on day 91 |
| Waitlist, joined | the same | stays the day before 12 months | gone on the day |
| Venue claim | 7 years after it ends | stays | gone |
| Venue claim, contact | 12 months after we last spoke | stays | gone |
| Event, listed | while it is listed | stays, also when the night is over | words go when the listing is removed |
| Event, contact | 12 months after we last spoke | stays | gone |
| Event, refused | not named | stays | gone 12 months after it was sent |
| Event, waiting | not named | stays | gone 12 months after it was sent: finding 1 |
| Removal request, closed | 7 years | stays | gone |
| Removal request, contact | 12 months after closing | stays | gone |
| Code of the internet address | within a day | | gone every night; the count for everyone stays |

The waitlist rows come from the piece's own test, which I ran; the others from my own script.

- Twice in a night: the second run finds nothing, for every kind.
- Two at once, over 4,000 event entries, 1,000 claims, 200 requests and 1,000 codes: one run counts all of it, the other counts 0, no step fails. The end state equals that of a single run.
- Somebody accepts an entry in the second the clean-up runs: it stays.

## 2. What must stay, and what can stay for ever

- A listing: never touched.
- An entry waiting for a person: can go, finding 1. A waiting venue claim stays; its contact goes after 12 months, as the page says.
- An open removal request: stays, also after 20 years, with its contact. On main it went.
- Proof of a consent: an emptied entry keeps the version agreed to until its contact goes, then the row goes. The page promises nothing more.
- For ever: finding 3. An open claim or request stays until a person closes it. That is what the page says.

## 3. Rights, and putting the step in

- `private.event_entries_over()` can be run by its owner only. `private.retention_sweep()` can be run by the owner and the service key, as before.
- Tried as visitor, signed-in person, service key, warehouse, event collector and the web entrance: all refused the first; all but the service key refused the second. None of them but the service key may delete from the four tables, as before.
- Putting it in over 200,000 event entries, 400 requests and 50,000 claims: about 10 milliseconds in all. Not a row changed, also when put in twice. It locks the event entries fully for those milliseconds, whatever their number. It would wait behind a long transaction on that table; whether any job holds one was not looked at.

## 4. The database

- From zero: 171 steps, last `20261224090600`.
- Over a filled database of the step before (170 steps, last `20261224090500`): goes in, no row changed.
- The new test on the database before the step: red at its second check, then it stops at the function that is not there.
- No older test was changed. The branch adds one test file and one part to the script for runs at once.
- Broken on purpose, one rule at a time: site entries only, the poster mark, open requests stay, the count for everyone, open request about an event, the later of the two dates. Each turned the new test red. Without the lock, the script for runs at once is red.

## Tests: pass

| What | Count |
| --- | --- |
| all SQL tests, on four copies side by side | `files 81 tests 6015 failed 0` |
| the new SQL test in it | 54 of 54 |
| `supabase/scripts/concurrency-check.sh` | 14 of 14 ok, `All concurrency checks passed.` |
| `scripts/test/role-rights.test.mjs` | `tests 4, pass 4, fail 0, skipped 0` |
| apps/api: worker, submissions | `Test Files 2 passed (2)`, `Tests 45 passed (45)` |
| apps/api: takedown everywhere, kept photos, console actions | `Test Files 3 passed (3)`, `Tests 59 passed (59)` |
| apps/api: privacy, party privacy, parts stay | `Test Files 3 passed (3)`, `Tests 26 passed (26)` |

The API files failed to start at first, because two shared packages were not built on this machine. They were built, and the counts are from the run after that.

## Not checked

- The rest of the API tests, the WhatsApp, website and console tests, types and lint. No code of theirs changed.
- Entries stored by the website's host instead of the database. The clean-up does not reach them; `docs/ops/SITE-FORM-DELETION.md` gives that work to a person.
- Copies in backups, and the real database: how many entries it has, and whether the nightly job runs there.
- Whether 12 months is right for entries that never became a listing. That is the owner's choice.

## Ready rows for docs/OPEN-ITEMS.md

Finding 1 is to be repaired before landing, so it has no row.

| Piece | Where | What | Size |
| --- | --- | --- | --- |
| pxpriv2 round 1, #2 | `.review/pxpriv2-r1.md`; the removal request step of `private.retention_sweep` | The 7 years run from the day a request was sent, not from the day we closed it. One closed very late goes too soon, contact included. Store the day it was closed and count from there. | minor |
| pxpriv2 round 1, #3 | `.review/pxpriv2-r1.md`; `private.event_entries_over()` | Before posters can come with the website's form: an entry with a yes to reuse a poster never goes. Keep the proof 7 years, then delete it. | minor |
| pxpriv2 round 1, #4 | `.review/pxpriv2-r1.md`; `private.event_entries_over()` | A hidden listing with later nights counts as past after its first. Fix, tried: count the nights in `public.event_sessions`. | minor |
| pxpriv2 round 1, #5 | `.review/pxpriv2-r1.md`; `private.event_entries_over()` | An entry's words go while its listing is only hidden, if one merged into it was removed, or if the open removal request names the venue and the night is past. | minor |
| pxpriv2 round 1, #6 | `.review/pxpriv2-r1.md`; the `form_rate` step of `private.retention_sweep` | A form entry sent during the nightly clean-up can wait until it ends. Make this the last step. | minor |
| pxpriv2 round 1, #7 | `.review/pxpriv2-r1.md`; the waitlist steps of `private.retention_sweep` | The setting `waitlist.keep_days_after_launch` can be set past the page's 12 months. Fix, tried: the 12-month step for everybody. | low |
| pxpriv2 round 1, #8 | `.review/pxpriv2-r1.md`; `private.event_entries_over()` | Slow with very many entries: 34 seconds for 200,000 entries and 200 open requests. Look again if the forms ever get that busy. | low |
