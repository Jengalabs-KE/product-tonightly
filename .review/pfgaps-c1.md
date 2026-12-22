# pfgaps: check of the fix (round 2)

Checked by a reader who did not write it. Round: 2. Blockers: 0. Majors: 0. Minors: 6.

Both round 1 majors are closed: the delete-account words match what the nightly sweep does, and vote totals are not given to someone who has not voted on an open plan (API, view and live broadcast).

Tests on the merged tree: API 269 passed (22 files touched or beside them), database 003, 015, g2, pt36_pt39 clean, contracts 282, phone plan and settings 146 passed and 2 skipped, web 904, typecheck and lint clean, first-screen check 0 over 300 KB (`/plans/[id]/booking` 299.1).

Open minors:
1. Phone: after your first vote, "0 In · 0 Maybe · 0 Pass" shows until the totals arrive (`plan/ui/parts.tsx`, `screens/Vote.tsx`).
2. With open voting switched on (off by default, no screen uses it), a member can count votes before voting. To be decided.
3. A party that someone has answered stays, cancelled, when its organiser deletes; the delete-account words do not say so.
4. The seat and section notes still say everyone sees counts as votes come in.
5. Stale words: the phone plan README and one test title give the old 3-voter rule, so does `docs/marketing/MESSAGE-GUIDE-2026-12-22.md` (correct before anything is posted), and the site privacy notice draft has the old promises (legal text).
6. On a plan cancelled or expired with no decision, the API still gives counts to someone who did not vote.
