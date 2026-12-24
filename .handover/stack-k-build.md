# stack-k-build

Status: finished

Ran as: the model and effort the brief set (effort high). The name is left out, so that no vendor name goes into the repository. No helpers.

Base: `origin/main` at `738877d76`. Kind: build-plus.

## Result

Both pieces are in, one squashed commit each, in the order given. The full record is `.handover/stack-k.md`: clashes, every count, what was not run and the verdict.

**Verdict: ready for the merge session.**

## Founder said

Nothing typed in this session, apart from the brief.

## What changed

- Two pieces, then one commit: status and these notes.
- No Git conflict. One file was joined (`Faq.astro`).
- One test line changed, inside piece 2's commit: `consumer.test.ts` looked for the old form of the privacy screen.
- No database step.

## Tests run

```
pgTAP, all                 76 files, 5873 ok, 0 not ok
Web, changed parts         Test Files  45 passed (45)   Tests  624 passed (624)
  before the test fix      Test Files  1 failed | 40 passed (41)   Tests  1 failed | 483 passed (484)
Web, parties, listings     Test Files  5 passed (5)     Tests  59 passed (59)
Web first-screen check     67 measured, 0 over 300.0 KB; plan page 298.8 KB
Phone, me and settings     Test Files  10 passed (10)   Tests  207 passed (207)
Phone, store pictures      Test Files  1 passed (1)     Tests  26 passed (26)
Unit                       Test Files  3 passed (3)     Tests  87 passed (87)
Website                    tests 41, pass 41, fail 0
Website build              15 page(s) built; 0 errors, 0 warnings, 0 hints
Type checks                web, phone, website: no errors
Lint                       no errors in changed files
```

## Done when

- One squashed commit for each piece, in the order given: yes.
- Only each branch's own changes: yes, compared line by line.
- Role and data-label on every privacy table cell: yes, 219 cells in the built pages, and `app-privacy` passes.
- Every clash settled and listed: yes, in `.handover/stack-k.md`.
- Every `STATUS.md` and `docs/OPEN-ITEMS.md` entry kept: yes. The first only gained entries, the second was not changed.
- No model or vendor names in commit messages or notes: yes.
- Parties and other switches unchanged, nothing loaded: yes.
- Tests, with all database tests: yes, by the "just the diff" rule.
- Failures main also has: none found.
- `.handover/stack-k.md` with a verdict: yes.

## Known limits

- Not tried on a phone or in a browser.
- `turbo` does not start here, so packages were built with `pnpm` directly.
- The branch name was given to this session. It names a vendor, so rename it when it lands.

## What is left

1. Land this, in any order of release.
2. The points under "To know at landing" in `.handover/stack-k.md`.
