# Hand-over: pui11b rev2 (review round 2)

Status: finished
Model and effort: Opus 5.5 (claude-opus-5-5), effort high
Branch: claude/pui11b-rev2-a1-nr3z1r

What I did: reviewed the fix diff `16b8ccc4..25725a35 -- apps` against round 1. Report: `.review/pui11b-r2.md`.

Result: Findings 2, Blockers 0, Majors 0. Tests: pass. Verdict: minors only. This was the last round.

- Round 1 blocker 1 (unreadable poster lost): fixed. Re-run in the real sheet: empty form, true line, typed details
  sent once after the tap, nothing before.
- Round 1 major 2 (card remounted on a new turn): fixed. The builder's new tests fail on the round-1 code and pass on
  the fix; my probe saw one read across three Asks, correct order and no key warning.
- Minor 1: the builder's "read once" count in `links-sheet.test.tsx:237` is always 0 in fixture mode, so it proves
  nothing (behaviour is right).
- Low 2: heading "Check what we read" sits above "I can't read images yet" on the empty form.

Tests run: package builds pass; `vitest run src/features/ask/anywhere` 238 passed (238); typecheck pass; eslint pass.
Not run: `shots-pui11.mjs`, device, live API; database tests (none touched).

Files changed: `.review/pui11b-r2.md`, `.handover/pui11b-rev2.md`. No code changed; throwaway probes were removed.

## Founder said

Nothing.
