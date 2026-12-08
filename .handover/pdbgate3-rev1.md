# Hand-over: pdbgate3 review, round 1

Status: finished
Model: opus, effort: high
Branch: claude/pdbgate3-rev1-a1-oyo6ef

Report: `.review/pdbgate3-r1.md`. 6 findings: 0 blockers, 1 major, 3 minor, 2 low. Tests: pass.
Verdict: fix needed.

## Look for, one line each

1. Done when and steps: they hold. Every line has a row or the git output. The exception is the plmon summary,
   which claims more than rows 2.3 and 2.4 show (finding 1).
2. Counts and the main failure: file and test counts match the code at the tested SHAs, and no database test is
   silently skipped. The `wiring.test.ts` cause and window are right: by `ranking.tonight_end`, it fails from
   04:00 to 04:59 Nairobi time. The diagnostic row 0.3c is kept apart from a pass. Findings 2 (the summary states
   the window as observed fact), 3 (0.3a is 32 of 52 API test files) and 5 (a line reference).
3. Monitoring: parts 1 and 3 hold 30 tests, and no part can reach a real alert route, a real backup or the
   `postgres` database. Without part 2, 13 tests of the drill's failure detection ran nowhere, and the summary
   says "part 3 ran instead". This is finding 1, the major.
4. Migrations: the recompute with 7cc048bb matches. Only 20261205160000 sorts before main's newest, and the
   merge-order warnings follow from that.
5. Rules: nothing in the code, the tests or `main` changed. No secrets, personal data or new hosts appear in the
   public repo. The `pnpm install` outside the gate affects no result. Finding 4: the admin database rows do not
   show that `postgres` was avoided. Finding 6: the vendor name appears in the builder's Model line.

Round 1 was earned (decision 144 (6)): the brief has a Done when, the output is pasted, and the self-check with
its limits is there.

## Checks

Ran:
- the two-file `git diff`;
- the `git ls-tree` and `git diff` migration checks;
- ranking `test/trending.test.ts` at fb3d5a0c: 27 passed;
- admin `--project unit test/unit/trending.test.tsx` at fb3d5a0c: 16 passed.

Could not run: any database row, because there is no Postgres container in the cloud and the brief says not to
try. Those rows were checked against the code only.

## Notes for the orchestrator

- Main is now 5da80a5e. pltrend and plmon have landed as new commits (1ec1fc04, da13b75d), and pltrend_01 was
  renumbered to 20261206130000. This gate covers the tested SHAs only, not what landed.
- No earlier attempt branch existed, so nothing was copied over.

## Founder said

(nothing)
