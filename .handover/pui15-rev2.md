# Hand-over: pui15, review round 2

Status: finished
Model: opus. Effort: high.
Branch: claude/pui15-rev2-a1-m4f8fc
Reviewed: `origin/oracle/pui15` at c69e3a4 (fix diff since 01c0fe3f).
Report: `.review/pui15-r2.md`.

## Result

Verdict: fix needed. 3 findings: 0 blockers, 1 major, 2 minors. Tests: pass. The targeted run had 5 files and 46 tests, all passing; typecheck and lint pass.

Round 1 majors:
1. Host mounted, names passed, scroll wired: **fixed**. I checked the four screens with no test of their own (Tonight, Feed, Explore rows and results, Trending) by reading them: each passes the name, and each list reports scroll.
2. Undo: **fixed**. Undo now uses `unsave`, and turning the heart off closes the toast. One gap remains: if the toast has already ended when the heart is turned off, a late tray can still open (minor 2, shown by a probe test).
3. Screen reader: **fixed on iOS and Android, not on web**. react-native-web always says a screen reader is on, so every web user gets a 30 s tray. Its announce call does nothing, and the tray has no live region, so nothing is spoken on web. This is the one major (finding 1).

Minors 7 and 8 from round 1: both fixed.

## For the next fix round

- Finding 1 (major): web timing and announcement. The kit's Toast has the same 30-second fault on web. That is outside this row; it should go on the kit's list.
- Finding 2 (minor): `unsaved` when the toast has already ended.
- Finding 3 (minor): turning a screen reader on while the tray is open should lengthen it.

## Not run

- The full apps/mobile suite (the brief says not to).
- A real browser with a real screen reader.
- No database tests apply. No GitHub Actions.

## Founder said

(nothing)
