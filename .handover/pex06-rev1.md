# Hand-over: pex06-rev1 (review of the partner email drafts, round 1)

Status: finished

Model and effort: fable, high.

## What I did

Reviewed `origin/oracle/pex06-emails-mac` at 95b90247 (tip not moved) against plan row 131.06, decision D1 and repo rule 1.
Ran the three commands and the read-only merge test; checked each claim in the drafts against `plan/` and `docs/product/`.
Wrote `.review/pex06-r1.md`. Changed nothing under review, sent nothing, pushed nothing (this session commits only).

## Verdict

**Fix needed.** Round 1: 10 findings, 0 blockers, 3 majors, 5 minors, 2 low. Tests: pass.

The three majors, all wording:

1. Drafts say Plansy is already in use ("Groups of friends in Nairobi use us..."). The beta opens 1 Mar 2027; `ops/messages/claim-it-free.md:25` forbids this line.
2. The four "ticketer" drafts are not the plan's four ticketers (Ticketsasa, Mookh, Quicket, Hustlesasa). Draft 03 is for a venue and 04 for a promoter; nothing says which draft goes to which company.
3. The permission ask ("written permission to use the event facts") does not say we would read their public pages or which facts, so a yes would not clearly cover the reader. This matters most for Mookh (D1).

For the merge seat: the merge into `origin/main` (now 7cf1cff0) is clean, but fix first. After the fix, one targeted check of findings 1 to 3.

## Tests run (in `../pex06-under-review` at 95b90247)

```
$ timeout 900 python3 ops/tools/opscheck.py validate
OK: 8 data files checked, 0 problem(s)

$ wc -w ops/messages/partner-feeds/0*.md
 136 01-ticketer.md
 138 02-ticketer.md
 148 03-ticketer.md
 143 04-ticketer.md
 145 05-listing-guide.md
 143 06-malls.md
 143 07-culture-centres.md

$ grep -r -n -E '@|\+?[0-9]{9,}' ops/messages/partner-feeds/
(no output: no match)

$ git merge-tree --write-tree origin/main origin/oracle/pex06-emails-mac
824a2ee7fffbc5158d15008e72f31aba0425ae19   (one tree id, no conflict)
```

## What is left or risky

- The drafts must not be sent as they are: findings 1 to 3 would reach a partner as fact.
- Not checked: Kenyan law on unsolicited commercial email (flagged only, finding 6); any partner's real terms or contact route; whether a Plansy business mailbox exists; whether the link-out module can count per partner.
- `origin/main` moved from be34fb64 to 7cf1cff0 during the review; the merge test was run against the new tip.
- Step 0's "push" was a commit only, as this session's rules say; the orchestrator reads this folder.
- The side worktree `../pex06-under-review` was removed at the end.

## Founder said

nothing
