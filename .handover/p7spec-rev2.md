# Hand-over: p7spec rev2 (review round 2)

Status: finished
Model and effort I ran as: Opus 5.5, high

What I did: Round 2 review of `oracle/p7spec` (4a94fa3) against `main` at b4e373b. I read only the fix diff since round 1 (13ce007) and re-ran the round 1 attacks on it. Report: `.review/p7spec-r2.md`.

Result: 4 findings: 0 blockers, 0 majors, 3 minors, 1 low. Tests: pass (docs only: added paths resolve, no Markdown links added, no `main` change). Verdict: minors only. Under decision 144 this ends review. The minors go to OPEN-ITEMS.md.

Round 1 major (Simple-mode picks when the vote is opened): fixed, and the same in 04 step 5, 11 F-4a and plan/02 (the `votes` row and "Vote values"). Each pick becomes an In of kind `vote` on the same place. There is one answer per friend per place, nobody is counted twice and no pick is dropped. The fix adds no contradiction.

New minors, all at the edges of the fix:
- "More options" after sharing also offers a shape change. The pick rule covers only shape A.
- The kind of a vote that arrives late from a Simple-mode page or a WhatsApp reply is not stated. Fix: the server sets it from `plans.mode`.
- Converting picks in place hides them from the per-mode metrics. Maybe share comes out too low.
- One low: the wording of 04:42.

Files changed: `.review/p7spec-r2.md`, `.handover/p7spec-rev2.md`.

## Founder said

nothing
