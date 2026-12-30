# pxwalk1-fix2: the one extra repair after check round 2

Status: finished

Model and effort: the model the brief assigned, at the effort it set (medium). Its name is not written here: this repository is public and its rules keep vendor and tool names out of files.

Start: the first repair at 3faccf587 with `origin/main` (d9959bbac) merged in. `main` had not moved again at the end. One conflict, in `docs/OPEN-ITEMS.md`: both sides' rows kept. So two one-line summary rows ("20 minor findings", "21 minor findings") now stand beside rows that list some of the same findings one by one. Findings file: `.review/pxwalk1-r2.md` (copied in).

## What changed

| Finding | What was done | Test |
| --- | --- | --- |
| Major A | With no kind picked and a filter only places have (can book, price, rating, tags), the website asks for places alone (`search/model.ts`, `toQuery`) | `search/pwalk1.test.tsx`, four new tests, one for each filter: every place once, the end said only at the end |
| Major A, the cause | Not changed: it is in `packages/ranking`. A row in `docs/OPEN-ITEMS.md` with its tried fix | none |
| Major B | The tried words on an empty page and on page 11 | the six tests that named the old words |
| Minor C | Not changed (the server would have to look further). Its row is in `docs/OPEN-ITEMS.md` | none |
| Minor D | A "+" on the count when 48 things to do came back, beside places and events or alone | one new test |
| Minor E | A place closed for good draws one column | one new test in `pwalk1-pages.test.tsx` |

## Every changed word

| Where | Before | After |
| --- | --- | --- |
| Search, map: empty page with more behind | Nothing to show on this page. There are more results. | Nothing to show on this page. There may be more on the next one. |
| Search, map: page 11 with more behind | The list goes no further than this page. Narrow your search to see the rest. | The list goes no further than this page. Narrow your search to see if there is more. |
| Search, map: count when 48 things to do came back and nothing else said "more" | 63 results (for example) | 63+ results |

## Tests run

The whole web app once, with the size check, with nothing beside it (`pnpm test` in `apps/web`):

```
 Test Files  243 passed (243)
      Tests  3188 passed (3188)
First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.
```

- `pnpm typecheck` and `pnpm lint` in `apps/web`: both exit 0.
- Search and page tests with the change: `Test Files  3 passed (3)`, `Tests  72 passed (72)`.
- Red without the change (the new and changed tests run before the source was touched): `Tests  12 failed | 60 passed (72)`. These are the 6 new tests and the 6 whose words changed.
- Older tests: only the words they name changed. One check was added to the page 11 test and one pattern now also covers the new words. None removed or skipped.
- Not run: database tests (no database file changed), browser end-to-end tests, other packages' tests.

## The four filters in a running build

Production build, local database with the made-up city. The made-up city has no rating high enough to match, so made-up ratings were put in the throwaway database. Each list was followed to its end by its own link, at 393 and 1440 wide, and compared with the server read 20 rows at a time.

| Filter | Pages | Shown, different | Server has |
| --- | --- | --- | --- |
| Can book on Plansy | 48, 48, 48, 21 | 165 | 165 |
| Price up to $ | 35 | 35 | 35 |
| Price up to $$ | 48, 47 | 95 | 95 |
| Price up to $$$ | 48, 48, 48, 14 | 158 | 158 |
| Rating 4 and up | 48, 48, 34 | 130 | 130 |
| Rating 4.5 and up | 48, 19 | 67 | 67 |
| Tag: outdoor | 42 | 42 | 42 |
| Tag: live music | 48, 8 | 56 | 56 |
| Tag: rooftop | 37 | 37 | 37 |

Both widths gave the same. No place twice, none missing, no page said the list was over before its end, nothing ran off sideways.

## Done when

- Major A closed with tests: yes, on the website. The cause stays a row.
- Major B closed with tests: yes.
- Counts in this file: yes.
- Pushed: yes.
- No test still runs: yes. The web and server processes, the local database and its host service were stopped.

## Known limits

- When exactly 48 things to do match, the count says "48+" though there may be no more.
- Minor E is checked by test only, not looked at on screen.
- No real phone and no screen reader was tried.
- The largest page (a plan page, not touched) has 0.3 KB left under 300 KB.
- Seen on the way, not changed: `scripts/db-start.sh` stopped on this machine when its network did not exist yet. Making the network by hand first got past it.

## What is left

- Landing. The assigned branch name does not follow repository rule 8; land the work so that the name does not reach main.
- The two rows added to `docs/OPEN-ITEMS.md` (the cause of major A, and minor C).
- The copied findings file describes how those two were found, and the repository is public: the owner may want it trimmed before landing.
- `STATUS.md` was not changed: it is not among this piece's files.
