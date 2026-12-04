# pui15 review, round 1: hand-over

Status: finished
Model: opus, effort: high
Reviewed commit: 3f516b8 (`oracle/pui15`, forked from main at e5260c04)
Report: `.review/pui15-r1.md`

## Result
Verdict: fix needed. There are 10 findings: 0 blockers, 3 majors, 5 minors (one is a brief defect) and 2 lows.

- Major 1: the host is not mounted anywhere. No list sends scroll events and no screen passes the name. So no toast and no tray show in the app. The files needed were outside this row's file list, so a wiring row is needed. This is a gap in the plan.
- Major 2: Undo flips the save. If the person turned the heart off while the toast showed, Undo saves the place again.
- Major 3: the tray closes after 8 seconds even with a screen reader on, and it is never announced. So "Don't show after saves" cannot be reached with a screen reader.
- Each line of the build's "Done when" is judged in the report. The brief's "0.3" line is the size column, copied by mistake (finding 4). The builder tested against row 133.15's test column instead.

## What ran
- Install: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then built `@tonightly/analytics`, `fixtures`, `geo` and `huddle-engine`.
- The two changed test files: 2 files and 32 tests passed.
- apps/mobile typecheck: pass. apps/mobile lint: pass.
- Not run: the full suite (as the brief says).

## Founder said
Nothing.
