# pxsearch1-fix1: a filtered search is whole also in a big city, repair of round 1

Status: finished

Ran as: opus, effort medium. Start: origin/main at 73f414ba8.

## What changed

| Commit | What |
| --- | --- |
| "Search: every filter stands before the cut ..." | pxsearch1's own change, `git diff --binary 58fc73450 b28acffdd`, put on main without a conflict. Same `git patch-id --stable` on both sides (`eec71076f373...`), same added and removed lines: 7 files, +762 -1. |
| "Search: the notes of check round 1" | `.review/pxsearch1-r1.md` |
| "Search: whole lists ..." | the repair, below |
| the last ones | STATUS, open items, this file |

| Finding | Repair |
| --- | --- |
| Major 1 | `packages/ranking/src/client.ts`: with one of the seven filters on and more than one kind asked for, the client asks for places alone, so the earlier rows are skipped once, by the database. An empty list of kinds now means both, and the same kind named twice counts once: those two had the same fault. |
| Major 2 | The same file: it asks for `score::float8`. A list of one kind is no longer sorted again. Places and events come as two lists and are merged by the database's own order (score, then ID). |
| Minor 1 | Step `20261224090700`: `order by by_words desc, location <-> origin, place_id`. The other cuts (browsing, a word that leans to a category, meaning, events by meaning) got the ID as the last key too. |
| Minor 2 | The same step: an event's travel limit stands beside the price line, before the 60 closest are counted. An event with no point is kept, as before. |
| Minor 3 | A row in `docs/OPEN-ITEMS.md`: measure again on the real machine. |

No second database step. Owner, grants and settings of the function are as before (tested). The rules for hidden, unchecked, closed and 18+ places were not touched.

**What the phone sends** (written in both new test files, and held by a test of the phone's own `toQuery`): with "Everything" on, no `kinds`; limit 20; offset = the number of rows it holds. It sends tag, price band, rating and "can book". It has no chip for vibe, diet or allergen today; these were asked the same way.

**Other places that sort again or round a score, looked for:**
- The feeds (`client.ts`, `feed`) also read a six-digit score and sort by it. Every page is cut from the same pool of at most 300, so nothing can repeat or be left out; two near-equal cards may only stand in the order of their IDs. Left as it is.
- Tilly's finder asks once, for one kind, and keeps the search's order.
- Phone and web do not sort the list.

## Speed

20,000 made-up places and 3,000 events (with the fixtures 20,309 and 3,150), 4 processors, one connection, nothing else running. No filter and the 15 filters alone, 49 rows, middle of three, milliseconds. "Before" is the step as round 1 read it.

| Search | Middle, before / now | Slowest, before / now |
| --- | --- | --- |
| No words | 142 / 144 | 330 / 328 |
| cafe | 54 / 56 | 119 / 120 |
| dinner | 57 / 57 | 103 / 102 |
| By meaning, every place with its vector | 129 / 127 | 327 / 329 |
| Member with taste, places and events | 129 / 129 | 262 / 273 |
| The same with a word | 53 / 54 | 91 / 92 |

The repair costs no time. All 96 first pages are the same before and now (9 of the 16 by meaning are empty in both: the made-up vectors are random). The numbers are higher than in round 1's table because the made-up city is another one. The function on main was not timed again; round 1 did.

## Tests run

All on this branch's code. Counts pasted.

| Tests | Count line |
| --- | --- |
| `packages/ranking`, unit | `Test Files  21 passed (21)`, `Tests  386 passed (386)` |
| `packages/ranking`, database | `Test Files  11 passed (11)`, `Tests  143 passed (143)` |
| `packages/ranking`, SQL | `total 299 checks, 0 failed, 0 files with problems` |
| SQL test of this step | `ok 41`, `not ok 0` |
| The other SQL test that names the function (`pxdrill_takedown_followups`) | `ok 66`, `not ok 0` |
| API, search and who may see what, part 1 (with both big-city files) | `Test Files  10 passed (10)`, `Tests  102 passed (102)` |
| The same, part 2 | `Test Files  11 passed (11)`, `Tests  215 passed (215)` |
| API, Tilly's finder: the 7 files that search | `Test Files  7 passed (7)`, `Tests  77 passed (77)` |
| API, freshness (with the guard on the newest search function) | `Test Files  2 passed (2)`, `Tests  20 passed (20)` |
| API, advisories; vibes | `Tests  31 passed (31)`; `Tests  6 passed (6)` |
| services/agents, cost map (2 files) | `Test Files  2 passed (2)`, `Tests  61 passed (61)` |
| Phone, search | `Test Files  7 passed (7)`, `Tests  53 passed (53)` |
| Web, search | `Test Files  4 passed (4)`, `Tests  62 passed (62)` |

Types of ranking, API and phone: clean. Lint: ranking whole, and the changed test files of API and phone: clean.

**Red without the change:**

| New tests | Without |
| --- | --- |
| `packages/ranking/test/db/whole-pages.test.ts` | 3 of 3 red (21 of 65 places shown) |
| `apps/api/test/search-phone-pages.test.ts` | 7 of 7 red (21 of 65) |
| `packages/ranking/test/client.test.ts`, two new | 2 of 2 red |
| `packages/ranking/test/pxsearch1-migration.test.ts`, two new | 2 of 2 red |
| SQL test of the step, five new | 4 red. The fifth ("events by words and a travel limit: as before") guards what was right already. |
| Phone, `model.test.ts`, one new | Green both ways: it holds the question the phone sends. |

No older check was changed or made weaker.

**One red on the way, not from this work:** `nightlife.test.ts` ("live music, no bars") failed once on a database that ten other test files had used before it. It fails there with the old function too, and passes on a fresh database (33 of 33). The count above is from a fresh one.

## Done when

1. Major 1, seven filters, alone and with a word, as the phone asks: yes.
2. Major 2, the database's own order, test with scores that differ only after the sixth digit, other places looked for: yes.
3. Minors 1 and 2 in the same step, minor 3 a row: yes.
4. The row in `docs/OPEN-ITEMS.md`: yes. It takes the place of "pxwalk1 round 2, A".
5. Counts here, pushed, no test running: yes.

## Known limits

- Tried on made-up places only. Not in a browser or on a phone.
- Several people searching at once was not measured again (minor 3's row).
- `pnpm db:start` did not start here: with this version of Docker the script takes a missing network for one with the wrong setting. The network was made by hand with the same setting (this machine only). The script was not changed.

## What is left

Check round 2. The open rows of pxsearch1 in `docs/OPEN-ITEMS.md`, all minor.
