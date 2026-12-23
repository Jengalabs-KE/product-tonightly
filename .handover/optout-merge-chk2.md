# optout-merge-chk2 hand-over

Status: finished
Model: opus, effort: high (as the brief set it)
Branch: `claude/optout-merge-chk2-x1913g`

## Result

**0 blockers, 0 majors, 4 minors. Tests: pass. Ready to land.** The full report is `.review/optout-merge-chk2.md`.

## What changed

Only two files: this one and the report. No code, no source setting. The merge was local and not pushed.

## Shas

- Checked: `2f92ed1f329c89596371ec0627c636fd16f7de47` (`claude/optout-merge-fix1-rol5pv`).
- Main: `f58ce8595618f53070db215cbc946f4d01a6e902`, the same at the start and the end. The branch holds it, so it can land by fast-forward.

## Tests run

```
discovery:        1320 passed | 773 passed, 1 skipped | 452 passed (three parts)
ingest:           1160 passed
vendor-import:    101 passed
own-import:       64 passed, 3 skipped (passed one by one with a made-up founder)
gmaps:            273 passed
venue-crawl:      185 passed
allevents:        37 passed
venue-events:     49 passed
meetup:           1 failed, 76 passed
nairobi_listings: 1 failed, 68 passed
agents:           Test Files 52 passed (52), Tests 2667 passed (2667)
admin database:   Test Files 9 passed (9), Tests 240 passed (240)
admin unit:       Test Files 17 passed (17), Tests 159 passed (159)
SQL:              72 files, 5773 ok, 0 not ok
whatsapp:         Tests 870 passed (870)
notify:           Tests 278 passed (278)
API modules:      ask 125, whatsapp 82 and 29 offline, takes 143, seen 20, advisory 39, freshness 20, editorial 6, consents 31, buzz contract 14: all passed
type checks:      agents, admin and API pass
```

The two failures are on main too; I ran them there.

## Done when

- The major is closed: yes.
- Nothing main blocked is blocked less: yes, but for the exceptions the last check accepted.
- The copies agree: yes, 0 differences in 180,000 pairs (Python and TypeScript) and 85,000 (Python and SQL).
- Every service's opt-out tests, agents and admin tests, type checks: done.
- The sha of main given: done.
- No source switched on or off: done.
- Report with counts and "Tests:" at the top, no ways to get round an opt-out: done.

## Known limits

- The comparisons used made-up links. They show what kinds of links differ, not how often staff type them.
- I did not read any live opt-out list.
- Not run: the API's main suite but for one file, notify's database tests, browser tests, a real run of a job, the importers in their containers.

## What is left

- Land the branch.
- Decide about the older reports that list open gaps: GitHub gives the repository as public, `CLAUDE.md` says private (minor 4).
- Look at the live opt-out list for entries that name a whole shared site before the migration runs (minor 3).
- Minors 1 and 2 can wait.

## Founder said

nothing
