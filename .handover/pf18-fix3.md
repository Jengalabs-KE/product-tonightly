# pf18-fix3: takedown drill, third fix

Status: finished

Model: opus. Effort: medium.

Base: `claude/pf18-fix2-venue-migration-fq1g30` with `origin/main` merged. The round 3 check is copied to `.review/pf18-c2.md`.

## What changed

1. **[major] Every waiting question is warned.** A database trigger on `candidates` adds the note "may be a removed listing: check before publishing" when one is saved, whoever saves it: a submission, the finder, an importer or discovery. When a listing is removed, the questions that already wait get the note too. Nothing is deleted or closed for this. The one-time pass in the migration does the same for listings removed earlier.
   - Same name means without case, accents, spaces and punctuation.
   - Time for an event: within 12 hours, wider than "the same time", because another start the same night may be the same event. A start with no time zone or only a date: within a day. A start nobody can read: the name is enough.
2. **[minor] The red box** shows only the two takedown notes. Other reasons are plain text below it.
3. **[minor] Finding 3, fixed:** the same note is added when an open request hides the listing. A place or event that staff hid with no request gets no note.
4. **[minor] Finding 4, fixed:** a find that matches only a place staff hid is a question for a curator, not a new listing.
5. **[minor] Finding 5, fixed:** the full name of a removed place, up to 500 m away, is a question for a curator.

The migration `20261222180000` was edited in place. Its number is unique. The runbook is updated.

## Tests run

Made-up data, on throwaway local databases.

    database tests (all files):       Files=66, Tests=5424, Result: PASS
    drill, official script:           161 passed in 5.64s
    discovery with Postgres, 5 files: 167 passed in 35.24s
    api, 4 files near the change:     Test Files 4 passed (4); Tests 69 passed (69)
    console, unit:                    Test Files 11 passed (11); Tests 100 passed (100)
    typecheck api, console:           clean
    lint of the changed console and API files: clean

- New tests: `supabase/tests/pf18_removed_listing_questions_test.sql`; two in `apps/api/test/submissions/removed-match.test.ts`, which run the real submission and finder code before and after a removal; the 500 m and staff-hid cases in discovery; the red box in the console.
- Speed, with 20,000 places (6,000 of them removed or hidden), 10,000 events and 2,000 questions: about 0.1 ms for each saved question, 60 ms for one removal.
- The drill image was built from the repository's Dockerfile with this machine's certificate added. That change is not in the repository.
- The two discovery files show 8 lint warnings, the same number as before this change.
- Not run: the other discovery, API, web and phone tests, the console in a browser, the console's database tests, the warehouse step, staging.

## Done when

- Note on a saved candidate and at a removal, not deleted: done.
- Tests for a submission and a finder item, before and after: done.
- Red box only for takedown notes: done.
- Findings 3 to 5: all three fixed.
- Migration number unique: yes.
- Tests named in the brief: run, all pass.

## Known limits

- A person's place submission that was already matched to the live place is still closed when the place is removed. This is the older rule (ps2013) and its own test. It was not changed.
- Another spelling of the name gets no warning. Nor does an event at a removed venue when a person or the finder sends it.
- A question saved in the same instant as the removal can miss the note until it is next saved.
- The note stays when a request is rejected and the listing is shown again.
- A chain with one removed branch: questions about its other branches with the very same name carry the note too.
- Findings 4 and 5 send more finds to curators. How many is not measured. A copy that was merged away counts as hidden, so a find that matches only that copy is asked about.
- The new layout of the box has not been seen in a browser.
- The limits in `.handover/pf18-fix2.md` that are not named here still stand.

## What is left

1. The last check of this branch.
2. Open for Nilay, from before: how long a held save may stay on a phone, and `venue_changes.evidence`.

## Line for STATUS.md

PF18 takedown drill: fix round 3 done. Every waiting question about a possibly removed listing now warns the curator, wherever it came from. Next: the last check.
