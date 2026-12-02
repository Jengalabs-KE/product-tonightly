# Hand-over: plfeeds, review round 1

Status: finished
Model: Opus 5.5 (claude-opus-5-5), effort: high
Branch: claude/plfeeds-rev1-a1-gfuwcw (base oracle/plfeeds at 945dde0)

## What I did

Reviewed `oracle/plfeeds` (945dde0) against `main` at 3b27c1240, to the goal and the "Done when" lines.
Report: `.review/plfeeds-r1.md`.

Result: 8 findings, 0 blockers, 2 majors, 3 minors, 3 lows. Tests: pass. Verdict: fix needed.

- Major 1: "Follow your crew" depends on a cold-start flag the real route sends only when trusted locals' Takes exist. With none (likely at launch) a person who follows nobody sees "Your feed is quiet" instead. The test fake always sends the flag, so the tests miss it.
- Major 2: the collections route lists places only, so the two event collections (of the 12) never show. The builder disclosed this; it needs a ranking SQL change or Nilay's deferral.

Checks run here: mobile test (427/427 pass), typecheck (pass), lint (pass), after `pnpm install` and building four packages' `dist`. No database tests (nothing in the database changed; no Docker in the cloud).

Could not check: the build brief's own Rule lines (the brief is not in the repo).

## Founder said

(nothing yet)
