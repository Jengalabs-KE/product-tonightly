Round: 1 (check of a merge)
Findings: 7 (3 new, 4 known from the part's own last check)
Blockers: 0
Majors: 0
Minors: 7
Tests: fail (one old evening test in the plans; it fails the same on main at the same hour. One old test in `tests/` also fails the same on main. Everything else passes.)
Verdict: ready to land. Nothing from either side was lost.

# pxclosed-main: is the closed-places work safe on main?

Checked: `pxclosed-main-merge-68bbuy` at `19da99950`, merged on this machine with `origin/main`. The merge was not pushed.

Main moved during the check. I tested both:

- **Main at `40d5c1d1a`:** the branch sits right on top of it, so the merge is the branch itself. All API, engine, contract and agent tests ran here.
- **Main at `1a34c5bd4`** (two newer landings, web files only): it merges with no conflict. All web tests, web types and the first-screen check ran again here. The API, packages and services are the same files in both.

"Shown" means I made it happen with made-up data on a local database. "Read" means code only.

## Was anything lost?

| Side | Answer | How I know |
|---|---|---|
| Main | **No.** | No file is deleted. I read every line the branch takes out of the code: each one is replaced on purpose. The 17 changed plan page snapshots differ only in generated field ids, against both mains. None is gone, 3 are new. |
| The closed-places part | **Only the day-alone rule**, as the hand-over says. | I compared its two commits with the two replayed ones, line by line. The other differences are main's own newer lines around them, and one README line where main's words were kept. |

The two files that both the branch and the newest main change (`IDecideHome.tsx` and the plan snapshots) keep both sides.

## Where behaviour changed beyond keeping both

1. **An event page with a day and no time: keeping main's rule is right.**
   - Main chose this rule on purpose, twice: when it learned to read a day alone (`ce05c6e89`), and again as the fix made when pf20 landed (`.review/pf20-lastchk.md`, minor 1).
   - Main does not change here. The day is still read as the start.
   - The rest of the part's rule is in: a start the page does not back up is kept as words for the curator. With main's old code put back, the two new tests for it fail, so they do guard it.
   - The known cost stays on main: such a day is stored as 3am in Nairobi. It needs its own small task.

2. **A guest who takes back typed words on a called-off vote plan gets the called-off card.**
   - The hand-over had only read this. Shown: the card has no places, counts, organiser or other names, only the guest's own first name.
   - It is harmless, and hard to reach: a vote plan does not take typed words.

3. **"Nothing else changed":** I found nothing else. Also shown:
   - A called-off plan's album is still "link gone".
   - Someone the organiser removed reads only "This plan was called off."
   - When every place is closed as the vote ends, the plan does not lock on one, the worker reports no error, and guests still read "Closed at the plan's time".

## Findings

### New

1. [minor, for the landing] **`STATUS.md` has no entry for this work, and the open minors are not in `docs/OPEN-ITEMS.md`.** Add both in the landing commit.

2. [minor] **`/me` has 0.1 KB left.** It is 299.9 KB of 300. Main is 299.8 KB, so this work adds 0.1 KB. The next change to that page is likely to fail the check.

3. [minor, already on main, read] **The phone says "Every place was turned down" when the places are only closed.** `apps/mobile/src/features/plan/ui/Flow.tsx:65-68`
   - It also offers "Pick one myself", which the server then refuses.
   - This work makes it a little better: the refusal now says the place is closed.
   - Smallest fix: say "No place on the list can win" when nothing was turned down.

### Known, still open (`.review/pxclosed-c2.md`)

4. [minor] On a full open vote, "start a new plan" can be untrue.
5. [minor] A start that is not on the page at all is noted "as written".
6. [minor] On "I decide", a place closed for good is described as a matter of hours.
7. [minor] An event on at another time is called "closed at the plan's time".

## Tests

Fresh local databases with all 143 migrations. The API ran in four parts, each on its own database.

```
huddle-engine     Test Files  20 passed (20)               Tests  273 passed (273)
contracts         Test Files  26 passed (26)               Tests  357 passed (357)
agents            Test Files  51 passed (51)               Tests  2378 passed (2378)
API, part 1 of 4  Test Files  37 passed (37)               Tests  504 passed | 1 expected fail (505)
API, part 2 of 4  Test Files  37 passed (37)               Tests  402 passed | 5 expected fail (407)
API, part 3 of 4  Test Files  1 failed | 35 passed (36)    Tests  1 failed | 493 passed | 4 expected fail (498)
API, part 4 of 4  Test Files  36 passed (36)               Tests  501 passed (501)
web, newest main  Test Files  160 passed (160)             Tests  2511 passed (2511)
web first screens 63 measured, 0 over 300.0 KB; biggest /me at 299.9 KB
phone, plan part  Test Files  12 passed (12)               Tests  165 passed | 2 skipped (167)
tests/            Test Files  1 failed | 25 passed (26)    Tests  1 failed | 393 passed | 4 expected fail | 48 todo (446)
```

Every API module with its own settings:

```
whatsapp   82 passed (82)      whatsapp offline  20 passed | 9 skipped (29)
takes      143 passed (143)    ask               118 passed (118)
seen       20 passed (20)      freshness         20 passed (20)
advisory   39 passed (39)      consents          31 passed (31)
editorial  6 passed (6)
```

- Types: clean for huddle-engine, contracts, agents, API, web and phone.
- Lint: clean on the changed files of each changed package.

### What failed, and main

- **`plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off".**
  - I ran the file on the merge and on main at the same minute, just after 9pm in Nairobi. Both gave 1 failed, 32 passed, with the same error.
  - The builder saw 10 fail earlier in the evening. The other nine pass at this hour, on both.
  - In an earlier run on main a second test failed once ("voting is asked to close at the start"), and did not fail again.
- **`tests/unit/visible-name.test.ts`:** the same 1 failure on main.
- **`pf27fix.test.tsx`, "a refused refresh": old, unsteady, and now fixed on main.** Before the newest main it failed once in the full run and once in three runs alone. On main it also failed once in three runs alone. With the newest main it passed 3 of 3 alone, and in the full run.

## Not checked

- The browser journeys, the database's own SQL tests (no migration changed), and packages this work does not touch.
- No page was looked at by eye.
- The 9 skipped WhatsApp offline tests need a separate scratch server.
