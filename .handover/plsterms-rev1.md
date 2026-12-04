# Hand-over: plsterms, review round 1

Status: finished
Model: opus. Effort: high.

## What I did

Reviewed `origin/oracle/plsterms` at 9c6cc472 (forked from main at 801de84d) against the build brief's goal and "Done when". Report: `.review/plsterms-r1.md`.

Result: 6 findings, 0 blockers, 1 major, 4 minor, 1 low. Verdict: fix needed.

- Major: on Square up, the rules sheet opens in the same moment the "Before you share" sheet closes. On iOS the second sheet may never show, and the share button then does nothing until the person leaves the screen. Fix: ask for the rules on "Share the split", before the first sheet opens; check once on an iPhone.
- Minors: a stuck gate fails silently; a signed-out "I agree" still sends; the sheet shows 10 of the rules with no way to read the rest; other user content (parties, event submissions, profile edits) is not gated yet, so store checklist item 4 is not fully ready.
- All five "Done when" lines of the build are met, each with its tests named in the report.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then built analytics, geo, fixtures and huddle-engine (not committed).
- The eight test files in the brief: "Test Files  8 passed (8)", "Tests  146 passed (146)".
- `pnpm --filter @tonightly/mobile typecheck`: pass. `pnpm --filter @tonightly/mobile lint`: pass.
- No CI, no workflow, no change outside the report and this hand-over.

## Founder said

Nothing.
