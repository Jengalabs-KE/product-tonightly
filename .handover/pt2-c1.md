# pt2-c1: tester privacy check, check of the fix, round 2

Status: finished

Ran as: opus, effort high.
Checked the pt2 fix branch (ends `pt2-fix1-swrhbj`, `ef8c6748b`) on a local merge with `origin/main` at `f086470a8`. The merge was not pushed.

## Answer in one line

Not ready to land: 0 blockers, 2 majors, 5 minors. Nine of the ten round 1 majors are closed, and number 6 is closed only in part.

## What changed

- `.review/pt2-c1.md`: the review.
- `.handover/pt2-c1.md`: this file.

Report only. Nothing was fixed.

## The two majors

1. When the organiser removes a friend who joined by link, the friend's first name and amount stay in the bill split until the plan is deleted. The new notice and the deletion steps say the name goes.
2. The browser keeps the usual spend and areas from sign-up, a list of plan links opened, and plans made without an account. The document and the link friend's notice miss them. The last two came to `main` with PF27, after the fix was written.

## Tests run

Only documents changed, so no project suites were run.

- Document: `paths 46 missing []`, `bad table rows []`, `sec1 rows True sec6 rows True`
- Notices: `9 9 brackets 5 5 numbers True` and `8 8 brackets 4 4 numbers True`
- Major 1, on a throwaway Postgres 16 with made-up data:
  `after organiser removes the friend||Testfriend|50000`
  `after the plan is deleted|||50000`

## Done when

- Are all ten majors closed with claims that match the code: checked. Nine yes, number 6 in part.
- Do English and Swahili say the same: yes, by a reviewer's reading. A fluent Kenyan speaker must still read them.
- Is anything described that helps someone exploit an open gap: no in the files. One older commit on the branch says more, so land the files as one new commit (finding 5).
- Did the fix add a new wrong claim: yes, one (major 1).
- `.review/pt2-c1.md` written with the report lines: yes.

## Known limits

- The live staging server was not looked at.
- Screens were read in the code, not tapped.
- The full database could not be built here: no Docker and no map extension. Major 1 was shown with the real migration on small stand-in tables.
- The Swahili lines suggested in the review are drafts.

## What is left

- Fix round 2 for the two majors and the minors. All are small text changes.
- The orchestrator decides how to land the branch, and whether minor 7 counts as a major.

## Founder said

Nothing typed in this session beyond the brief.
