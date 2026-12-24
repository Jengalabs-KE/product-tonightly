Status: finished
Result: CLEAN

Code tested: 5edf12e97 (7c9fcac38 plus the start of this note and one commit that changes only the .snap file).
When fetched, the start branch was at 7c9fcac38 and origin/main at d2153b12a.

## Cause
The pictures are written by `describePage` (in the mobile `me` tests). It writes a line only for an element that has a role, test ID, spoken name, colour or own text, and indents what is inside it one level more. A test ID therefore turns a silent view into a line.

## What changed
`apps/mobile/src/features/plus/__tests__/__snapshots__/plus.test.tsx.snap`: four entries (plan-people-limit and tilly-limit, light and dark), renewed with the test runner's update for that one file (4 updated, 25 of 25 passed). No program, test or setting.

## Proof that only the two names came in
A throw-away script, not committed. In this format each wrapper is one line with no closing line, so the script removes that line and one level of indent from what is inside it, then compares.

```
entries old/new: 24 24 same keys: true
changed entries: 4
EQUAL | plan-people-limit dark 1 | removed: id=sheet-room, id=sheet-scroll | lines old 21 new 23 | deepest level 5 (cap 12)
EQUAL | plan-people-limit light 1 | removed: id=sheet-room, id=sheet-scroll | lines old 21 new 23 | deepest level 5 (cap 12)
EQUAL | tilly-limit dark 1 | removed: id=sheet-room, id=sheet-scroll | lines old 19 new 21 | deepest level 5 (cap 12)
EQUAL | tilly-limit light 1 | removed: id=sheet-room, id=sheet-scroll | lines old 19 new 21 | deepest level 5 (cap 12)
```

## Runs on 5edf12e97 (one after the other)

| Command | Exit | Counts |
|---|---|---|
| turbo build of mobile's dependencies | 0 | Tasks: 4 successful, 4 total |
| ui-native typecheck | 0 | no count line |
| ui-native lint | 0 | no count line |
| ui-native test | 0 | Test Files 28 passed (28); Tests 1373 passed (1373) |
| mobile typecheck | 0 | no count line |
| mobile lint | 0 | no count line |
| mobile test | 0 | Test Files 172 passed (172); Tests 2623 passed, 2 skipped (2625) |

0 failed, no obsolete snapshot reported.

## What is left
Nothing for this task.
