Round: 2
Findings: (draft, review in progress)
Blockers: ?
Majors: ?

Draft. Scope: `git diff 78abba33..ee572458` on oracle/pdes01. Findings so far, still being checked:

1. [major] packages/ui-web/src/styles/kit.css:21 and :86. Under Reduce Motion, `.tn-root * { animation: none !important }` also cancels the new `tn-show` step, so the v1 web button spinner stays at `opacity: 0` for good. `apps/web/app/layout.tsx` puts every page in `.tn-root`. Being verified in a browser.
2. [minor] Both web Buttons swap the icon for the hidden spinner at 0 ms, so the icon vanishes and the label moves at once, before 300 ms.

Tests: not run yet
Verdict: fix needed (draft)
