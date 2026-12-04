# plg3g2 rev2 hand-over

Status: finished
Model and effort I ran as: opus, high
Branch: claude/plg3g2-rev2-a1-sh2pk9

Target: `origin/oracle/plg3g2` at `4bf4ec11` against `origin/main` at `5f50a40d`. Report: `.review/plg3g2-r1.md`
(Round: 1, written anew; the earlier rev1 report was read first).

## Verdict

fix needed. Findings: 13. Blockers: 0. Majors: 2.

The four old majors: all four fixed in code (evidence with file:line in the report). Fix 4 fixes the double count but
opens the two new majors:
1. A link reset on a decided plan (locked, booking, booked, so every RSVP plan) sets every light guest `invited`, so the
   head count drops at once with no tap, against the plan/12 1.4 head-count rule. Needs Nilay's ruling on what a reset
   does to guests already in a decided plan.
2. The old light guests stay as `invited` rows that can never answer. After the merge, main's new card shows them as
   pending replies for good ("Waiting for 5 more replies"); they also still fill the plan size and the hourly join
   limit. Suggested fix: delete those rows on reset.

Minors and lows: old 5 to 13 re-judged, all still hold (old 8 partly closed). New: main's card names a claimed name as
"added by"; `plan_repick_asks` also left by the reset; the merge conflict note.

## Tests

- Run and passing: contracts vitest (2 files, 13 tests); API no-DB tests route-table, coverage, guests/window (3 files,
  12 tests); typecheck of api and contracts; geo and huddle-engine built.
- NOT RUN: the four DB test files. The test database needs the local Supabase stack (CLI and about ten images,
  including the realtime service the migrations use); that does not fit the 15-minute cap here. I started a Docker
  daemon to check, then stopped it. DB tests: pending. I read the new DB tests against the migrations and found no SQL
  or expectation error.
- The `guest_id in (${old})` fragment: checked against the postgres.js 3.4.7 source; it is inlined as a sub-query
  with its parameter renumbered, and never run on its own.

## Trial merge

Done in a scratch worktree and aborted. One conflict, `apps/api/src/modules/plans/routes.ts`: keep both handler spreads
and imports. Nothing merged or pushed beyond my two files.

## Founder said

(nothing)
