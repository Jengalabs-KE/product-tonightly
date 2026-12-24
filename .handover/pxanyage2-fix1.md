# pxanyage2-fix1: the four majors of the age-rating check

Status: finished
Ran as: the model the brief set for this build-plus session, effort medium. No helpers.
Branch: `claude/pxanyage2-fix1-525s0m`, from `origin/claude/pxanyage2-chk-x3q7xi`. `origin/main` was already fully inside it, at the start and at the end, so there was nothing to merge.

## The choice for Nilay

In Apple's form, how often does alcohol show in the app?

| Answer | Rating | Honest when |
| --- | --- | --- |
| **Frequent** | 18+ | Bars, clubs and drinks are seen as a main part of the app. Nothing has to change. |
| **Infrequent** | 13+ | The look through the real build shows that a person who does not ask for bars seldom meets alcohol. |

Until he chooses, the file says to answer Frequent. A third way is to take bars out of the app. Full text: "The choice for Nilay" in `docs/product/27-store-age-rating.md`.

## What changed

1. **Tilly knows the plain words** (`services/agents/src/finder/rules.ts`): bars, pubs, beers, clubs, nightclub, lounge, whisky, gin, shisha, brewery, dancing, DJ, nights out. "Juice bar", "book club" and "airport lounge" do not count.
2. **No bars or clubs unasked, with a time or without** (`finder/router.ts`, `apps/api/src/modules/ask/catalog.ts`). One rule for both paths, for events and for what she finds on the web. A plan for drinks or a night out still counts as asking.
3. **Website lists** (`apps/api/src/modules/places/discovery.ts`): a tag counts as asking only when it names a night out. So "Date nights", "Big groups" and "Sunday brunch" show no bars or clubs. "Rooftops" and "Live music" still can. The same tags on the phone follow the same rule.
4. **Store answers** (`docs/product/27-store-age-rating.md`, `docs/store/listing.md`, `docs/store/STORE-READINESS.md`): both alcohol answers, Apple's AI rule, the PEGI 16 or 18 warning and the old "16+ or 18+" warning are in. The guess about Kenya is out.
   - **Casinos and strip clubs are kept out in code.** The importers skip them. The database never lists or shows one, whoever adds it, and hides events at one.
   - **Betting and lottery shops are kept out too.** That was my call: "Gambling: none" would not be true otherwise.

**Database step:** `20261224080000_pxanyage2_01_kept_out.sql`. It hides any such place already in the data. It deletes nothing. Run the database first, then API and notices. The web and phone need no change of their own.

## Each test failed first

| Major | Before the fix | After |
| --- | --- | --- |
| 1, the words | `34 failed, 10 passed (44)` | `44 passed (44)` |
| 1 and 2, asking Tilly on a database | `10 failed, 5 passed (15)` | `15 passed (15)` |
| 2, web finds | `2 failed (2)` | `2 passed (2)` |
| 3 and 4, website lists and kept-out places | `13 failed, 12 passed (25)` | `25 passed (25)` |
| 4, importers | 6 failed | all pass, in the 176 below |
| 4, the store file | `6 failed, 76 passed (82)` | `82 passed (82)` |

For the web finds, the fix was written first; I took it out, saw the test fail, and put it back.

## Tests run

Only the changed files and those beside them, as the brief says. Not the full suite.

| What | Result |
| --- | --- |
| agents: finder, rules, live finds and neighbours | `454 passed (454)` |
| API ask, database | `161 passed (161)` |
| API contract, database: 14 files on lists, search, feeds, kept-out, takedown, under 18 | `142 passed (142)` |
| ranking, unit | `380 passed (380)` |
| ranking, database: 6 files | `60 passed (60)` |
| core | `6 passed (6)` |
| importers, with their database tests, before the last tidy | `214 passed` |
| importers again after it, changed files | `176 passed` |
| importers' neighbours: activities, categorise, refresh, dedupe, Overture | `330 passed` |
| database rules: 47 files that touch places or events | `4941 ok, 1 not ok`; the one was a list of allowed functions, now updated: `1929 ok, 0 not ok` for that file |
| notices: nightlife rule and templates | `35 passed (35)` |
| web: listing pages, collections, places, Ask | `87 passed (87)` |
| phone: Explore feeds, sign-up, Today | `37 passed (37)` |
| store text and store age | `82 passed (82)` |
| type checks | clean: core, ranking, agents, API, web, phone, notices |
| lint on changed files | clean |
| web first-screen check | `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/... at 298.4 KB` |

## Done when

- Start from the checked branch, merge main: **done**, main was already in.
- All four majors fixed, each with a test that failed first: **done**, table above.
- Casinos and strip clubs kept out at import and at read, tested: **done**.
- Both answers and the choice written for the owner: **done**.
- Tests and database tests of changed packages, type checks, first-screen check: **done**, for the changed files and those beside them.
- This hand-over: **done**.

## Known limits

- **Kept out by kind, not by name.** A casino filed as a plain bar gets in. Search for "casino", "betting" and "strip club" before each store release.
- I did not look at the real data, so I do not know if it holds any casino or strip club today.
- A place hidden by mistake: put its kind right, then list it again in the console.
- A hotel with a casino inside stays, as a hotel. Race tracks stay.
- Tilly was tested on her written rules and recorded model replies, not on a live model.
- An activity at a bar can still be her answer when someone asks for that activity, such as axe throwing.
- Lists our team makes can hold a bar. Nothing in code stops that.
- The two failures in `advisory/test/tilly.test.ts` that the check found on main are not from this work. I did not run or fix them.
- The 12 minors of the check are not touched.

## What is left

1. Nilay chooses Frequent or Infrequent, then fills in both forms.
2. The orchestrator lands this branch with its database step.
