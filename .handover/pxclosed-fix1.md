# pxclosed-fix1: the two majors from the first review of pxclosed

Status: finished
Branch: `claude/pxclosed-fix1-wuktx5`, from `claude/pf20-merge-main-b9ycot` (`6d7b31978`). Main was not merged again.
Model and effort: sonnet, medium
Review: `.review/pxclosed-r1.md`, copied from `claude/pxclosed-rev-4ns865`.

## What changed

**Major 1: an event with a date and no time lost its date** (`services/agents/src/finder/extract.ts`)

- A start that the page does not back up is now kept as words for the curator (`startAsWritten`), not deleted. It is still not used as a time.
- Main's test `start-year-first` changed, as the review asked. `2027-03-05` alone is no longer read as a start, because it would mean midnight UTC (3am in Nairobi). The test now checks that there is no start and that the date is kept as words. A start with a date and time is still read.

**Major 2: a test expected the old words** (`plans-alone.test.ts`)

- It now expects the exact new sentence: "There is no place on the list yet. Add one, then lock it."

**Small review points fixed**

- 3: a "just say you're in" plan on a closed place now says it is closed.
- 4: with votes hidden, anyone but the organiser is told "can't win yet", not how a place did. This also covers "was turned down".
- 6: a full list where no member added a place now says to start a new plan.
- 8: the two stale notes in `tests/journey/README.md` and `linkPlans.ts`.
- Three new tests in `plans-closed-place.test.ts`, for points 3, 4 and 6.

## Tests run

All tests of each package changed, as the task asked. The API ran in three parts, each on a fresh local database (141 migrations).

```
services/agents   Test Files  49 passed (49)     Tests  2222 passed (2222)
API, part 1 of 3  Test Files  47 passed (47)     Tests  552 passed | 1 expected fail (553)
API, part 2 of 3  Test Files  47 passed (47)     Tests  571 passed | 9 expected fail (580)
API, part 3 of 3  Test Files  46 passed (46)     Tests  641 passed (641)
web               Test Files  150 passed (150)   Tests  2291 passed (2291)
```

- Types: clean for agents, API and web. Lint: clean for agents, the changed API files and `linkPlans.ts`.
- Not run: other packages, `tests/`, the API tests kept beside their modules, the browser journeys, the database's own SQL tests (no migration changed), page weight.

## Done when

- Both majors fixed: done.
- The two failing tests pass: done. `start-year-first` has a new expectation for a date alone (above). `plans-alone` is stricter than before (the whole sentence).
- Minors only if small: 3, 4, 6 and 8 done. 5 and 7 left.
- All tests of each changed package: done (above).

## Known limits

- A start the page does not back up may be one the model made up. It reaches the curator as words, which the curator must check.
- A year-first start written with a space ("2027-03-05 19:00") is kept as words, not read as a time. It was deleted before this fix.

## Left

- Review point 5: a place closed for good is still described by its hours on "I decide". It needs a third value in the contract, web and phone.
- Review point 7: an event on at another time is still called "closed at the plan's time".
- A vote plan can still lock on a place marked closed for good (the review's note).
- The review asked for a check of the two major changes. That has not happened yet.
- Landing: this lands only after pf20 is on main. Main has moved since the merge (at least pxsplit, pxnightm and pxstale). `pf20m-fix1-bv3x4v` also merged main into pf20; the review found conflicts in 14 files between the two.
