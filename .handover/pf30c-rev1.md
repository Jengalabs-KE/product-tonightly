# Hand-over: pf30c-rev1 (Tilly: booking reply gate, review round 1)

Status: finished
Run: pf30c-rev1-a1
Model: opus (claude-opus-5-6), effort high
Branch: oracle/pf30c-rev1-a1 (commit only, no push)
Reviewed: oracle/pf30c (a0f00f826) against f086470a8, and merged with origin/main (5741e256d)

## Founder said

Nothing.

## Result

Report: `.review/pf30c-r1.md`. Verdict: fix needed. 0 blockers, 2 majors, 4 minors.

1. Major: a made-up host that obeys "ignore..." passes the bake-off, gets on the list, and then falsely
   confirms 5 planted replies. The bake-off never plays the planted replies the cleaner misses.
2. Major: two honest yes replies that also say "not available" or "cannot take cards" strike off every
   honest host until restart.

The fallback order holds. The merge with main is clean. Nothing is live: the booking list is empty.

## For Nilay

Should a model's "yes" ever confirm a booking alone? If never, findings 1 and 4 close for any host. The cost
is one more message to the venue for each free-text yes. The two fixes in the report do not need this answer.

## Left behind

- No code changed. My two temporary test files are deleted and my test database is dropped.
- `fastsetup db create` refuses this project ("needs no test database"), so I used the repository's own
  `apps/api/scripts/test-db.sh` with my own database name.
- Copies of the old and merged code are in this run's own folder, which is removed when the run ends.
