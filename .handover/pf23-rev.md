# PF23 review hand-over

Status: finished

Model: the one named in the brief. Effort: high.

## Result

Independent review of `origin/claude/places-saving-search-v6vz9j` at 03e0524e. No blocker, no major, eight minors. The report is `.review/pf23-r1.md`.

**For the orchestrator**

- Apply the migration before the API goes out. In the other order every saves call answers 500, places and events included. `infra/staging/deploy.sh` already does it in the right order.
- The two quickest fixes are on the phone's Save button (findings 1 and 2): the spoken name is dropped, and the heart does not fill.
- Finding 6 (removing a save in Me leaves its heart on elsewhere in the app) is on `main` today for places and events. It needs its own row.
- The assigned branch name does not follow the repository's naming rule. The brief said to push only there, so I did.

## What changed

Two files only: this one and `.review/pf23-r1.md`. No product code changed. My probe tests, test databases and preview servers were local and are not in git.

## Tests run

API, 9 files:

```
 Test Files  9 passed (9)
      Tests  70 passed (70)
```

Database (pgTAP), 12 files:

```
Files=12, Tests=2599,  5 wallclock secs ( 0.21 usr  0.02 sys +  0.16 cusr  0.12 csys =  0.51 CPU)
Result: PASS
```

Phone:

```
 Test Files  49 passed (49)
      Tests  769 passed (769)
```

Web:

```
 Test Files  28 passed (28)
      Tests  664 passed (664)
```

Contracts:

```
 Test Files  19 passed (19)
      Tests  278 passed (278)
```

Trial merge with `main` at 0c828e98, phone (includes one probe test of mine), then web:

```
 Test Files  14 passed (14)
      Tests  229 passed (229)
 Test Files  31 passed (31)
      Tests  725 passed (725)
```

## Done when

| Line | Result |
|---|---|
| Another person's saves | Tried. Held. |
| Guest saves moved in: twice, two devices, some already saved, one now hidden | Tried on the real API. Held. |
| Hidden or merged thing | Hidden: held. Merged: I found no merge step for things to do. |
| Two targets or none | Tried. Refused with 400. |
| Old phone app | Tried. Finding 4. |
| API before the migration, and the migration before the API | Tried both. Finding 5. |
| A list with all three kinds | Tried. Held. |
| Search: a title match for a place or event stays above things | Tried on web and phone. Held. |
| Phone and laptop, light and dark | Web and the phone app, in a browser. |
| Keyboard and screen reader on Save | Findings 1, 2 and 3. |
| Tests for the changed files and those beside them, with the database | Run. All pass. |
| `.review/pf23-r1.md` written, report only | Done. |

## Known limits

- No real phone and no real screen reader. I read the names and states the button gives out.
- The full suites, the notify service and the warehouse export were not run.
- `main` moved to 8ccac6ff during the review. The merge is still clean; tests were not rerun on it.

## What is left

Nothing for this review. The eight minors are for the orchestrator to place.
