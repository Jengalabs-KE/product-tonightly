# Hand-over: pex32 rev1 (review round 1)

Status: finished
Model: opus. Effort: high.
Branch: claude/pex32-rev1-a1-1re5cq, from origin/oracle/pex32 (8837586). Report: `.review/pex32-r1.md`.

## Result

Verdict: fix needed. 7 findings: 0 blockers, 1 major, 4 minors, 2 lows. Tests: pass.

- Major: sensitive targets are learned from ordinary Nairobi listings. On the scratch database, a save teaches an ethnic-community organiser, a party organiser, a church-run organiser, and the tags "praise" and "maandamano". The word list is the only guard on free-text subcategories and organiser names.
- Minors: the tagged-Take-then-save case (judged within doc 20 part 6, but cheap to close); the guard trigger checks consent but not the switch (seen history can be stored with the switch off); a stored target that becomes sensitive is still served until the next re-learn; an Ask's area is matched across all cities.
- Lows: `affinity_of` does not check the account is live; doc 20 says owners write their own hides and follows.

## Round 1 earned (decision 144 (6))

- "Done when" with a test per edge case: yes. The build brief's "Done when" names a test for each case, and each has a unit, database or pgTAP test.
- Tests and lint run, with the output pasted: yes. `.handover/pex32-build2.md` pastes the unit, database, SQL, typecheck, lint and turbo results, plus the API runs on the old base and on main.
- Self-check against the brief, with known limits: yes. It is in the build hand-over, with "Known limits" and "Noticed" lists.

## What ran

Scratch PostgreSQL 16.15 under /var/tmp/pex32rev1-pg, port 5181, outside the repo. It had PostGIS 3.4.2, pgvector 0.8.0 built from source, pgTAP 1.3.2, stand-in auth, realtime and vault schemas, and the roles anon, authenticated and service_role. All 59 migrations applied in order, pex32 last.

- vitest test/affinity.test.ts: 34 passed. vitest test/db/affinity.test.ts: 34 passed.
- pex_affinity_test.sql: 84 ok. b25_001_rights_test.sql: 14 ok. 001_coverage: 1496 ok. 006_data_rights_retention: 70 ok. 012_deletion: 47 ok. None failed.
- Not run: the full suites, the API tests, and 015_b09_api_test.sql.

Nothing was fixed (review only). No change to main. No GitHub Actions.

## Founder said

Nothing.
