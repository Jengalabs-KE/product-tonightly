# PF26 review, round 1: hand-over

Status: finished
Model and effort: opus, high (as set by the brief)
Reviewed: `origin/claude/first-screen-perf-300kb-k2t6kz` at `cdc91e0a`, against `origin/main` at `0c828e98`
Report: `.review/pf26-r1.md`

## Result
Findings: 7. Blockers: 0. Majors: 1. Tests: pass.
- **Major:** a leftover `.next-budget` keeps old API answers, so the check can pass a page that is over. A place page at 708.9 KB was not flagged until the folder was deleted. One-line fix.
- **Minors:** wrong message after a new deploy; more total download on `/plans`, `/me` and a plan; a page that breaks while streaming reads "ok"; no test for a failed download; `test <file>` no longer runs one file; `.next-budget` is not in the staging image's ignore list.

## What changed
Only `.review/pf26-r1.md` and this file. No code was changed.

## Tests run
- New check: 57 pages measured, `Budget kept.`, exit 0
- Contracts: `Test Files  19 passed (19)`, `Tests  278 passed (278)`
- Web (changed files and those beside them): `Test Files  11 passed (11)`, `Tests  102 passed (102)`
- Typecheck clean for both; lint clean for contracts and the changed web folders
- The check was also run several more times on a scratch copy with planted faults

## Done when
- Lazy client tried offline, slow, after a deploy, with refresh, sign-out and leaving the page: done, in a browser.
- Two first calls at once and kept saves after sign-in: read from the code. The browser run showed one refresh and one call.
- Guest link: done (plan drawn from the fake API; guest code is not in the diff).
- Date and data rules unchanged: done, compared line by line.
- Side-effect flag drops nothing: done for web and API (built, same 543 exports). Phone not built.
- The check attacked (failed build, page not found, busy ports, leftover folder): done.
- Report written: done.

## Known limits
- Venue sign-in was not walked in a browser. The full web suite, API, phone, notify and Playwright tests were not run.
- The deploy case was made by answering 404 for the client file, not by a real deploy.

## What is left
Fix finding 1, then a short check of that fix. The minors can go to STATUS.md.

## Founder said
(nothing during this session)
