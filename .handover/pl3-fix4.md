# pl3-fix4

Status: finished

Run as: the model the brief names, effort medium. No helpers or sub-sessions.

## What changed

Branch starts from the pl3-fix3 branch, with origin/main merged in. Review copied to `.review/pl3-fix3-c1.md`.

- `dedupe.py`: a shared booking link alone no longer proves one event. If one source gives the two
  records two ids, or both have addresses that differ, the pair is "ask": both are queued for a
  person and never merged. Addresses that are only shorter or longer forms of each other still match
  (venue name, city, country code, postcode and "Rd/St/Ave" are ignored).
- Finding 1 (two events on one link merged): fixed by the rule above.
- Finding 2 (moved time ignored, no id column): the new time now stays as its own item and is queued
  as "possible duplicate". It is not applied to the old listing by itself.
- Minor 3: an iCal SUMMARY or LOCATION with a line break is skipped and reported.
- Minor 4: the same moment written two ways now makes the same id.
- README updated. The source stays off; no city config changed.

## Tests (services/discovery)

The new matching and feed tests for both majors failed before the fix (7 failed) and pass after it.

- Offline, whole suite: `1475 passed, 129 skipped in 25.87s`
- With Postgres, whole suite: `1603 passed, 1 skipped in 69.70s (0:01:09)`

Postgres was a throwaway local server with all 125 migrations and stand-ins for sign-in, storage,
realtime and vault. It is not the real stack. The last README sentence was added after that run.
No CI workflow was run.

## Done when

- Each major has a failing-then-passing test: yes.
  - Finding 1: `test_a_shared_link_with_two_ids_or_two_addresses_goes_to_a_person`,
    `test_two_addresses_on_one_booking_link_are_two_items_and_a_person_is_asked`.
  - Finding 2: `test_a_moved_time_in_a_feed_with_no_ids_is_put_to_a_person` (18:00, 19:30, 20:30).
- Real duplicates from two sources still found: yes. Existing matching tests are green, and
  `test_a_real_duplicate_on_a_shared_link_still_merges` covers the other way.
- Discovery tests green: yes, counts above.
- Merges cleanly into main: yes. origin/main is contained in the branch.

## Known limits

- A listed event that gets a "possible duplicate" partner, and is read again in that run, is hidden
  until a person decides. This rule already existed; more pairs can now reach it. Checked for the
  two-address case.
- A moved time whose old row has left the feed leaves the old listing up at the old time until a
  person acts. Feeds should give ids.
- More pairs go to a person: two sources writing one address in unrelated words, or one source that
  gives one event two ids (for example one id per page).
- Live listings carry no source ids or addresses, so the live writer relies on this earlier check.
  If a person approves both of a queued pair outside the console, the writer can still attach the
  second to the first listing by the shared link. Not tried.
- Minor 5 (agreement end date) and minor 6 (a week's move joined into a series) are not fixed: each
  needs more than a line or two.
- A default lint run shows 18 new style notes (`dict()` calls) in the new test table.

## Left

- A fresh review of this fix before any partner source is switched on.
