# pxanyage2-chk2: second check of the age-rating branch, after the fix

Round: 2
Blockers: 0
Majors: 2 (both new, both from the fix)
Minors: 10
Tests: fail (5 fail because of this branch; 2 more fail the same way on `origin/main`)

Checked: `claude/pxanyage2-fix1-525s0m` at `e18fa9c26`, merged with `origin/main` at `b474be546`. The merge is `073b8fd27` on `claude/pxanyage2-chk2-9z5wfk`.
Checker: a fresh session that built neither the branch nor the fix.

**Verdict: one more small fix, then land.** The four old majors are closed. But a person who says "no bars" now gets only bars, and pop-up dinners called "supper club" are dropped.

## The merge

No clash. `origin/main` was already fully inside the fix branch, so nothing had to be settled.

## The questions asked

| Question | Answer |
| --- | --- |
| Are the four majors closed? | **Yes**, as they were written. See below. |
| Does asking for bars in plain words find them? | **Yes for the plain words**: bars, pubs, clubs, nightclub, beers, lounges, with a time or without. **No when a dish is named too** ("bars with nyama choma"): minor 1. |
| Are bars and clubs kept back when nobody asks? | **Yes when they are not mentioned**: 0 in every such question I tried. **No when the person refuses them**: major 1. |
| Are the store answers true? | **Yes, but for one row**: "Ask Tilly" is not true while major 1 is open. |
| Are they complete? | **For the choice Nilay must make, yes.** Apple's own ratings for Brazil, Korea and Vietnam are missing: minor 3. |

## The four old majors

| Old major | State | How I know |
| --- | --- | --- |
| 1. Tilly misses "bars", "pubs", "clubs" | **Closed** | On a test database: "bars", "pubs", "beers" gave 5 bars; "clubs", "nightclub", "lounges" gave 3 clubs (all there were) |
| 2. Bars and clubs unasked when no time is given | **Closed** | "somewhere", "date idea", "surprise me" and others gave 5 food places, no bar, no club |
| 3. "Date nights" and "Big groups" open onto bars | **Closed** | Those tags gave food only. "Rooftops" and "Live music" still give bars, as the file says |
| 4. Store answers not true or complete | **Closed**, but for the row in major 1 | Both alcohol answers, the AI rule, the PEGI warning and the casino rule are in. The database hides a casino, whoever adds it |

## Majors

### 1. "No bars" now gives bars, and nothing else. New with the fix.

Tilly on her written rules, in Karen, for tomorrow evening. Bars / clubs / food:

| Asked | This branch | Before the fix | main |
| --- | --- | --- | --- |
| "dinner, no bars" | **5 / 0 / 0** | 0 / 0 / 5 | 0 / 0 / 5 |
| "restaurants not bars" | **5 / 0 / 0** | 0 / 0 / 5 | 2 / 2 / 1 |
| "no bars please" | **5 / 0 / 0** | 0 / 0 / 5 | 2 / 2 / 1 |
| "anything but clubs" | **0 / 3 / 0** | 0 / 0 / 5 | 2 / 2 / 1 |

- **Why:** `ruleParse` in `services/agents/src/finder/rules.ts` (lines 505-508) looks for the word and does not see the "no" before it. "Bars" and "clubs" were not known words before, so the mistake did not show. "Without a bar" and "not a club" already did this on main.
- **When it happens:**
  - Always, for a guest who asks on a plan link. `apps/api/src/modules/ask/guest.ts` reads every question by rules, even with the model on. I ran it: "dinner, no bars" gave a guest 3 bars; before the fix, 3 food places.
  - For everyone else, when the model is off, failing or over its budget. With the model on, these questions go to it. I had no key, so I did not test that.
- **Fix:** take out a bar or club word that follows "no", "not", "without", "but", "except", "away from", "bila" or "si" before looking for it, and count the question as not asking. The file already has a list of such words (`NEGATION`). Add a test for each row above, and one for a guest.

### 2. Food events called "supper club" are dropped from web finds, and 4 tests fail. New with the fix.

