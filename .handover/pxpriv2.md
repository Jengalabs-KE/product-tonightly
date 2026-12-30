# pxpriv2: keep times of form entries carried out

Status: finished
Ran as: the model named in the brief, effort medium. No helpers.
Base: origin/main 467162255. Made-up data only, on a local throwaway database. No real database was touched.

## What the page says and what carries it out

The website's forms store four kinds of entry. There is no other table the site's public key may write to.
"Clean-up" is `private.retention_sweep()`, run nightly at 03:00 Nairobi by the worker job `system.retention_sweep`.

| Kind (table) | What /privacy says | Before | Now |
| --- | --- | --- | --- |
| Waitlist (`waitlist`) | Until asked, and no longer than 12 months after the app opens in the area | Clean-up, 90 days after launch. People who joined the app: no end. On request: `private.delete_waitlist_contact` | The same, and people who joined go 12 months after launch |
| Venue claim (`venue_claims`) | Until the claim ends, and 7 years after | Clean-up, 7 years after `ended_at` | No change, now tested |
| Venue claim, contact | 12 months after we last spoke | Clean-up, 12 months after the last change | No change, now tested |
| Event (`event_submissions`) | While the listing is on Plansy | **Nothing** | Clean-up: the details go when the listing is over (below) |
| Event, contact | 12 months after we last spoke | Clean-up, 12 months after the last change | No change, now tested. The row goes once details and contact are both over |
| Removal request (`takedown_requests`) | The request and what we did: 7 years | Clean-up, 7 years, also if it was still open | 7 years, never while it is open |
| Removal request, contact | 12 months after we close it | Clean-up, 12 months after the last change of a closed one | No change, now tested |
| All forms: scrambled code of the internet address (`private.form_rate`) | Deleted within a day | Only when the next entry came in | Clean-up, every night. The count for everyone names nobody and stays |

## When an event entry is over

Only entries from the website's form. What a signed-in person sends in the app has its own rules and is not touched.

| The entry | What happens |
| --- | --- |
| Listed (also when the night is over but the listing is still live) | Stays |
| Merged into another listing that is live | Stays |
| Listing removed, or merged into one that was removed | Details go that night |
| Listing hidden for now | Stays until the date is past, then the details go |
| Accepted, but tied to no listing | Stays until the date is past, then the details go |
| A removal request about the event is open | Stays until it is closed |
| Refused, never handled, or still in review | The whole row goes 12 months after it was sent, not before |
| Carries a yes to reuse a poster | Stays: the row is the proof of that yes |

"Details go" means the words, link, price, time and names are emptied. The contact and the record of the consent stay until the contact's own 12 months are over, because the page gives the contact its own time and an earlier rule (pf18) keeps it so that we can reply. Then the row goes. The listing itself is never touched.

## Choice for the owner

**Entries that never became a listing: 12 months after they were sent.** No page and nothing in docs/legal names a time, so the brief's 12 months were taken. The page was not changed.

## What changed

- `supabase/migrations/20261224090600_pxpriv2_01_form_entry_keep_times.sql`: one helper, `private.event_entries_over()`, that only the clean-up may run (nothing for public, anon, authenticated or the service key); four new steps and one stricter step in the clean-up. It deletes nothing when put in. It can run twice.
- Two clean-ups at once: the second waits for the first.
- The clean-up's own changes to an event entry no longer count as "last change", so emptying an entry does not start its contact's 12 months again.
- The log (`audit_log`, `retention_sweep`) gets counts per step: `waitlist.joined`, `event_submissions.details`, `event_submissions`, `form_rate`. No contents.
- Tests: `supabase/tests/pxpriv2_form_entry_keep_times_test.sql`, and part 6 of `supabase/scripts/concurrency-check.sh`.
- `docs/OPEN-ITEMS.md`: four rows.

## Tests run

| What | Count |
| --- | --- |
| database from zero (`supabase db reset`) | 171 migrations, last 20261224090600 |
| all SQL tests | `Files=81, Tests=6015` `Result: PASS` |
| the new SQL test in it | `Files=1, Tests=54` `Result: PASS` |
| the new test with one rule broken at a time | 14 of 14 broken rules turned it red |
| `supabase/scripts/concurrency-check.sh` (two clean-ups at once is part 6) | `All concurrency checks passed.` The waiting check is red without the lock |
| apps/api: submissions, worker, party privacy, console actions, new organiser, parts stay | `Test Files 10 passed (10)`, `Tests 182 passed (182)` |
| apps/api: listings, venue listing, takedowns, privacy, photos, album, editorial, wiring, sign-in limits, venue guard, cost map | `Test Files 12 passed (12)`, `Tests 232 passed (232)` |
| apps/api, takes (the two files that read claims) | `Test Files 2 passed (2)`, `Tests 44 passed (44)` |
| apps/api, WhatsApp (claims) | `Test Files 12 passed (12)`, `Tests 142 passed (142)` |
| apps/api, WhatsApp without a database | `Test Files 5 passed, 1 skipped (6)`, `Tests 43 passed, 10 skipped (53)` |
| services/agents cost map (2 files) | `Test Files 2 passed (2)`, `Tests 61 passed (61)` |
| `scripts/test/role-rights.test.mjs` | `tests 4, pass 4, fail 0, skipped 0` |
| types and lint, apps/api | clean, both exit 0 |

- Not run: the rest of the API tests, the site's and the console's tests, and the Python takedown drill in infra/jobs. None of their code changed.
- The WhatsApp suite failed once at first because it was started with the wrong database name. The count above is the right run.

## Done when

- Every keep time named for a form entry is carried out: yes, table above.
- With a test: yes, each kind just before and just after its time; an event listed, unlisted, merged, refused and never handled; a second run in the same night; two runs at once.
- A new kind of form entry with no keep time turns a test red: yes. The test makes one up and sees it noticed.
- Counts and the choice are here: yes.
- Pushed, and no test runs any more: yes.

## Known limits

- "Last spoke" is the last change to the entry, as before. Nobody records the real date.
- No page or job handles these event entries, so none is marked as accepted by itself. One that is listed by hand without that mark counts as never handled and goes after 12 months.
- The waitlist's time runs from the launch of any city. That was so before.
- A new kind of entry is noticed when it has its own table. A new kind inside one of the four tables is not.
- `supabase/README.md` and docs/legal/08 were not updated: not files of this piece.
- This branch's name was given by the session and has a word that repo rule 8 forbids. Rename it when it lands.

## Left

- The owner's choice above, and the four rows in docs/OPEN-ITEMS.md.
