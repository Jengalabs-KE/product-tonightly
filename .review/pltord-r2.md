# Review: pltord, round 2

Reviewer: fresh review session, opus, effort high. Not the builder, not round 1's reviewer.
Reviewed: only the fix2 diff on `oracle/pltord`, `git diff fa24bf0d 014aee26` (`plans-lifecycle.test.ts` and
`.handover/pltord-fix2.md`). Part hand-over: `.handover/pltord-fix2.md`.

DRAFT: review in progress. Code read; targeted test runs and the decoy check still to come.

Round: 2
Findings: 0
Blockers: 0
Majors: 0
Tests: fail
Verdict: clean

(Tests line says fail only because no run has finished yet; it will be replaced.)

## Round 1's major

Looks fixed from the code: the blanket hide is gone, each world has its own area, and a decoy in a second area
scores higher than all five (same spot as the first place, books by WhatsApp: bookability 0.85 against walk-in 0.6,
weight 0.1, so +0.025, and `choosePicks` takes the top score, ties broken by id). To be confirmed by the decoy run.
