# Review: pui02 (web shell on the v2 kit: nav), round 2

Reviewed: the fix diff `d214e445..71c5e739` on `oracle/pui02` (part fix1). Reviewer: a fresh session, not the builder, not round 1, not the fixer. Report only; nothing was fixed.

Draft: the page weight check is still running. This file is updated when it ends.

Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [low] apps/web/src/consumer/test/nav.test.ts:179 The guard "the shell does not ship the newer kit's icon map" only flags `Icon`, `ICONS`, `*` and `default` imported from `@tonightly/ui-web/v2`. Any other v2 component that draws an icon (for example `TabBar`, `SearchField`, `EmptyState`, `PlaceCard`) pulls in the same 50-icon map, and the test stays green. The test's name promises more than it checks; the real guard is still `weight.spec.ts`. Fix: say in the test that it checks the direct imports only, or list every v2 value import a consumer file may use (today only `TABS`) and fail on anything else.
Tests: pass
Verdict: minors only

## Round 1's findings

- Finding 1 (major, page weight): fixed (see below; weight measurement pending).
- Finding 2 (minor, "/" in a field inside a web component): fixed.
