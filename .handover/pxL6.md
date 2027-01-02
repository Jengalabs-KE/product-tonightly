# pxL6: 80 places held against public facts, and a sheet of 20

Status: finished

Model and effort: as the brief set them (effort: medium). The model is not named in this file.

## What changed

- `.review/pxL6.md` (new): the 80 places with verdict, fault and source; counts; the repeating faults; the kind "other"; the sheet of 20.
- `STATUS.md`: one short entry.
- No code, data or database change.

## Result

22 right, 20 wrong, 38 could not tell. Right of those that could be told: 22 of 42. The goal of 9 in 10 is not met. The main fault is a wrong kind.

## Tests run

None. This is a report; no code changed, so there are no count lines to paste.

Checks of the report itself, printed by the script that built it:

    Counter({'could not tell': 38, 'right': 22, 'wrong': 20}) 42 {'name': 1, 'kind': 15, 'area': 8, 'closed': 2}

## Done when

- "`.review/pxL6.md` holds the 80 with their sources and counts": done. Where no usable source was found, the row says so.
- "the sheet of 20 is there": done (numbers 81 to 100).
- "it is pushed": done, on the branch assigned to this session.

## Known limits

- 38 places could not be told. Not each of them got a web search of its own.
- 13 of the 22 "right" rest on the open map alone, which does not prove a place is open.
- The city's own lists were not searched. No calls, no visits, one pass.
- The brief says this starts when pxL4 has run once. No record of pxL4 was found in the repository; the work was done on the places list as given in the brief.
- The assigned branch's name does not follow the repository's naming rule for cloud branches. The brief says to push only to the assigned branch, so it was used.

## What is left

- The founder fills in the sheet.
- The four steps under "What to do next" in `.review/pxL6.md` need a decision and their own task.
