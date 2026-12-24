# pxprivtables

Status: finished

Model and effort: the ones the brief set (effort: medium). The model's name is left out: files here name no AI tool.

Branch base: origin/mac/pxeight-fix1. origin/main was already inside it, so the merge changed nothing.

## What changed
- `apps/site/src/pages/privacy/index.astro` (1 table) and `apps/site/src/pages/privacy/app.astro` (5 tables):
  - Under 720 px: no min-width, each row is a block, the first cell is its heading, the other cells sit below at full width with the column's name above each. No nowrap on the first cell.
  - The header row is hidden from sight only. Table, row groups, rows, headers and cells have their roles.
  - Every td has a `data-label` with its column's name. The label is shown with `td::before`, with empty alternative text so it is not read twice where the browser supports that.
  - No word of either notice changed.
- `apps/site/tests/app-privacy.test.ts`: new test for the labels and roles on all six tables.

## Tests run
`node --test --experimental-strip-types tests/app-privacy.test.ts tests/legal-docs.test.ts`

    # tests 20
    # pass 20
    # fail 0
    # skipped 0

`astro check` for the site: 0 errors, 0 warnings, 0 hints. The full suite was not run.
ESLint run on the changed paths exited 0, but it reported ignored files, so treat them as not linted.

Browser check (Chromium, a throwaway script, not committed), both pages, light and dark:
- 320, 375, 414 and 719 px: no sideways scroll on the page or in any table; no cell outside the screen.
- 720 and 1280 px: full-page screenshots identical, byte for byte, to the build without this change.
- axe (WCAG 2.1 A and AA) at 375 px: no violations. The browser's accessibility tree still has the tables, rows, headers and cells.
- Built with PARTIES=on as well: the parties row has its label.

## Done when
- At 320, 375 and 414 px every cell can be read without swiping, light and dark: done.
- At 1280 it looks as before: done (identical screenshots).
- A test checks every td has a label equal to its column's name: done.
- apps/site tests app-privacy and legal-docs pass: done, 20 of 20.
- This hand-over: done.

## Known limits
- The first cell of each row has no visible column name above it: it is the row's heading. It still has its `data-label`.
- The brief says two tables on /privacy/app/ have rows that depend on the parties switch. Only one table row does on this branch (under "What we collect and why"). The other parties text is a list item, not a table.
- Not tried on a real phone, in Safari or with a screen reader.
- The assigned branch name does not follow the `cloud/tonightly-<task>` pattern in CLAUDE.md.

## What is left
Landing by the orchestrator.
