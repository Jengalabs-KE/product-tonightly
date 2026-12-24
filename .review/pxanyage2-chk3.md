# pxanyage2-chk3: third and last check of the age-rating branch

Round: 3
Blockers: 0
Majors: 0
Minors: 5, of which 2 are new with this fix
Tests: pass (2 advisory tests fail, and the same 2 fail on `origin/main`)

Checked: `claude/pxanyage2-fix2-p63m3t` at `bdeff8d09`, merged with `origin/main` at `b474be546`. The merge is `d57a10323` on `claude/product-tonightly-review-e4wius`.
Checker: a fresh session that built neither the branch nor its fixes.

**Verdict: land it.** Both majors and the five failing tests are closed. Fix minor 1 soon after: "we have no dinner plans" now finds nothing.

## The merge

No clash. `origin/main` was already fully inside the fix branch.

## The questions asked

| Question | Answer |
| --- | --- |
| Major 1: do "no bars" and the like leave bars out? | **Yes**, for members, with a time and without, and for guests on a plan link |
| Major 2: do supper clubs come through from the web? | **Yes**, and so does every other name the second check gave. Nightclubs and bars nobody asked for are still dropped |
| The five failing tests? | **All pass**: the four agents tests, and the ranking rights list |
| Does plain asking still find? | **Yes**: bars, pubs, beers, clubs, nightclub, lounges, a night out, dinner |

## Tried on a test database

Tilly on her written rules, no model. Made-up places in Karen, five of each kind and two more for food. Bars / clubs / food shown. A time, no time and a guest on a plan link gave the same, unless said.

| Asked | Before this fix | Now |
| --- | --- | --- |
| "dinner, no bars" | 5 / 0 / 0 | **0 / 0 / 5** |
| "restaurants not bars" | 5 / 0 / 0 | **0 / 0 / 5** |
| "no bars please" | 5 / 0 / 0 | **0 / 0 / 5** |
| "anything but clubs", "not a club" | 0 / 5 / 0 | **0 / 0 / 5** |
| "no bars or clubs" | bars and clubs | **0 / 0 / 5** |
| "bars, no clubs" | bars and clubs | **5 / 0 / 0** |
| "clubs, no bars" | bars and clubs | **0 / 5 / 0** |
| "bars", "pubs", "a bar", "beers" | 5 / 0 / 0 | 5 / 0 / 0 |
| "clubs", "nightclub", "lounges", "a night out" | 0 / 5 / 0 | 0 / 5 / 0 |
| "dinner" | 0 / 0 / 5 | 0 / 0 / 5 |
| "somewhere nice" | 0 / 0 / 5 (a guest is asked to say more) | the same |

I also read about 200 more phrases through the rules alone. The misses are the minors below.

## Minors

The brief says small wording cases are minors, so these are. Minor 1 is the one to fix first.

1. **"No dinner plans" finds nothing. New with this fix.** "We have no dinner plans", "no dinner plans, any ideas" and "we have no restaurant booked" gave 5 food places before and give none now. "No food allergies, somewhere nice" does the same, but "dinner, no food allergies" is fine. "No dinner yet" and "no lunch booked yet" are read the same way.
   - It happens with the model on too. `withExploreWords` (`services/agents/src/finder/rules.ts:449`) puts the refusal back after the model has read the question rightly. I ran that step alone, not a live model.
   - The person sees "nothing found" and must ask again. No bar or club is shown.
   - Fix: a refused food or event word followed by "plans", "reservation", "booked", "yet", "ideas" or "allergies" refuses nothing. Add a test for each.
2. **Some ways of refusing still give bars.** "Not looking for a bar", "don't suggest any bars" and "no expensive bars" gave 5 bars, as before this fix. By the rules alone, so do "not interested in bars", "don't show me bars", "don't take me to a bar", "zero bars", "leave out bars" and "bars not wanted".
   - Guests on a plan link always get this. Members get it when the model is off or fails; otherwise these go to the model.
   - "Bars are out" is worse: the rules are sure of it, so the model is not asked.
   - Fix: add looking, interested, suggest, show, take me, cheap, expensive and fancy to the small words allowed after a "no".
3. **"Never been to a club, find one" now gives food. New with this fix.** Before, it gave clubs. "Is there no bar?" is read the same way.
4. "Bars with nyama choma" still finds 2 restaurants and no bar. Same on `origin/main`: minor 1 of the second check.
5. The other minors of the second check are open, but for its minor 2 (the rights list), which is fixed.

## Tests

All on the merge.

| What | Result |
| --- | --- |
| API, whole, on a database (4 parts) | `620 passed (620)`, `521 passed, 5 expected fail (526)`, `710 passed, 4 expected fail (714)`, `586 passed (586)` |
| API ask, database | `179 passed (179)` |
| API advisory, database | **`2 failed, 37 passed (39)`**; on main: `2 failed, 37 passed (39)`, the same 2 |
| API takes, seen, editorial, whatsapp, freshness, consents | `154`, `20`, `6`, `108`, `20`, `31 passed` |
| agents, whole | `2885 passed (2885)` |
| ranking, unit and database | `380 passed (380)`, `140 passed (140)` |
| ranking, SQL checks | `total 299 checks, 0 failed, 0 files with problems` |
| database rules, whole | 75 files, 5846 checks ok, 0 not ok. One file hit a deadlock while two ran at once; alone it passed, 21 ok |
| importers, whole, with database tests | `1166 passed` |
| notify, unit and database | `292 passed (292)`, `126 passed (126)` |
| core, contracts, tokens | `6`, `378`, `22 passed` |
| store text and store age | `82 passed (82)` |
| web, whole | `2836 passed (2836)` |
| phone, whole | `2480 passed, 2 skipped (2482)` |
| ui-web, ui-native | `1405 passed (1405)`, `1366 passed (1366)` |
| type checks | clean: every app, package and service that has one |
| lint | clean: ranking, and the agents and ask folders this fix changed |

The two advisory tests that fail, both in "Let Tilly pick", fail the same way on `origin/main`. This branch did not cause them.

## Limits

- Tilly was tried on her written rules only. There was no model key.
- The real place data was not looked at.
- The web first-screen check was not run again. This fix changed no web file, and the second check passed it.
