# pxU1-chk4: the last short check of the night page on a weak line

Status: finished
Run as: model opus, effort high (as the brief sets it).
Branch: `claude/product-tonightly-review-bc0gui`. The report is `.review/pxU1-r4.md`. No product code was changed.

**Result: 0 blockers, 1 major (safety), 5 minors. May it land: no.** A repair of two lines was tried on a scratch copy and closes the major. The detail of the safety faults is in the closing message only, as this repository is public.

## What changed

Two files: this one and `.review/pxU1-r4.md`.

## Tests run

On db346e0a7. The whole web app, once, in two halves, both exit 0:

```
 Test Files  133 passed (133)
      Tests  1693 passed (1693)
```
```
 Test Files  132 passed (132)
      Tests  2029 passed (2029)
```

Size check, exit 0:

```
First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 296.7 KB.
```

The two browser files of the night page:

```
  87 passed (47.8s)
```

The new and changed tests without their change, red as they should be:

```
 Test Files  4 failed | 1 passed (5)
      Tests  39 failed | 45 passed (84)
```
```
  20 failed
```

The tried repair:

```
 Test Files  55 passed (55)
      Tests  1228 passed (1228)
```
```
  87 passed (47.8s)
```

By scripts that are not kept: 384 cases of slow and failing answers here and 192 on main, 7,904 presses here and 6,929 on main, 300 loads of the plan page, 57 messages to the venue.

## Done when

- The report is pushed: yes.
- No test runs any more, and no server: yes. The scratch copies are gone too.

## Known limits

- No real phone, screen reader, server or database.
- The long waits ran on a page clock that was moved on by hand.
- No test ran on the join with main as it is now (d05640136). It has one conflict, in `docs/OPEN-ITEMS.md`.
- Types, lint and the cost map did not run here.

## What is left

1. The repair of the major, with a test of its own.
2. The ready rows at the end of the report.
3. The yes to list 155 that the hand-over of pxU1-fix3 asks for.

## Founder said

Nothing typed in this session beyond the brief.
