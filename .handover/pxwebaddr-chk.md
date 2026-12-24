# pxwebaddr-chk

Status: finished

Ran as: the model the brief named, effort high. Branch: `pxwebaddr-chk-inhkxa` (the one this session was given; its prefix breaks the branch naming rule).

**Verdict: fix needed, one small thing.** 0 blockers, 1 major, 4 minors. The report is `.review/pxwebaddr-chk.md`.

- **Major:** the branch makes one existing web test fail (`brand-assets.test.ts`, "the metadata blocks carry no old name"). It passes on `main`. The product text is fine; the test looks for a name the branch changed.
- **Minors:** two in the staging guide, one in the web READMEs, and one to settle before production (nothing makes a production build name its address).

## What changed
Only this file and `.review/pxwebaddr-chk.md`. No product file. The merge was local and is not pushed.

## Tests run
- Full web suite on the merge with `738877d76`, in three parts:
  ```
  Test Files  1 failed | 74 passed (75)     Tests  1 failed | 722 passed (723)
  Test Files  74 passed (74)                Tests  1166 passed (1166)
  Test Files  74 passed (74)                Tests  1024 passed (1024)
  ```
- Changed folders and venue pages on the merge with the newer `main` (`845407c87`):
  ```
  Test Files  1 failed | 137 passed (138)
        Tests  1 failed | 2012 passed (2013)
  ```
- Web type check and lint: clean on both merges.
- `test-staging.sh`: exit 0, 223 `ok`. `test-front-door.sh`: exit 0, 17 `ok`.
- First-screen check: `67 measured, 0 over 300.0 KB`.

## Done when
- **Checked against `origin/main` on a local merge, not pushed:** yes.
- **Sign-in, cookies and origin rules:** checked, right.
- **No address a visitor can fake ends up in shared links or server calls:** right. A made-up host shows only in that caller's own answer.
- **Front door routing in `infra/staging`:** right.
- **Build once, open by two addresses, sign in by both:** done with four addresses, two plain and two https.
- **Tests of the changed files and type checks:** run. One test fails, the major above.
- **Fix nothing; findings in `.review/pxwebaddr-chk.md`:** done.

## Known limits
- The Docker images were not built. The build ran with the same settings outside Docker.
- No real public link was used. A local https proxy stood in for it.
- Chromium only. The Playwright suites and API database tests were not run.

## What is left
- Fix the major, then land. The minors can follow.
- When landing, `STATUS.md` clashes with `main` at `845407c87`: keep both entries.
