# Hand-over: plmn16 rev2 (review round 2)

Status: finished
Model and effort: Opus 5.5, high
Branch: claude/plmn16-rev2-a1-utpknc

What I did: reviewed the fix2 diff (`git diff 809b3445 7a4a33b8 -- packages`) against round 1's major. Report: `.review/plmn16-r2.md`.

Result: 2 findings, 0 blockers, 0 majors. Tests: pass. Verdict: minors only.
- Round 1's major is fixed (`exploreCard.tsx:261-271`, `:301`). Proven by the three new unit tests and by re-running round 1's attacks in real Chromium with the real card: no scroll back, no focus taken after a tap elsewhere.
- Minor 1: switching to another tab or app during the 5 seconds still loses focus to the page top (window blur clears the ref). Seen in Chromium.
- Minor 2: the `isConnected` guard and its comment do not explain why the code works. In Chromium the removal blur arrives with `isConnected` true; React 19 drops it because its events are off during a commit.

Tests run (in `packages/ui-web`, under `timeout 900`): vitest on `test/exploreCard.test.tsx` 168 passed; `tsc --noEmit` clean; eslint on the two files clean. Real-browser check: Chromium 158 only. Not run: Firefox, WebKit (not installed), full suite, CI, database tests (none touched).

Files changed: `.review/plmn16-r2.md`, `.handover/plmn16-rev2.md`.

## Founder said

(nothing)
