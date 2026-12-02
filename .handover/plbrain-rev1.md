Status: finished
Model and effort I ran as: opus (Opus 5.5), high
What I did: I reviewed round 1 of plbrain (the Plansy project brain under factory/knowledge) against 9f03198, the builder brief, the repo's sources and the F9 sprint plan. The report is `.review/plbrain-r1.md`.
Result: 10 findings: 0 blockers, 1 major, 6 minors, 3 lows. Verdict: fix needed.
- Major: the places-data department is classed amber, but its review text carries reviewers' names. By the brain's own definition that work is red.
- Main minors:
  - The brain makes up its own data-class definitions instead of using the agency's (decision 36, G35).
  - The curator start date is wrong: it should be part-time from 18 Jan (N-16 via #39), not 1 Feb.
  - "The curator" who proposes brain fixes is not defined.
  - Nothing points agents at MAP.md (CLAUDE.md, and the "start a session" skill).
- Round 1 was earned: the brief has a "Done when" list with tests, the builder pasted the link-check counts, and the self-check and known limits are there.
Tests: pass. My own link check gave 26 links, 274 paths and 1 known problem (START-ON-SERVER.md, flagged by the builder). The grep for personal data and secrets found nothing. Only allowed files changed. The change is docs only, so no code tests apply.
Files changed: .review/plbrain-r1.md, .handover/plbrain-rev1.md
Known limits: I spot-checked about 30 brain facts against their sources rather than every line. I did not check the gates named in rules.md in the code (the builder's limit says the same).
What is left or risky: the builder fixes the major (then the round-2 review), and the minors go to OPEN-ITEMS.md. A follow-up is needed for a MAP.md pointer in the repo's CLAUDE.md, which this part could not touch.

## Founder said
nothing
