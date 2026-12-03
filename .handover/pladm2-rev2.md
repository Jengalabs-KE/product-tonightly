# Hand-over: pladm2 rev2 (review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/pladm2-rev2-a1-npxmqd (from oracle/pladm2 at 553932c)

What I did: reviewed the fix1a diff (`git diff 9ddb62e3 9e303358`) against round 1's findings. Report: `.review/pladm2-r2.md`.

Result: 6 findings, 0 blockers, 1 major. Verdict: fix needed. Tests: pass (every targeted test that could run here).

- Major 1 of round 1 (a curator cannot read the decision trail): fixed in code. The new select-only policy on audit_log opens venue_claims rows to active curator, ops and founder accounts with the second factor, and nothing else. Write rights are unchanged. No contact data is in those rows.
- Major 2 of round 1 (tests not earned): still open. The db suites ran only on the builder's stand-in database and the 4 browser tests have never run. This container has no Docker either. A server part must run the four commands in finding 1 of the report.
- Minors 3 (staff role shown, never service_role) and 6 (note when more than 200 claims wait): fixed, with unit tests.
- Minors 4 (approve without a reason by a forged call) and 5 (claims tests outside the shared configs): left, as briefed. Carried as findings 2 and 3.
- New, low: pgTAP 002 line 78 wording now too broad and no pgTAP check of the new policy; a curator can read the staff user ID on claim decisions via REST; the migration is dated 6 Dec, three days ahead.
- pgTAP 001_coverage test 11 (plan_night, upload_links): confirmed not from this diff. The tables come from b42_01 and the test's list does not name them. Outside this task.

Tests run: install, admin typecheck, lint, test (21 passed), claims unit project (27 passed), browser spec `--list` (4 tests load).
Not run: claims db project, admin test:db, the 4 browser tests (no Docker, no full-migration database here).

No blocker found, so nothing to tell Nilay at once.

## Founder said

(nothing in this session)
