# Hand-over: pguest-chk3-a1 (check 3 of Plansy guest page v2)

Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), effort high
Branch: oracle/pguest-chk3-a1 (from oracle/pguest at 0a45b3a8). Server session: committed, never pushed.

## What I did
One targeted check, on a real database, of the two fix parts after check 2: dbtest (00c1d313) and fixz (0a45b3a8).
Report: `.review/pguest-c3.md`.

## Result
- Check: 3. Fixed: 3 (r2-1, c2 #2, fixz's locked-plan major). Still open: 0. Tests: pass.
- c2 #3 and #4 (minors) are fixed too. Each of the five new tests fails on `main`'s old routes and passes on the fix.
- On a real database with G2: pgTAP 220 checks pass; `test/guests` 9 of 9; real-API browser suite 20 of 20; mock
  suite 22 of 22 (page-weight test 10 of 10 here); API and web typecheck pass.
- `oracle/pguest` lacks the G2 migrations. Nothing was ported or merged onto it. Main sha used: f3e7a3e4.

## For the merge seat and Nilay
- `main` already holds pguest as a squashed commit (cfd6a7d3, from c3fd48db) without these fixes. So on `main`
  today every RSVP plan's guest link is broken, and the other three c2 bugs are live. Merging this branch fixes them.
- Merging into today's `main` gives 5 mechanical conflicts (from the squash): take the branch side on the three
  guest files; keep `main`'s import lines in `apps/api/src/app.ts` and `packages/contracts/src/routes.ts`.
- **One new major for Nilay (decision 144):** every guest shares one rate-limit bucket (the web server's address),
  with all other signed-out calls the web server makes. About 150 open guest pages, or one noisy caller, makes every
  guest page fail for up to a minute. Already on `main`; not a reason to hold the fixes; needs a decision before
  guest links go public. Two smaller items: a contract comment (minor) and a link-switched-off comment (low).

## Clean-up done
`.maincopy` removed, database `tonightly_pguest_chk3` dropped (count 0), no server of mine running. My first
`pnpm install` ran in my own folder by mistake; it wrote only ignored `node_modules`, which I removed.

## Founder said
nothing (the only message typed in this session was the launch line: "Read
/home/ubuntu/Work/state/orchestrator-state/orchestrator/state/runs/pguest-chk3-a1/brief.md and follow it exactly.",
3 Dec 2026)
