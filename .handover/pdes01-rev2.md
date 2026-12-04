# Hand-over: pdes01 rev2 (review round 2)

Status: finished
Model: opus (claude-opus-5-5), effort: high
Branch: claude/pdes01-rev2-a1-cqr76i

## Result

Report: `.review/pdes01-r2.md`. Round 2 found 7 findings: 0 blockers, 1 major and 6 minors. Tests: pass. Verdict: fix needed.

- Round 1 blocker 1 (web Buttons used hooks): fixed. A production `next build` of apps/web passes, and `/`, `/ask`, `/explore`, `/search` and `/map` render (200) under `next start`.
- Round 1 major 2 (Tag icon): fixed in what users see. The ignored `icon` prop and six callers are left (minor).
- Round 1 major 3 (play motions): fixed, with minors left.
- The new major comes from the fix itself. Under Reduce Motion, v1 `kit.css` turns off every animation inside `.tn-root`, and that also cancels the 300 ms `tn-show` step. So the v1 web button spinner never shows for Reduce Motion users. Seen in Chromium.

## Checks run

- Targeted vitest, ui-web: 750 passed.
- Targeted vitest, ui-native: 731 passed.
- tsc and eslint for both packages: clean.
- Next build plus a server render of five pages.
- Chromium spinner check, with and without Reduce Motion.
- Exact commands are in the report. No full suite, no CI.

## What is next

One targeted fix for finding 1 (and the minors, if the orchestrator wants them), then a single check of that fix.

## Founder said

(nothing typed in this session)
