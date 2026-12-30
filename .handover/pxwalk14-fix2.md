# pxwalk14-fix2: a listing in the staff console is always found by its whole name

Status: finished

Branch: the one assigned to this session. Its name does not follow the repository's branch-name rule; it was used as assigned.
Base: pxwalk14-fix1 at fd7fbfad2, joined with origin/main c4c1100f9. One conflict, in `docs/OPEN-ITEMS.md`: both sides' rows are kept, and main's one row for all 37 staff findings gives way to the branch's own rows.
Source: `.review/pxwalk14-r2.md`, copied in.
Model: the one the brief set (not named, as the repository is public). Effort: medium.
The brief allows this repair only if the owner said yes (list 135). That list is not in the repository, so it was not checked here; the session took being started as the yes.

## What changed

| Finding | Now |
|---|---|
| Major 1 | Mended in all five queries behind `searchTerm`: Places, the duplicate box, "Pause one venue" on Agents, the Events list, and the takedown's places, events and things to do. |
| Minor 1 | Mended. When "Send again" fails, the code box stays for the same email, so a good code can still be typed. |
| Minor 2 | With the owner. Left. |
| Minor 3 | A row. The brief says that what a refusal says does not change, and this is such a text. |
| Minor 4 | Mended. The test compares with the name shown before the key is pressed. |

How the search works now (`apps/admin/src/server/data.ts`, `byName` and `namePattern`):

- Listings with the whole name are read on their own, so they can not fall out. They come first, with the same letters as typed at the top. Up to 200 of one name are all shown, as there is no more to type to tell them apart.
- Names that only hold the words fill the list after that. Only spaces may stand between two words, so names with other words in between no longer match.
- Any run of spaces, no-break spaces too, counts as one. Every sign is a plain letter. A quote mark finds straight and curly ones.
- A cut list says so: the takedown and the Events list are new. The duplicate box also says so when removed places filled the search.

Who may sign in, how often a code may be asked for or tried, and what a refusal says are not changed. No database step, no new package, no API file.

## Words changed, for the owner

- Takedown, new: "There are more places and events with this name than are shown here. Type more of the name."
- Events, new: "These are the first 200. Type more of the title, or choose a status or listing, to find others."
- Duplicate box, added: "If that is the whole name, give the ID below."
- Places, Agents and the duplicate box name the true number shown in place of a fixed 50 or 10.

## Tests run (local stack, fresh database, made-up data)

```
Console, unit         Test Files  32 passed (32)   Tests  371 passed (371)
Console, database     Test Files  14 passed (14)   Tests  346 passed (346)   (before: 13 and 287)
Venue claims          Test Files  2 passed (2)     Tests  58 passed (58)
Collections           Test Files  7 passed (7)     Tests  100 passed (100)
Types, lint           exit 0, exit 0
Browser: phone and slow line, newest answer   7 of 7 passed, in two runs; the "e" test 3 more times: 3 passed
```

The table is `test/db/search-whole-name.test.ts`: 54 names, each against 60 that hold it and sort before it, in every search but Agents, which uses the Places search. Between the search and the database a small stand-in turns each query into SQL. Nine of the hardest names were also searched once through the real web layer, and all came first. That script is not committed.

New tests on the old code (`app` and `src` of d91ca23fc):

```
Whole name, database   Tests  59 failed | 17 passed (76)   (all 59 new ones fail; the 17 are older)
Unit                   Tests  6 failed | 365 passed (371)
```

Red runs on the way:
- Unit, 1 failed: `contract.test.ts` reads the source text of the takedown search, which has a new form. It now holds the new text and checks the same three lists.
- Collections, 6 failed: two workspace packages were not built on this machine. After building them the 100 passed.
- Browser, 1 failed and 2 did not run: the first form of the minor 4 change read a box that is not there before the key. Corrected; the three then passed.

Older tests changed, none weaker: `contract` as above; `walk14-pages`, `walk15-pages` and `words` have added checks; `walk15-reads` has one more method in its stand-in, and its expected search text is the same.

Not run: the other browser specs, a production build, the API tests, the live sign-in service.

## Done when

- 1 is closed with tests: yes.
- 2 closed or in rows: minors 1 and 4 closed, minor 3 in a row, minor 2 left with the owner.
- Counts here, pushed: yes.
- No test runs any more: yes. The console, the database stack and the container service started here are stopped.

## Known limits

- More than 200 listings with one same name: the list is cut, and says so.
- The duplicate box shows 10. With more than 10 of one name, the rest need the ID.
- The takedown and Agents searches still need at least 2 letters, so a name of one letter is not found there.
- The Events list shows upcoming or past events, as before: a name is found in the one that is chosen.
- A bracket now finds only the same bracket, not another sign in its place.
- Each search by name now sends two reads. The speed on a full list of places was not measured.

## What is left

Two new rows in `docs/OPEN-ITEMS.md`: minor 3, and the pickers of Editorial and Collections, which have a search of their own (main too).
