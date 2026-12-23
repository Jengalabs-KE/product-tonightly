# pxcalledoff-fix1

Status: stopped, done on the server

Stopped on a message from the Mac orchestrator: the server already has the same fix and was running its last tests. This task was queued twice by mistake.

Model and effort: as set in the brief. Names are left out because the repository rules keep them out of files.

## What changed

**Do not land this branch.** The task was stopped part way. The unfinished merge of main and the called-off branch, with partial fixes, was pushed afterwards only because the session's end check asks for no uncommitted changes. It is untested, and at least the web page snapshots were not updated for the new words. The server's fix is the one to use.

## Tests run

None.

## Done when

- Merge with main, the two majors and the minors: not done here (done on the server, per the orchestrator).

## Known limits and what is left

Nothing to do on this branch. It can be left unmerged.
