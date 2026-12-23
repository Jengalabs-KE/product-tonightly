Round: 3
Findings: 3
Blockers: 0
Majors: 0
1. [minor] services/discovery/src/discovery/schedule.py:326 The new close runs only inside the night window. Failing input: only `jsonld:seeds` on, it fails at 05:45, someone switches it off at 09:00. The job stays failed until the 00:00 tick (up to 18 hours), and a different failure of the events job in that time sends no alert, because the runner's mark is still there. It then clears by itself: one FAIL, one RECOVERED. Before the fix it never cleared. Smallest fix (not tried): when `night` is None, `tick` makes the same check for `closing`, the last night.
2. [low] services/discovery/src/discovery/schedule.py:326 A run by hand for an earlier night can close tonight's alert. Failing input: seeds read well on 2 Dec, failed at 05:45 on 3 Dec, then `discovery night --date 2026-12-02` at 05:50: the alert closes although tonight's try is still due. New with this fix. The next try at 05:55 failed and opened a second alert in the book; the runner sent only one FAIL. After 06:00 the open `night_unfinished` alert keeps the job failed. Smallest fix (not tried): close here only `if force_night is None`.
3. [low] services/discovery/src/discovery/schedule.py:527 Not from this fix; the old code does the same. A good run of a later source closes the alert although an earlier source was given up. Failing input: the whole run dies three times while it reads `ical:venues`, before `jsonld:seeds` starts; the fourth tick reads only seeds and works. Result: FAIL, RECOVERED at 01:45, FAIL again at 06:00. Nothing stays hidden after 06:00. Smallest fix (not tried): on this line too, close only when `_gave_up` is empty for the night.
Tests: pass
Verdict: minors only. The major of round 2 is closed, and none of the three findings above needs to hold up the source jobs.

## What was checked

The change to `services/discovery` between `8e27274bfd` and `c44c230147`. The brief gives the end commit as `c44c230144`, which does not exist. `c44c230147` is the fix2 merge and the head this check started from, so it was taken as the one meant.

## Step 1: the major of round 2

**Closed.** Only `jsonld:seeds` on, its night fails at 01:00, it is switched off:

| Tick | Code before the fix | Code with the fix |
| --- | --- | --- |
| 01:00, fails | failed, FAIL sent | failed, FAIL sent |
| 01:15, source off | still failed | good, RECOVERED sent |
| 01:30, 06:00, 14:00, next 00:00 | still failed | good |
| next night 01:00, on again, fails | failed, **no alert** | failed, a new FAIL sent |

So there is exactly one FAIL and one RECOVERED for the problem, and a later failure is told again.

Also closed: a killed tick followed by a switch-off (the tick after the kill still reports the failure, the one after that is good), a source paused in the console instead of the file, and round 2's case of a second weekly source that ran 2 days earlier.

## Step 2: alerts that must stay open

| Case | Result |
| --- | --- |
| One source off, another still has tries | Stays open; closes when the other one reads well |
| One source off, another failed three times | Stays open all night and all day; RECOVERED after the next good night |
| Tries left when the window closes | Stays open until the next good night |
| Failed three times, switched off, on again the same night | Stays open; closes after the next good night |
| Failed three times, switched off for good | Stays open that night; closes after the next night |
| Failed once, off, on again, still broken | Closes while it is off, then a new FAIL. Correct: it is a new failure |
| A run by hand for an earlier night | Closes too early: finding 2 |
| A later source reads well after another was given up | Closes too early, as before the fix: finding 3 |

## Step 3: from FAIL to RECOVERED

Every case above ran through the real `run-job.sh`, `job-events.sh`, `tick.sh`, discovery command, scheduler, Postgres alert book and `alert.sh` (log route only). Each tick was its own process and saved its work. Made up: the clock, the fixture city and its saved pages, which sources are on, the failure itself, and a small starter in place of `.venv/bin/discovery`. 13 cases ran on the fixed code, and the same 13 on the code before the fix.

## Checks run

- `tests/test_schedule.py`: 16 passed, none skipped, with Postgres.
- `tests/test_cli.py`: 33 passed, none skipped.
- Both, and the replays, went through the heavy gate. No other tests were run (test rule of the brief).
- Not tried: real systemd, staging, real sources, or the email, WhatsApp and ntfy routes.

Round 2's findings 2 to 8 were not checked again. The diff does not touch them.
