# stack-l-build

Status: finished

Ran as: the model and effort the brief set (effort high). The name is left out, so that no vendor name goes into the repository. No helpers.

Base: `origin/main` at `845407c87`. Kind: build-plus.

## Result

All three pieces are in, one squashed commit each, in the order given. The full record is `.handover/stack-l.md`: clashes, every count, what was not run and the verdict.

**Verdict: ready for the merge session.**

## Founder said

Nothing typed in this session, apart from the brief.

## What changed

- `553eebed3`: a phone's pages belong to the person signed in.
- `925fffcd4`: the Takes feed on phone and web.
- `d6cfd0ac1`: the web app works from whatever address opens it.
- Then one commit: status and these notes.
- The only Git clash was `STATUS.md`. No code file is in two pieces, and no line of code differs from the pieces' own branches.

## Tests run

The brief has a rule for "just the diff" and also names the whole phone and web suites and all database tests. The named ones were run whole. The rest of the repository's tests were not.

```
Phone, whole suite         Test Files  169 passed (169)   Tests  2578 passed | 2 skipped (2580)
Web, whole suite           Test Files  225 passed (225)   Tests  2937 passed (2937)
Web first-screen check     67 measured, 0 over 300.0 KB; plan page 298.9 KB
pgTAP, all                 files 76, 5873 ok, 0 not ok
Staging set-up             exit 0, 223 ok, 0 FAIL
API, required settings     Test Files  1 passed (1)       Tests  14 passed (14)
Agents, fallback chain     Test Files  1 passed (1)       Tests  31 passed (31)
Backup and restore         100 passed, 0 failed
Type checks                web, phone: no errors
Lint                       no errors in changed files
```

## Done when

- One squashed commit for each piece, in the order given: yes.
- Piece 1 at the commit named, only its own changes, neutral words, no report file: yes.
- Clashes settled with both sides' behaviour, and listed: yes, in `.handover/stack-l.md`.
- Every `STATUS.md` and `docs/OPEN-ITEMS.md` entry kept: yes. The first only gained entries, the second was not changed.
- No model or vendor names in commit messages or notes: yes.
- No site address in the repository: none added.
- Parties and other switches unchanged, nothing loaded: yes.
- Whole phone and web suites, tests of other changed parts, all database tests, type checks: yes.
- Failures main also has: no test failed, so main was not run.
- `.handover/stack-l.md` with a verdict: yes.

## Known limits

- Not tried on a phone or in a browser.
- `test-front-door.sh` did not run: Caddy is not on this machine. Its file is unchanged.
- `turbo` was not used; packages were built with `pnpm` directly.
- The branch name was given to this session. It names a vendor, so rename it when it lands.

## What is left

1. Land this, in any order of release.
2. The points under "To know at landing" in `.handover/stack-l.md`.
