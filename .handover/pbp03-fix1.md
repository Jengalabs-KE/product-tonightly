Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the three majors (findings 1, 2, 3) of `.review/pbp03-r1.md` in `docs/product/22-habit-loop.md`, after checking each claim against `policy.ts`, `facts.ts`, `producers.ts`, the migrations, `STATUS.md` and docs 07 and 08.
Findings 4 to 14 are left alone.
Files changed: docs/product/22-habit-loop.md, .handover/pbp03-fix1.md
Wiring files touched: none

Finding 1 (alert budget as built):
- Part 3 "The budget" now states the built rule exactly: an alert goes only if no push or WhatsApp message of any kind went out that local day, and all messages in the last 7 days are under 5. It also uses one of the 3-a-day plan slots.
- Corrected the trigger-section sentence about plan messages and the "Plan messages" budget row. Added a Thursday and organiser example.
- The Thursday slot rule says the 16:00 alert can still fail with `limit` when a plan message blocks it, and nothing is held back or swapped in.
- Rule 3 of "Which alert wins" is marked a change for `pbp99`, with a test. It waits for the answer to the new question 5.
- New question 5 asks whether the caps count alerts only. Question 2 says the count includes plan messages and every other message. "3 a week" is recommended only together with 5(a).
- The never-list row "Too many alerts" and the "What this spec changes" list (10b) also say so.

Finding 2 (missing C-PER answer reads as yes):
- New prerequisite 2 lists all four places (both producers, the `taste_profiles.personalisation` default of true, and `ranking.feed`, which reads that column only). Onboarding writing the taste row without reading C-PER is named.
- One owner: B08 and B37 together, as a gate before any alert or experiment reaches the beta.
- The `thursday_plan` trigger row and the consent table say the Thursday ideas need C-PER to be taste-ranked and are popular picks without it. That is marked as the target and NOT built.

Finding 3 (C-NOT v2 does not exist):
- New prerequisite 1: C-NOT v2 is the first prerequisite, owner B37 (or a new `pbp` row), with advocate review (repo #12, #21).
- `thursday_plan` is marked as unable to reach anyone until then (also noted under the trigger table and the consent table).
- Re-ask rule for a v1 yes and a v1 no is stated and the conflict with the never list ("asked once") and rule 9 of doc 07 is NOT decided. It is put to Nilay (question 6) and the advocate (question 7).
- The P17 purpose change is listed. Advocate questions 6, 7 and 8 added. Items 10a and 10b added to "What this spec changes".

Tests run and result:
- `git diff --name-only 71f43e75ae6a21d4bc6118b4c5e45c8cad17e18a` (run before this file was last edited): `.handover/pbp03-fix1.md` and `docs/product/22-habit-loop.md` only: pass
- `grep -nE "never part of the alert budget|never pushes a plan message|c-not-2|C-NOT v2|P17|coalesce|taste_profiles|ranking.feed|pbp99" docs/product/22-habit-loop.md`: many hits, all read. The first two phrases have no hit except one line (608) that records the earlier draft's error in other words; the old claims are gone (the old wording is gone). Hits for C-NOT v2, c-not-2, P17, taste_profiles, ranking.feed and coalesce are in the new prerequisites, trigger and consent tables, "What this spec changes" and the questions. `pbp99` hits are the rows, rule 3 and questions 4 and 5. I read each.
- `grep -ciE "claude|anthropic|openai" docs/product/22-habit-loop.md`: 0: pass
- No code tests (documents only). No CI run.

Self-check against the brief:
- Built day, week and plan-slot rules stated; no line says an alert is unaffected by plan messages as built behaviour: yes (line 608 only records the earlier draft's error).
- Caps question asked (question 5), question 2 says what the count includes, rule 3 marked as a `pbp99` change with a test: yes.
- Missing C-PER reads as no in all four places, one owner, beta gate, trigger and consent tables say what Thursday ideas are without C-PER: yes.
- C-NOT v2 first prerequisite with owner, advocate review, re-ask rule options for v1 yes and no, P17 change, advocate questions: yes. The v1 no choice is left open on purpose.
- Hand-over says finished, lists each finding, pushed: yes.

Known limits: Prerequisite 2's "popular picks without C-PER" and the exact P17 wording are proposals for the advocate and B08/B37. The code was read, not run.What is left or risky: Findings 4 to 14 are open for later rounds. Nilay must answer questions 5 and 6 and name the owner of C-NOT v2.

## Founder said
nothing
