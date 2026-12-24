# pxanyage2-chk: check of the "going out in general" age-rating branch

Round: 1
Blockers: 0
Majors: 4
Minors: 12
Tests: fail (2 tests, which fail the same way on `origin/main` without this branch; no failure left that comes from this branch)

Checked: `claude/app-store-compliance-147aw3` at `54c93140d`, merged with `origin/main` at `1c6f4ed8b` (stack-g), then with `b474be546` (stack-h), which landed during the check.
The merge is on this branch at `a32a25b40`.
Checker: a fresh session that did not build the branch.

**Verdict: fix needed before the store form is filled in.** The first screens are right. Asking Tilly is not: she misses bars when asked in plain words, and offers them when not asked. The store answers rest on that, and leave some things out.

## The merge

| File | Clash | How it was settled |
| --- | --- | --- |
| `STATUS.md` | Both sides added an entry at the top, with stack-g and again with stack-h | Every entry kept, pxanyage2 first |
| `apps/web/app/(consumer)/events/page.tsx` | main changed how the API is called; the branch changed which events are kept | main's call and the branch's filter, as the builder advised |

**Not a clash, but needed to land:** three web snapshots were out of date on the branch itself (`explore-v3-home`, `explore-v3-area-westlands`, `explore-v3-located`). On an untouched checkout of the branch, 3 tests fail. So the hand-over's "web, whole 2738 passed" is not true of its last commit. The only differences were the rooftop and nyama choma drawings, so I refreshed them (`12a900c9e`). It is the only thing I changed besides the merges. Land my merge, or refresh them again.

## The questions asked

| Question | Answer |
| --- | --- |
| Nightlife not on the first screen? | **Yes, it is kept off.** Today, Trending, Explore, search with nothing typed: none. |
| Nightlife not a default suggestion? | **Not everywhere.** Tilly (major 2) and the website's own lists (major 3) still show it. |
| No drinks promotions or drinking in our words and pictures? | **None found.** I read the changed words and looked at the changed drawings. |
| Nobody asked an age? | **Yes.** The branch adds no age question. |
| People who said they are under 18 still protected? | **Yes.** The age code is not touched, and the under-18 tests pass. |
| Store answers true, and never lower by leaving something out? | **Not yet** (major 4). |
| Can a friend still find bars when they ask? | **By search, filters and a night-out plan, yes. By asking Tilly, not always** (major 1). |

## Majors

### 1. Tilly misses bars when asked in plain words. New with this branch.

Tried on a test database with 3 bars, 3 clubs and 3 food places in Westlands, with Tilly on her written rules (no AI model):

| Asked, for tomorrow evening in Westlands | This branch | main |
| --- | --- | --- |
| "bars", "pubs", "clubs", "nightclub" or "beers" | 0 bars, 0 clubs, 3 food | 1 bar, 2 clubs, 2 food |
| "a bar" | 3 bars | not compared |
| "club" | 3 clubs | not compared |

- **Why:** `services/agents/src/finder/rules.ts:486-487` knows "bar", "pub", "beer" and "club", but not "bars", "pubs", "beers", "clubs" or "nightclub". On main that did little harm. Now `apps/api/src/modules/ask/catalog.ts` takes "no kind read" as "did not ask", and searches food and activities only.
- **When it happens:** whenever the model is off, over its limit or failing. With the model on, these words are sent to it; I had no key, so I did not test that. I also do not know which setting the live site uses.
- **Fix:** add the plurals and "nightclub", and a test for each. Also look at lounge, whisky, gin, shisha, brewery, dancing, DJ and "nights out", which are not read either.

### 2. Tilly shows bars and clubs nobody asked for, when no time is given. Same as main, so the branch missed it.

- "somewhere in Westlands" and "date idea in Westlands" each gave 1 bar, 2 clubs and 2 food places.
- **Why:** with no time, Tilly takes an older path (`services/agents/src/finder/router.ts`, `level1`), which has no nightlife rule. Only `findThings` has one.
- "date idea" is always answered by the rules, so the model does not save this one.
- **Fix:** use the same rule on the older path.

### 3. Two of the website's own lists open onto bars and clubs.

- "Date nights" gave 3 bars marked 18+ and 3 food places. "Big groups" gave 3 clubs.
- The home page tile itself shows no bar. The page behind it does.
- **Why:** these are fixed searches in `apps/web/src/consumer/lib/collections.ts:26-29`, used until the team publishes its own lists. They search by tag, and `apps/api/src/modules/places/discovery.ts:124` counts any tag as asking for nightlife.
- The other fixed lists by tag (brunch, live music, rooftops) work the same way. For rooftops and live music a bar may be fair.
- **Fix:** limit "Date nights" and "Big groups" to the first-screen kinds.

### 4. The store answers in `docs/product/27-store-age-rating.md` are not all true or complete.

