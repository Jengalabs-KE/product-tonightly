# plspriv rev1 hand-over

Status: finished
Model: opus, effort: high
Part: plspriv, review round 1, attempt 1. Reviewed oracle/plspriv at 0b41ba44 against main (85061070).

Report: `.review/plspriv-r1.md`. It has 10 findings: 0 blockers, 0 majors, 6 minors and 4 lows. Tests: pass. Verdict: minors only.

The round was earned under decision 144 (6). The build hand-over has a definition of done with a test for each item, the test and lint results, and a self-check.

Main points:
- The page says voice notes are sent to a speech-to-text provider. Today no recording leaves the phone (finding 1).
- The location wording is not right for visit checks, and the page claims plans use your position for fairness, which the app does not do yet (finding 2).
- The page leaves out the party address and guest RSVPs, and does not cover the web app (findings 3 and 4).
- The page says notifications are kept 90 days, but the statistics store keeps them 24 months (finding 5).
- Account deletion does not work by either route today: the in-app screen calls the wrong API address, and the email address is still blank. This is outside this diff, but it blocks the stores (finding 6).

Blanks for the founder stay visibly blank, and the page names no AI vendor. The test file and the build hand-over do name vendors in their text (finding 9, low).

What ran:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `apps/site/tests/app-privacy.test.ts`: `# tests 7  # pass 7  # fail 0  # skipped 0`.
- `pnpm --filter @tonightly/site typecheck`: 0 errors, 0 warnings, 0 hints (47 files).
- `pnpm --filter @tonightly/site lint`: pass.
- `apps/site/tests/e2e/a11y.e2e.mjs` as written: not run. Its pinned Playwright cannot find a matching browser here. I ran a copy of the script against the installed Chromium instead (`astro preview` on port 5184, stopped after). It checked 36 page views and found no WCAG A/AA problems and no horizontal scroll.

I wrote only the report and this hand-over, and changed no code.

## Founder said

Nothing.
