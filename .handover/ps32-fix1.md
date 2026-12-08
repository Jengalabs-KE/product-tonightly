Status: finished
Model and effort I ran as: Sonnet, medium
What I did: Fixed the four majors from review round 1 in doc 23 and the legal drafts. P7 now says "Not enforced: kept-Take photos stay public" with the must-builds (including no raw `path` to readers). Paid creator Takes are removed whatever the label; moderation has its own staff-only `hidden_by_report` state with a test row (P9); new photo lines in 03 and 04 are marked not live yet.
Files changed: docs/product/23-review-integrity-and-photo-consent.md, docs/legal/03-venue-terms.md, docs/legal/04-community-rules.md, docs/legal/07-consent-wording.md, .handover/ps32-fix1.md
Wiring files touched: none
Tests run and result: `git diff --name-only <base>..HEAD -- apps services supabase packages`: printed nothing (pass; `origin/main` does not exist in this clone, so I used the base commit 1d400aa). Greps for "not live yet" (03: 1 line, 04: 3 lines), "paid", "not enforced|path", "hidden_by_report": all show the new text. I read the code claims (handlers.ts bucket map, moderation.ts:176-179, takes.ts:312-321, test 012:127-131, migration 151) and they match.
Self-check against the brief:
- P7 says "Not enforced: kept-Take photos stay public" and names the must-builds, raw `path` included: done.
- No line in 23 claims kept-Take photos are deleted today: section 2.4 row now says target vs. today; line 53 credit dropped (open question 7).
- "Paid partnership" for creator lists only; a paid Take is removed whatever the label: done (lines 31, 39).
- Every new photo line in 03 and 04 marked not live yet: done (03 photos bullet; 04 "People in your photos", the Report line, and the table row).
- Moderation has its own state only staff clear, with test: section 3.2 rows, `hidden_by_report`, survives updateTake via a hold record keyed by take and path; row P9 in the enforcement table; 07 note added. 04 does not describe the state, so no change there.
- No code, migration or workflow changed: confirmed.
Known limits: The hold record design (keyed by take and `storage_path`) is a spec for 2.4, not checked against a schema. A new upload at a new path starts without the flag; written as a stated limit. The money-never-changes-reviews lines in 03 and 04 are rules, not photo behaviour, so I did not mark them not live yet.
What is left or risky:
- `docs/legal/01:143` says a kept Take has "no name or photo". That is false today (photos stay public). Needs a fix in the privacy notice (not in my file list).
- Code changes needed in P2 2.4: delete or queue kept-Take photos in the `takes` bucket, change test 012, stop returning raw `path` in `views.ts`.
- `docs/product/05:150` covers paid lists only; no change needed.
- Nilay's choice in open question 7: delete or keep photos on kept Takes.
Blocked on (only if blocked): n/a

## Founder said
nothing
