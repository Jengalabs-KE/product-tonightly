# pvwa-rev: first review of PVWA (WhatsApp service)

Status: finished
Model and effort I ran as: opus, high (as the brief set)
Reviewed: the pvwa branch at `19dfb7e71`, merged locally with origin/main at `098a9d0b7`. The merge was not pushed.

## Result

Report: `.review/pvwa-r1.md`. 0 blockers, 2 majors, 8 minors. Tests: pass. Verdict: fix needed.

1. Major, new on this branch: a worker that stalls for more than 10 minutes can mark a job done that nobody handled, so a message is lost, a STOP included. The hand-back fix (item 4) opened this.
2. Major, also on main: a START sent before a STOP but delivered after it still lifts the STOP.

A venue claim no longer lifts a STOP. No change in the diff sends a message twice or leaves spend uncounted.

## What changed

Only `.review/pvwa-r1.md` and this file. No code.

## Tests run

- `apps/api` WhatsApp database tests, 7 files: 10, 12, 18, 10, 7, 3 and 1 passed; 61 passed, 0 failed
- `apps/api` WhatsApp offline tests: "Test Files 4 passed (4)", "Tests 29 passed (29)"
- `services/whatsapp`, all: "Test Files 1 failed | 26 passed (27)", "Tests 1 failed | 845 passed (846)". The failure is on main too, without this branch.
- Type check of `apps/api` and `services/whatsapp`, lint of both WhatsApp folders: clean
- New tests against main's code: "8 failed | 2 passed (10)" and "3 failed | 21 passed (24)", so they catch the old faults

## Done when

- Reviewed against the six items: yes, one line each in the report.
- The musts checked: yes. "Only that person lifts a STOP" is not fully met (majors 1 and 2). "No second send" and "no uncounted spend" are met by the changes; old gaps are findings 4 and 5.
- Diff tests and type check run: yes.
- Report only, counts and "Tests:" at the top: yes.
- Faults described without steps to abuse them: yes.

## Known limits

- The probes ran on scratch databases and are not in the repository. The report says for each finding whether it was shown or only read.
- Not run: the rest of `apps/api`, pgTAP.

## What is left

- A fix round for the two majors. The fix for major 1 is in `apps/api/src/worker/worker.ts`, a shared file.
- For the orchestrator: `cost-map.test.ts` fails on main since `098a9d0b7`, because `services/gmaps/tonightly_gmaps/reader.py` is not in the cost map's list.

## Founder said

nothing
