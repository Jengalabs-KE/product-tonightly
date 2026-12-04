# pex43 rev2 hand-over

Status: finished
Model: opus, effort: high
Branch: claude/pex43-rev2-a1-ytw0fg

Review round 2 of pex43 (Ask on the web calls Tilly). Report: `.review/pex43-r2.md`.

## Result

- Findings 1, blockers 0, majors 1. Tests: pass. Verdict: fix needed.
- Round 1's major is **not fixed**, only its first part. The heading "Tilly's pick" now matches F-2 line 24.
  Lines 27 ("My pick: "), 37 (case-sensitive "Checked"; not named in round 1), 43 ("Directions to ...") and 52
  ("Nothing in our listings matches all of that yet.") of
  `apps/web/src/consumer/e2e/specs/f02-home-and-ask.spec.ts` still cannot pass against the page.
- The apostrophe change breaks nothing else: only f02 and `test/ask-page.test.ts` look the heading up.
- This was the build's last round. The open major needs one follow-up part with the f02 spec in its file list
  (the report gives the line changes), then f02, weight and lowend-layout run against the real API and seeded
  database.

## Tests run

- `vitest run test/ask-page.test.ts test/ask-tilly.test.ts`: Test Files 2 passed (2), Tests 56 passed (56).
- `@tonightly/web` typecheck and lint: clean.
- Built `fixtures`, `geo`, `payments`, `ui-web` with pnpm directly (turbo could not spawn here). Build output is
  not committed.
- Browser e2e specs not run (need API and seeded database). No GitHub Actions.

## Founder said

(nothing typed in this session)