- `NIGHT_FIND` in `services/agents/src/finder/router.ts:84` takes any "club" for a nightclub. "Banda Supper Club", a made-up pop-up dinner, is dropped when someone asks for pop-up dinners.
- By the same rule these are dropped too: "Sailing Club", "Karen Club", "Chess club night", "Run club 5k", "Tapas Bar", "Tea lounge", and any restaurant named "Bar & Grill", a common kind of name.
- **Tests that fail here and pass on main and on the branch before the fix:** `eval/eval.test.ts` (L3-02 and its summary), `eval/bakeoff/bakeoff.test.ts` and `eval/bakeoff/hosts.test.ts`. The fix's hand-over lists only the tests beside the change, so it missed them.
- It touches only what Tilly finds on the web, not our own list.
- **Fix:** treat "club" as a nightclub only in words like "nightclub", "night club" or "clubbing", or when the find's tags say so. Let "bar and grill" and "tapas bar" through.

## Minors

1. **Bars plus a dish finds no bar.** "Bars with nyama choma", "pubs with nyama choma" and "bar with pizza" gave 2 restaurants and none of the 2 bars that serve them. Same on main. The rules are sure of their reading, so the model is not asked either. Common in Nairobi, so worth fixing with major 1.
2. **One more test needs a line before landing.** `packages/ranking/sql-tests/b25_001_rights_test.sql` fails: the new database function `is_kept_out` is not on its list. It passes on main. The same list in `supabase/tests/001_coverage_test.sql` was updated; this one was missed.
3. **Apple's country ratings are left out.** The file says 13+ or 18+. Apple's page gives other results for social media alone: 16 in Brazil, 15+ in Korea, 16+ in Vietnam. Not Kenya, but Plansy is meant to work worldwide.
4. The "Work drinks" tag no longer finds bars: 2 food places, where main gave 2 bars and 2 clubs as well. No screen offers this tag as a chip today. Add it to `NIGHT_TAGS`.
5. Words still not read as asking for a bar: booze, drinking, cider, speakeasy, keg, "baa", champagne, liquor. They now give food only, where main gave a mix.
6. Words read as asking when they do not: "club sandwich", "health club", "yacht club", "tapas bar", "energy drinks", "tea lounge". Most did this on main too.
7. A thing to do at a place that becomes a casino stays listed, without the place's name. Events at it are hidden; things to do are not (`20261224080000_pxanyage2_01_kept_out.sql`).
8. The file says `kept-out.test.ts` keeps all three casino lists the same. It checks two. The importer's list is checked in `services/ingest/tests/test_kept_out.py`.
9. The phone test `lostAnswer.test.tsx` failed once in the whole run, then passed twice alone (15 of 15). Not from this branch: the fix changed no phone file.
10. The 12 minors of the first check are still open. The builder says so.

## The store file against Apple's own page

The two earlier sessions could read Apple's age page only through a tool that shortened it. I read the whole page. Every rating in the file's Apple table matches it, and so do Apple's words on AI and PEGI's words on alcohol. I also looked in the code: no web browser inside the app, no contests or prizes, and no links that earn a fee today. The exact questions in either store's form are still not public.

## Tests

All on the merge.

| What | Result |
| --- | --- |
| API, whole, on a database (3 parts) | `825 passed (825)`, `831 passed, 9 expected fail (840)`, `781 passed (781)` |
| API ask, database | `161 passed (161)` |
| API takes, freshness, editorial, consents, whatsapp, seen | `154`, `20`, `6`, `31`, `108`, `20 passed` |
| API advisory, database | **`2 failed, 37 passed (39)`**; the same 2 fail on main |
| agents, whole | **`4 failed, 2777 passed (2781)`**: major 2 |
| ranking, unit and database | `380 passed (380)`, `140 passed (140)` |
| ranking, SQL checks | **`total 299 checks, 1 failed`**: minor 2. On main: 0 failed |
| database rules, whole | `Files=75, Tests=5846`, `Result: PASS` |
| importers, whole, with database tests | `1166 passed` |
| notify, unit and database | `292 passed (292)`, `126 passed (126)` |
| core, contracts, tokens | `6`, `378`, `22 passed` |
| store text and store age | `82 passed (82)` |
| web, whole | `2836 passed (2836)` |
| phone, whole | `1 failed, 2479 passed, 2 skipped (2482)`; that file again, twice: `15 passed (15)` |
| ui-web, site | `1405 passed (1405)`, `pass 38, fail 0` |
| ui-native | `1366 passed (1366)` |
| type checks | clean: `17 successful, 17 total` |
| lint | clean on the fix's files. The importers have 1 long line, also on main |
| web first-screen check | `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/... at 298.4 KB` |

## Limits

- Tilly was tried on her written rules only. There was no model key.
- I do not know which model setting the live site uses.
- I did not look at the real place data, so I do not know if it holds a casino or a strip club filed as something else.
