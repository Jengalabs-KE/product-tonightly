# pt2-rev hand-over

Status: finished

Ran as: opus, effort high (as set in the brief).

## Answer in one line

The tester privacy check is not ready to land: no blockers, ten majors, nine minors. Its advice not to invite real people yet is right.

## What changed

- New: `.review/pt2-r1.md`.
- This hand-over. Nothing else: the document, the code and `STATUS.md` were not touched. The local merge was not pushed.

## The majors, in short

- The notice (both languages) leaves out people with the plan link, records we keep after deletion, outside services, and that calling a venue yourself is a real booking. Parts of it are not true for a friend who joins by link.
- The data table misses crews, booking approvals, review fingerprints and what the phone app keeps on the phone (with a trusted contact's number).
- Step 4 of the deletion steps names the wrong button: "Can't make it" does not pass the plan on.
- The web and phone delete screens make an untrue promise that the document does not list.
- Section 31(5) of the Act (impact assessment reports sent in 60 days before processing) is missing. It could set the date of the first tester. For the advocate to confirm.

## Gaps fixed by work not yet on main

- PF37a fixes one listed gap (the M-Pesa number on an open split) and part of another (review photos never posted). The rest stay open.
- PF37b is already on main and fixes none of them. No separate `pf37b-fix1` branch exists.

## Tests run

- Migrations: `applied 129`, no errors; PF37a's migration on top, no errors.
- Database tests on main: 006 `ok=70`, 009 `ok=15`, 012 `ok=49`, b30 `ok=52`, pf23 `ok=18`, ps11 `ok=28`; `not_ok=0` in all.
- Database tests with PF37a: 006 `ok=70`, 012 `ok=49`, b30 `ok=52`, pf37a `ok=35`; `not_ok=0` in all.
- A made-up deletion run on both, rolled back each time.

## Done when

- Claims checked against the code on a local merge with `origin/main`: yes.
- Notice and consent words, English and Swahili, checked against the app: yes. A fluent Kenyan speaker must still read the Swahili.
- Legal points marked for the advocate, nothing called cleared: checked. Nothing is called cleared; some points outside section 5 lack the mark (finding 13).
- Each cited rule checked on its official page: yes, in the Data Commissioner's copies.
- No steps to exploit an open fault in the review: yes.
- Listed gaps fixed by PF37a or PF37b: yes, a table in the review.
- `.review/pt2-r1.md` written with the report lines: yes.

## Known limits

- The live staging server was not looked at.
- Kenya Law pages could not be read, so later changes to the law are unchecked.
- API, web and phone suites were not run: only a document changed. Screen findings were read in the code, not tapped.

## What is left

- A fix round on the document, then a second check.
- Code fixes for later: clear the phone's saved data at sign-out (finding 6), and correct the delete screens' words (finding 10).
- `docs/legal/00-kenyan-rules-register.md` K9 and `dpia/README.md` need section 31(5) added (finding 9).

## Founder said

Nothing typed in this session beyond the brief.
