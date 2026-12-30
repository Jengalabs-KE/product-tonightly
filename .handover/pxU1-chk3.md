# pxU1-chk3

Status: finished

Model and effort: the model the brief names, effort high.

## What changed

Two files only: `.review/pxU1-r3.md` (the report) and this hand-over. No code, no `docs/OPEN-ITEMS.md`. The rows for it stand ready in the report.

## The answer

May it land: **no**. No blocker, three majors (two are safety), eight minors (six are safety). All four majors of round 2 are closed. The detail of the safety faults is in the closing message, as the repository is public.

## Tests run

The whole web app on 51afa33d1, once, in two halves:

```
 Test Files  131 passed (131)
      Tests  1666 passed (1666)
```
```
 Test Files  131 passed (131)
      Tests  2016 passed (2016)
```

The size check:

```
First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 296.7 KB.
```

`night-view.spec.ts` on a production build of 51afa33d1:

```
  67 passed (22.6s)
```

The new tests without the repair, red as they should be:

```
 Test Files  4 failed (4)
      Tests  81 failed | 547 passed (628)
```
```
  23 failed
  44 passed (29.8s)
```

The tried repairs, on a scratch copy that is thrown away:

```
 Test Files  53 passed (53)
      Tests  1193 passed (1193)
```
```
  67 passed (22.7s)
```

## Done when

- The report is pushed: yes, `.review/pxU1-r3.md` on this branch.
- No test runs any more: yes. The servers I started are stopped, and my scratch copies are removed.

## Known limits

- No real phone, screen reader, server or database. All data was made up.
- `f04-group-plan`, lint and the cost map were not run.
- Main moved to f6747b16b during the check. It changes no web file and joins with no conflict. No test ran on the join.
- The tried repairs were not measured at each moment again.

## What is left

- Repair the three majors. Each was tried; for major 2 one cause is still open.
- Decide on minors 5, 6 and 7: they are further away than on main, and I set them as minor.
- Put the rows into `docs/OPEN-ITEMS.md` when it lands.

## Founder said

Nothing beyond the brief.
