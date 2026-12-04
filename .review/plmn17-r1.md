# Review: plmn17, round 1 (draft, tests not yet run)

Round: 1
Findings: 2
Blockers: 0
Majors: 0
1. [minor] .handover/plmn17-fix1.md:20 Says #5 ("a reason counts as personal by three code families only") is still true on `main`. It is not: `isPersonalReason` in `packages/ui-native/src/explore/model.ts:58` (byte-identical in `ui-web`) counts any reason with no code, or a code not on the `PUBLIC_REASON_CODES` allow-list, as personal. It fails closed. Part `plmn16` was right. Suggested fix: the follow-up part drops #5 from its list; no code change needed.
2. [minor] .handover/plmn17-fix1.md:37 No lint run is shown for the changed package. Suggested fix: run the package lint on the two changed files and paste the output (this review runs it; see Tests).
Tests: (running)
Verdict: (pending)
