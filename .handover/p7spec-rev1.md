Status: finished
Model and effort I ran as: Opus 5.5, high

What I did: Round 1 review of `oracle/p7spec` (86901ef) against `main` at b4e373b, for the G0 group loop spec (B49). Report: `.review/p7spec-r1.md`.

Result: 13 findings, 0 blockers, 1 major, 10 minors, 2 lows. Tests: pass (docs only; every added path resolves; no Markdown links added). Verdict: fix needed.

The major: nothing says what happens to Simple-mode picks when the organiser opens the vote ("More options") after sharing. 11 allows it from Plan home. plan/02's vote key lets a pick and a vote both count. So the winner can drop people's picks or count them twice. G1 and G3 would have to ask.

Main minors: plan/03 section 9 still charges venues a fee (against decision 37). plan/02 does not match plan/12 section 6's table and field names. The booking attempt cap now counts holds and self-route taps. The quick re-pick rule is not stated in full. Several scenario rows have no screen in 11. Some timer values are written a second time outside plan/12 1.6.

Round 1 was earned: the brief has "Done when" with checks, the builder ran and pasted the docs checks, and the self-check and known limits are there.

Files changed: `.review/p7spec-r1.md`, `.handover/p7spec-rev1.md`.

## Founder said
nothing
