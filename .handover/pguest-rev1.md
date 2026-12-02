# Hand-over: pguest rev1 (review round 1)

Status: finished
Model and effort: opus (claude-opus-5-5), high
Branch: claude/pguest-rev1-a1-ok4s1s (reviewed oracle/pguest at 1bc2312 against main at 0c37f1d73)

Result: fix needed. 12 findings: 0 blockers, 2 majors, 7 minors, 2 lows. Tests pass. Full report: `.review/pguest-r1.md`.

The two majors:
1. In Simple mode, a guest who taps "I can't make it" cannot come back in on the place they had picked. The place still shows "Picked", and tapping it does nothing (`_components/guest/Parts.tsx:81`). In a one-place plan, there is no way back in at all. I reproduced it in a browser at 390 px.
2. The goal says "works on the real guest-token routes". Those routes do not exist yet (G3), so the page runs only on the local mock. In production, every link falls back to the earlier page. This is a dependency, not a code defect, so the orchestrator or Nilay must decide. Suggested: G3 builds the routes to `_lib/guest/contract.ts` (in `packages/contracts`), then a follow-up part tests the page against them.

Tests I ran (cloud container, apps/web):
- typecheck: pass. lint: pass.
- vitest: 184 of 184 pass.
- next build: pass.
- Playwright: 20 of 20 pass (390 and 1440, mock on port 5186).
- No CI was run (rule 11).

Not checked: the build brief's "Rule" lines. The brief is not in this repo, so I checked against the review brief, plan/12 G5, docs/product/04 and the G2 migration instead.

Ports and processes: I started one preview server on port 5187 for the probes and stopped only that PID.

## Founder said

(nothing)
