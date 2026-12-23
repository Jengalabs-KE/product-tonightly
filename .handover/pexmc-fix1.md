# pexmc-fix1 hand-over

Run: pexmc-fix1-a1. Model: sonnet (claude-sonnet-5-6). Effort: medium.
Branch: oracle/pexmc-fix1-a1. Commits only, nothing pushed.

Status: started (waiting for the orchestrator's "go on" to run the tests)

## Founder said

(nothing yet)

## Where it stands (kit update needs a quiet server, so no test has run yet)

- Code for findings 1 to 4 written and committed (8b5c4db20). New tests: `services/discovery/tests/test_partner_moves.py`.
- origin/main merged (b31b34a46), conflicts solved as the report says.
- Still to do: show the new tests fail on the old code (399468e2c, copied to the run folder), run the
  tests on the merged tree, admin typecheck and lint, finish this note.
- Test database `tonightly_pexmc_fix1` exists on the local stack: drop it at the end.
  Python: `$JL_RUN_DIR/venv`.
