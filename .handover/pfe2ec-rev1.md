# Hand-over: pfe2ec-rev1-a1 (review of pfe2ec, round 1)

Status: started
Model: opus (claude-opus-5-6), effort high
Branch: oracle/pfe2ec-rev1-a1 (commit only, nothing pushed)

## Founder said

Nothing typed by Nilay. The orchestrator wrote at 09:14 on 23 Dec 2026, word for word:

> Orchestrator: the load is 17 on 4 CPUs because several browser lists, a build and a type check run at the same time in your folder. Please run them ONE AFTER ANOTHER, each through bin/heavy, one browser (--workers=1). Stop only your own extra runs, by their own process ids. A failure seen during this load does not count: run that list again when it is quiet. When you finish, remove your copies under ~/Work/run/pfe2ec-rev1-a1 (6.8 GB) and your own databases.

Done because of it: I stopped my own runs by process id at 09:14. The lists now run one after another through the gate,
one browser each. Results from before that are not counted; those lists run again.

## Next

The lists run in order: journey, consumer web (old and new tests), Ask at other hours, guest page, party walk, venue walk.
Then the report, then remove the copies and the databases (`tonightly_pfe2ecrev1`, `_g`, `_v`).
