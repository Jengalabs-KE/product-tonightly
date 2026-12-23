# Hand-over: pkswipe-rev1 (review round 1)

Status: finished
Session: pkswipe-rev1-a1. Model: opus (Opus 5.6), effort high.
Branch: oracle/pkswipe-rev1-a1 (commit only, nothing pushed). No code changed.
Report: `.review/pkswipe-r1.md`

## Result

Minors only: 0 blockers, 0 majors, 2 minors, 3 low. Safe to land. It merges with `origin/main` at 1a34c5bd4 with no conflict.

- All four fixes work in Chromium with real touch, old kit against new kit. The `Pressable` fault was already fixed on main, as the job says.
- Minor 1 (older than this branch): a medium sheet pulled up while its content arrives stays half empty until the next drag.
- Minor 2 (new with this branch): with two fingers, in a gap of a few milliseconds, one place can get two votes. The last one stands.

## For the orchestrator

- **Main has a red phone test that is not from this branch:** `apps/mobile/src/ui/__tests__/screens.test.tsx`, "Ask (answer)". Its snapshot misses the "Book" button on the Ask answer. It needs a snapshot update by whoever owns that screen.
- Rows to add to `docs/OPEN-ITEMS.md`: findings 1, 2, 3 and 5 of the report. Row to delete: "pui01 round 2, #1".
- Still needs a real phone: see "Not checked" in the report and the list in `.handover/pkswipe-p1.md`.

## How the tests were run

- Through `after-landing.sh`, on a copy of the merge in the run folder. The browser check opened local files, so it used no port. No database was needed.
- One slip, put right: a test command in my copy of the old kit started its own package install and mixed the packages of my merged copy. I reinstalled from the lock file and ran the phone tests again from the start. The kit, type check, lint and browser results were all from before it. The worktree was not touched.

## Founder said

Nothing in this session.
