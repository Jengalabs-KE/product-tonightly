Status: finished
Model and effort I ran as: Opus 5.5, high
What I did: walked checklist areas 6, 7, 8, 9, 11 and 12 on staging at 393x852, light and dark, with made-up people and one test plan; wrote 40 numbered findings (6 blockers) to docs/product/audits/2026-12-08-team-review-areas-6-12.md.
  Wrote the six Feedback cells ("Team review (8 Dec): ...") and tracker rows TR1 to TR10 ("Team review: ...", Not started) into the Plansy review checklist, editing directly. Nothing else in the doc changed.
  The checklist had no earlier "Team review" text in these areas, so I reviewed all of them (no double work).
Files changed: docs/product/audits/2026-12-08-team-review-areas-6-12.md (new), .handover/ps05-build.md
Wiring files touched: none
Tests run and result:
  - curl -s http://127.0.0.1:5180/_api/health: {"ok":true,"database":"ok",...}. Port 5188 from the brief answers 404: on this server 5188 is another session's sign-in container (pladm2fix1-auth). Staging's front door (plansy-staging-front-1) is on 5180, so I used 5180.
  - git diff --name-only origin/main...HEAD: only the report and this hand-over. (Against the local `main` ref the list is huge, because that ref in this worktree is stale at bec2148e, 29 Nov. The branch was cut from origin/main cee1baed.)
  - Re-read the checklist (rev 38) after the edits: the six cells and TR1 to TR10 are there; Verdict cells and the F1 to F22 rows are unchanged.
  - No test suites, builds or type checks (documents only).
Self-check against the brief:
  - One heading per area: the report has 6 "## Area" headings (6, 7, 8, 9, 11, 12).
  - Light and dark: each area section says "light and dark" for what was walked; admin and the phone Take composer say why they were not walked.
  - The six Feedback cells start with "Team review": confirmed by the re-read.
  - New tracker rows marked "Team review", no existing row or verdict changed: confirmed by the re-read (only my rows and the six cells changed since rev 35).
  - Findings are numbered, with severity, screen, what a user sees, what to change and related F/T: checked in the report tables. Walked on screen and read in code are kept apart: only partly met in round 1 (code-only claims were not tagged); fixed in ps05-fix1 with "(read in code)" tags.
  - Hand-over says finished and is committed: this commit.
Known limits:
  - Admin was not reviewed on screen: it is not part of staging, it needs a staff work-email sign-in, and no claim could be sent to check there.
  - The phone Take composer was only read in code (no phone app on staging); no Takes exist on staging to read.
  - Build seen: staging runs 81a3c740 (7 Dec 13:13), which is on main. Main has five later app commits; from the code none fixes a finding (stated in the report).
  - The odd letter gaps on the older-font screens were seen in headless Chromium only; the report asks for a check on a real phone.
What is left or risky:
  - Test data on staging made by using the app: three made-up people (+254 000 805 101/102/103: "Amani Test", "Baraka Test", "Chebet Test"), plan "Team review drinks" (bf8b4f85-...) for 8 Dec 9:30pm, a settled split with made-up M-Pesa number 0700 000 000, one Location consent on. The venue claim failed, so no claim exists. No venue was called, messaged or booked.
  - TR numbers are new; plan/17 and plan/19 do not list them yet.

## Founder said
nothing
