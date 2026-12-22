# pf18-rev hand-over

Status: finished

Model: opus. Effort: high.

## What changed

Report only, no code. `.review/pf18-r1.md` is new: round 1 of the takedown drill review.

Result: 0 blockers, 4 majors, 6 minors. **Not ready to land.**

1. The discovery run wipes a different event or venue for good when it only partly looks like a removed one. This is new on the branch.
2. A removed venue seen again with no map point still becomes a candidate.
3. Settled by the founder, now a minor: events at a removed venue keep its name, with a small tag to inform people. The tag is not built.
4. Other people's Takes about a removed place are still public at `GET /takes/:id` and `GET /users/:id/takes`.
5. Listings removed before the migration keep their leftover copies, and the page cache refills after a removal.

## Founder said

Asked: "Does removing a venue also take its name off other people's events there?"

> Keep it on events

Then, on the same point:

> but it can have atag or somrething to inform

## Tests

On a local merge with main at 71d9a0ed:

    database tests:      files: 63 failed files: 0 ok lines: 5335 not ok: 0
    infra/jobs/drill:    159 passed
    discovery:           1629 passed, 1 skipped
    api (4 parts):       Test Files 121 passed; Tests 1368 passed, 10 expected fail
    web:                 Test Files 96 passed (96); Tests 1705 passed (1705)
    phone:               Test Files 104 passed (104); Tests 1703 passed | 2 skipped (1705)

First runs of discovery, web, phone and API had failures from my set-up (a package not installed, workspace packages not built). They passed once that was fixed. The counts above are the clean runs.

## Done when

- Read the brief, `.handover/pf18.md` and row PF18: done.
- Review on a local merge, not pushed: done.
- Migration, rights, replaced functions, applying on data and after `20261222160000`: done, tested.
- What still shows or returns: done, tested on the API and the discovery writer. Web and phone by reading and by their tests.
- Discovery over-blocking: done, tested on the branch and on main.
- Staging SQL on a wrong database: done, tested on a throwaway database.
- Tests run: done.
- `.review/pf18-r1.md` written: done.

## Known limits

- The drill ran from a local Python environment, not in the importer image. The warehouse step was not run.
- Lint and the phone typecheck were not run.
- Nothing was checked on staging or on a real phone.

## What is left

1. Fix the 4 majors (findings 1, 2, 4 and 5), then a second review.
2. Build the tag for events at a removed venue (web, phone, API and discovery; see finding 3). The words still need the founder's yes; suggested: "Venue not listed on Plansy".
3. Write the founder's rule for finding 3 in the two runbooks and in `DECISIONS.md`. Not done here: this session reports only.
4. pl2-pu2 row: its table `private.source_switched_off_places` is missing from the drill's registry. Whoever lands second must add it.
