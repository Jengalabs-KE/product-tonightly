# pr1 fix2 hand-over

Status: finished
Branch: oracle/sob-pr1 (from origin/oracle/pr1, current origin/main merged in)

## Done

- DECISIONS #51: Instagram session custody. Nilay accepts that agents on jenga-cloud can reach the session he logs in (no separate machine, Docker and sudo stay), and the Computer Misuse Act and Meta/WhatsApp account risks. Question and both answers quoted ("ni need to protect", then "no need"). Logging in stays his own step.
- Blocker (custody rule b): plan/21, plan/19 and the DPIA state that rule (b) is NOT met and was accepted under #51. No-cost measures kept: file owned by the job user, mode 600, never committed, never printed in logs, start check refuses otherwise.
- Major (pdwmc): policy table "off until Q1", blocked by robots (`Disallow: /w/`); added to Q1 and the plan/19 Nilay row. Q1 option A no longer claims Commons could collect (Wikimedia's own Robot policy says obey robots.txt).
- Major (DPIA 5A vs 1 and 4): sections 1 and 4 say what #46/#51 changed; the Instaloader job is the only logged-in collection; Computer Misuse Act row for logged-in collection and a founder Meta/WhatsApp account row added; risks recorded as accepted, with mitigations (slow rate, stop on block, kill switch, 24 h takedown).
- Round 2 minors 4 to 10 and low 11: all fixed in plan/21 and plan/19.
- Review round 3 (one reviewer, report only): 0 blockers, 1 major, 10 minors. The major and minors 2 to 10 are fixed in this commit.

## Left

- Round 3 minor 11: older merge commits on oracle/pr1 (from before this part) name branches with a vendor prefix (decision 146). History was not rewritten (no force-push). Land with a squash merge and a clean message.
- Fable pass for plan/21 sections 6 and 7 is still owed (from round 1).
- Only Nilay: confirm whether his Instagram account administers the Meta business portfolio or the WhatsApp booking number; answer Q1 to Q3 in plan/21; log in to Instaloader himself when he chooses; advocate's view on the Computer Misuse Act and keyed-hash positions.
