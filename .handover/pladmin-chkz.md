# Hand-over: pladmin, targeted check 3 (part chkz)

Status: finished
Model: Opus 5.5, effort high
Branch: claude/pladmin-chkz-a1-kfffup (base 4f9ba19a, oracle/pladmin after fixg)

## Founder said

nothing

## Result

Report: `.review/pladmin-c3.md`. Check 3: fixed 1, still open 0. Tests: pass, for the tests I ran myself.

- Round 2 major 1 (the browser suites never run): FIXED. The evidence is the pasted server runs: queue e2e
  13 passed (fixe and fixf), collections spec 5 passed (fixf, with fixg's spec change). The spec change checks
  for an audit row from this click, not just a longer wait. Test 4 still requires exactly one publish audit row
  for this run's new collection id. I did not run the browser suites myself: there is no Supabase stack in the
  cloud.
- Rights test: run with the collections SQL loaded, 99/99. Without it, 99/99. Red before, with the old line.
  Only the six collection actions are newly open to the service key. anon and authenticated still run no
  `admin_%` function. Two grant probes were both caught.
- Collections vitest: 78/78 on a clean database. I reproduced fixf's 19 failures with one leftover
  `new-this-month` row, the row the e2e flow leaves behind. That makes them a test-isolation gap, not a fault
  in the fix. Logged as a minor in the report's Notes.
- typecheck and lint: exit 0.

## Files changed

- `.review/pladmin-c3.md` (new)
- `.handover/pladmin-chkz.md` (new)

No product or test code was changed. The temporary copy of the old rights test was deleted before any commit. The
throwaway Postgres cluster and the stand-in SQL live only in this container and my scratchpad. No CI was run.
