# PT2: tester privacy check

Status: finished

Ran as: opus, effort medium.

## Answer in one line

Do not invite real testers yet: personal codes (PT1), an answer on registration, the new notice and a person for deletion requests come first. Nilay's eleven yes or no questions are at the end of `docs/legal/19-tester-privacy-check.md`.

## What changed

- New: `docs/legal/19-tester-privacy-check.md`.
- This hand-over. No code, no other document, no `STATUS.md`.

`main` had no tester check. `docs/legal/` stopped at 18.

## What we found that matters most

- The test sign-in is not safe for real people. Personal codes come first.
- After account deletion these stay: an open bill split's M-Pesa number, plan titles and notes, suggestion notes, plan history lines, report notes, messages to friends that name the person, what Tilly understood, the booking helper's memory, accepted event tips.
- Backups are plain full copies kept by count, not by age. A rollback brings deleted people back.
- A friend who joined by link has no way to delete themselves.
- The registration exemption needs turnover or revenue under KES 5 million and fewer than 10 employees, and does not cover "Hospitality industry firms". Whether Plansy is one is for the advocate.
- The Act limits who may hold health data (s.46). So the check asks to keep allergies out of the test.

## Tests run

No project tests: only documents changed, and no test reads the new file.

Checks run:
- A throwaway PostgreSQL 16 with all 129 migrations applied ("applied 129"), made-up rows only, inside a transaction that was rolled back. `private.delete_account` was run and the app's tables were searched before and after. The server was stopped after.
- Every repository path in the document was checked to exist.
- Section and regulation numbers were read in the official copies on the Data Commissioner's site on 22 Dec 2026.

## Done when

- **Every data item names its table or file and its deletion path:** done. Section 1, 34 rows, plus a line for WhatsApp, payments and parties.
- **Every legal statement has a source:** done. Links sit beside each one, with a list under "Sources". Each is marked for the advocate to confirm.
- **The last page is a yes or no list of at most eight lines:** eight lines when written; the first fix round added three, so there are now eleven.

## Known limits

- The live staging server was not looked at. Its real switches, whether the nightly backup is installed, and the country and host are marked to check on the server.
- The throwaway database had an older search extension, so taste-matching columns were stood in for. Booking message rows, guest rows and comments were read in the code, not proven in the run.
- The Kenya Law pages did not open, so later changes to the Act or regulations were not checked. The ODPC copy of the Act is a scan.
- The Swahili is a draft. A fluent Kenyan speaker must read it.
- This is not legal advice and clears nothing.

## What is left

- Nilay: the eleven answers.
- Code fixes, each with its file: section 6 of the document. Lines 1 to 10 are for before testers.
- PT1 should store the tester's yes (`C-TEST-1`). The `consents` table needs a new type for it.
- PF28 must add the notice line on outside AI, and the web ask, before it goes on.

## Lines for shared files (not edited here)

`STATUS.md`:

> PT2 done (22 Dec 2026): tester privacy check in `docs/legal/19-tester-privacy-check.md`. Not cleared for real testers yet; eleven yes or no questions wait for Nilay.

`docs/legal/README.md`, file table, after row 18:

> | `19-tester-privacy-check.md` | Privacy check for the first 20 testers: data list, notice (English and Swahili), deletion steps, registration question, mismatches with the code | Founder, advocate |

`plan/24`, suggestion: move LB3 (registration) from "Beta" to before PT6.

## Founder said

Nothing typed in this session beyond the brief.
