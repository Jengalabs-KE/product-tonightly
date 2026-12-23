Round: 2 (check of the first fix)
Findings: 4 (2 new, 2 left open from round 1)
Blockers: 0
Majors: 0
Minors: 4
Tests: pass for everything this change touches (4 other tests fail for reasons that are not this change, listed below)
Verdict: both majors are closed for a true reason. Nothing that worked is broken. Ready to land after pf20.

# pxclosed, round 2: are the two majors closed?

Checked by a session that did not write it. Branch `pxclosed-fix1-wuktx5` at `9ca2246cc`, as it is, against its start `6d7b31978`. Main was not merged.

"Shown" means I made it happen with made-up data on a local database. "Read" means code only.

## The two majors

1. **An event with a date but no time lost its date: closed.** `services/agents/src/finder/extract.ts:90-94`
   - The code changed, not only the test. A start the page does not back up is now moved to `startAsWritten`. Before, it was deleted.
   - Shown, from the page text to the curator's queue: "5 March 2027" with no time gives no `starts_at`, and the note "start as written: 2027-03-05. Check the day and the month". A start with a date and a time that are on the page is still stored as a start.
   - Main's test was changed for a date alone, as round 1 asked. That is right: a date alone would be read as 3am in Nairobi.
   - With the old code put back, the new test fails.

2. **The new words for a plan with no place broke a test: closed.** `apps/api/test/contract/plans-alone.test.ts:246`
   - Only the test changed, as round 1 asked, because the words were already good. It now checks the whole sentence, so it is stricter than before. It then adds a place and locks the plan, as before.

## Round 1's minors

| Point | State |
|---|---|
| 3, "just say you're in" on a closed place | Closed. Shown for closed and for part closed. A person's own missing 18+ answer is still said first. |
| 4, hidden votes and the co-organiser | Closed. Shown: they read "can't win yet", the organiser still reads "got Passes and nobody in". |
| 6, a full list nobody can take a place off | Closed for Simple plans. Not right for the open vote: see new minor 1. |
| 8, documents left behind | The two notes are right now. The old hand-over still points to `.review/pf20-c2.md`, which is not on the branch. Harmless. |
| 5 and 7 | Not done. The fix's hand-over says so. |

The three new tests for points 3, 4 and 6 fail with the old code and pass with the new.

## Findings

1. [minor, new] `apps/api/src/modules/plans/loop.ts:461-466`. **On a full open vote, "The list is full: start a new plan" can be untrue.**
   - Shown: six closed places, three from Tilly and three from guests. The organiser is told to start a new plan. Adding an open place through the API then worked: one of Tilly's places made room, and the plan locked.
   - Why: in the open vote a new place takes the room of one of Tilly's picks that nobody said In to (`plans/list.ts`, `chooseSwap`). The comment "a list of Tilly's and guests' places stays full" is wrong there.
   - It is minor because it is rare, and the old words were wrong too. Read: the organiser's own "Pitch a spot" button on the web is off when the list is full, so today it takes a friend who has not suggested a place yet.
   - Smallest fix: when the plan is an open vote and one of Tilly's picks has no In, say that a friend can still suggest a place.

2. [minor, new] `services/agents/src/finder/extract.ts:90-94` with `apps/api/src/modules/ask/catalog.ts:720`. **A start that is not on the page at all is noted "as written".**
   - Shown: the page has no date, the model answers 5 March 2027 at 19:00, and the curator reads "start as written: 2027-03-05T19:00:00+03:00". Nobody wrote that.
   - The curator is told to check it, and it is never used as a time or shown to people. The fix's hand-over names this limit.
   - Smallest fix: other words for this case, such as "start not found on the page".

3. [minor, open from round 1, point 5] A place closed for good is still described as a matter of hours on "I decide".

4. [minor, open from round 1, point 7] An event on at another time is still called "closed at the plan's time".

## Tests

On the branch as it is, with a fresh database for each part (141 migrations, the project's own local database).

```
agents            Test Files  49 passed (49)      Tests  2222 passed (2222)
API, part 1 of 3  Test Files  47 passed (47)      Tests  552 passed | 1 expected fail (553)
API, part 2 of 3  Test Files  47 passed (47)      Tests  571 passed | 9 expected fail (580)
API, part 3 of 3  Test Files  46 passed (46)      Tests  641 passed (641)
web, all          Test Files  150 passed (150)    Tests  2291 passed (2291)
web first screens First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.1 KB.
tests/            Test Files  1 failed | 25 passed (26)   Tests  1 failed | 393 passed | 4 expected fail | 48 todo (446)
```

API tests kept beside their modules, outside the package's own test command:

```
takes 143 passed (143)       ask 1 failed | 117 passed (118)     whatsapp 2 failed | 71 passed (73)
advisory 39 passed (39)      consents 31 passed (31)             whatsapp offline 20 passed | 9 skipped (29)
freshness 20 passed (20)     seen 20 passed (20)                 editorial 6 passed (6)
```

- Types: clean for agents, API and web. Lint: clean for agents, the four changed API files and `linkPlans.ts`.

**The four failures are not from this change:**

- `tests/unit/visible-name.test.ts`: round 1 saw it fail on main too. The fix changes no code in `tests/`.
- `ask/test/level1.test.ts` (free hosts at their limit): it fails the same way with the fix's code taken out.
- `whatsapp/test/webhook.test.ts` (each event stored once): it counts every waiting job in the database, so jobs from other test files break it. Alone on a fresh database it passed twice (7 of 7).
- `whatsapp/test/order-and-crash.test.ts` (spend counted once): it fails in some full runs, also with the fix's code taken out. Alone on a fresh database it passes (15 of 15).

One web test, `pf27fix.test.tsx` (a refused refresh), failed once while three API runs shared the machine. It passed alone (49 of 49) and in the full web run above. The builder of pxclosed saw a one-off failure in that file too.

## Before landing

- Main is now at `01bb0f4c5`. Git finds no conflict with it. One of main's new changes (pxstale, plans that decide themselves at the deadline) is in the same plan code. I did not run the two together, because the task said not to merge main. Run the API plan tests after the merge.
- Round 1's note about `pf20m-fix1-bv3x4v` still stands: it also merged main into pf20, and the two conflict.
- Not run: the phone, other packages, the browser journeys, the database's own SQL tests (no migration changed). I did not look at any page by eye.
