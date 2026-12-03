# Review: pui01, round 2

Reviewed: `git diff a6f0b2af..2215d9bc` on `oracle/pui01` (fix round 1, part fix1). Report only; nothing was fixed.
Work in progress: tests and the browser measurement are still running.

Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [minor] packages/ui-native/src/v2/structure.tsx:135 The field is a fixed `height: 44`, and the kit's `Text` scales with the phone's text size. On iOS at the larger accessibility sizes (from "AX L", font scale about 2.14) the one line is 22 × 2.14 ≈ 47 high and spills past the top and bottom of the pill. It does not wrap any more, so the fix did not make this worse (before, the 40 high field broke one size earlier and the line also wrapped). Found by reading the code; not run on a phone. Fix: `minHeight: 44` on the field instead of `height: 44`, so it grows with the text.
Tests: pending
Verdict: minors only