- **Untrue today:** line 94, "Ask Tilly: bars only if the words or the plan ask" (major 2). Line 98 covers only the lists our team makes, not the fixed ones (major 3). The "Infrequent" alcohol answer rests on both. If the true answer is "Frequent", the file itself says the rating is 18+.
- **Casinos and strip clubs left out:** line 35 says of gambling "Not in the app. If casinos are ever listed, look again." The importer already files casinos as nightlife places (`services/ingest/tonightly_ingest/categories.py:68`, `fsq.py:98`, `osm.py:47`), and strip clubs too (`categories.py:69`, `fsq.py:93`, `osm.py:51`). I found nothing that keeps them out of the app. I did not check whether the real data holds any. Either keep both out in code, or answer for them.
- **Apple's rule on AI left out:** line 37 says only that the age pages have no question on AI. Apple's notice (developer.apple.com/news/?id=ks775ehf) says you "must consider how all app features, including AI assistants and chatbot functionality, impact the frequency of sensitive content appearing within your app". So Tilly's answers count towards "Infrequent" or "Frequent".
- **An old warning removed:** `docs/store/listing.md` used to say the rating "will likely be 16+ or 18+ because of frequent alcohol references". Nothing now tells Nilay that this is still a real chance.
- **PEGI 12 may be out of reach:** pegi.info says games marked for drugs, a mark that covers alcohol and tobacco, "are always PEGI 16 or PEGI 18". That page is about games, so it is a warning and not proof.
- "Kenya included" (line 68) is a guess. Google's pages, as read, do not name Kenya.

## Minors

1. Juice bars, bubble tea and other alcohol-free drink places are filed as "drinks", so they are hidden like bars.
2. Comedy clubs and music venues are filed as nightlife, so they are hidden as places too.
3. The offer filter also drops harmless offers: "Burger, fries and a drink, KSh 900" and "Free fresh drink for kids".
4. Events are judged by kind and tags, not by title. "Gin tasting" filed under food, or a "Beer festival" filed under events, can still show on a first screen.
5. A hotel bar or sports bar filed under another kind is not seen as a bar.
6. Search with a night-out plan and nothing typed leaves bars out. I found no screen that does this.
7. A person who picks the Rooftops or Late nights taste still gets no bars in "For you". The comment in `taste.ts` suggests they would.
8. On the phone, Drinks and Night out sit behind "More occasions" (the builder says so too).
9. The store name "Plansy: Plan Your Night Out" pulls against "going out in general". It is left for Nilay.
10. `/plans/{id}` on the web is close to its 300 KB limit.
11. Of stack-h's 12 made-up venues for the friends' test, 5 are bars or lounges. With this branch, friends see those 5 only when they ask for them. This follows from the rule, but the testers should be told.
12. `scripts/db-start.sh` fails on a new machine because a Docker network is missing. Not from this branch.

## What held

- Typing "bars", "clubs", "bar", "drinks" or "westlands" finds the same number of bars and clubs as main. So do the drinks and nightlife filters, and searching for a place by name.
- Ideas inside a night-out plan still include a bar and a club.
- Search with nothing asked: 0 bars and 0 clubs, where main gave 3 and 3.
- Feeds, Today, Trending, plan ideas and "Let Tilly pick" have the rule in code, with tests.
- Google's and Apple's own pages support what the file quotes on false answers, and on ages 13 to 17. Apple's two age pages could only be read through a tool that shortened them, so check them against the real form.

## Tests

The computer was overloaded for part of the check, and some tests ran out of time. Every one of those was run again with a longer limit, and passed.

**On the merge with stack-h (`a32a25b40`):**

| What | Result |
| --- | --- |
| API advisory, database | **`2 failed, 37 passed (39)`**. Same 2 on main; 39 passed on the branch alone |
| API ask, database | `146 passed (146)` |
| API Today, picks, plan ideas | `46 passed (46)` |
| contracts | `378 passed (378)` |
| notify templates | `33 passed (33)` |
| agents, booking | `1261 passed (1261)` |
| web: Explore, Today, booking terms | `259 passed (259)` |
| phone: Tonight | `101 passed (101)` |
| phone: sign-up answers, album, screens, made-up label | `50 passed (50)` |
| phone: Explore screens | `1 failed, 61 passed` once, on timing; then `62 passed (62)` twice |
| type checks | clean: contracts, notify, agents, API, web, phone |
| web first-screen check | `First screens: 67 measured, 0 over 300.0 KB`; biggest `/plans/…` at 298.4 KB |

The 2 advisory failures are in `apps/api/src/modules/advisory/test/tilly.test.ts` ("Let Tilly pick"). stack-g's new pause check (`apps/api/src/lib/agent-pause.ts:28`) reads a setting that this test never gives it. main needs a small fix to the test.

**On the merge with stack-g, before stack-h landed (not run again after it):**

| What | Result |
| --- | --- |
| ranking, unit | `379 passed` |
| ranking, database | `5 failed, 135 passed` under load; the files that failed, again: `35 passed` |
| agents, whole | `4 failed, 2702 passed`, all out of time; those files again: passed |
| notify, unit | 291 passed, 1 out of time; again: passed |
| notify, database | `126 passed` |
| API contract tests | `105 passed` and `186 passed` |
| API takes, whatsapp, consents, freshness, seen, editorial | `154`, `101`, `31`, `20`, `20`, `6 passed` |
| tokens, ui-native, ui-web | `22`, `1366`, `1405 passed` |
| store text and store age | `77 passed` |
| web, whole | `5 failed, 2824 passed`: the 3 old snapshots, now fixed, and 2 out of time; again: passed |
| phone, whole | `5 failed, 2469 passed, 2 skipped (2476)`; the 4 files that failed, each again alone: passed |
| site | 5 failed under load; again: `38 passed` |
| type checks, lint | clean, ui-web and ui-native included |
