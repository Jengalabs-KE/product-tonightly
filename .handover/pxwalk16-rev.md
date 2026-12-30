# pxwalk16-rev hand-over

Status: finished

Ran as: the model the brief set, effort high as the brief names; the session cannot confirm its own setting. The name is left out, so that no AI vendor or tool is named in a file. No helpers.

## Result

May `80aff2bae` land: **yes**. Blockers 0, majors 0, minors 4. The report is `.review/pxwalk16-r1.md`.

1. Finding 3 is called closed already. It is closed only for a web build with no fixed site address. Example data only.
2. Two leftovers with scripts off are in the hand-over but have no row in the register.
3. The contact message also shows as a mouse tip with scripts on.
4. The row for finding 12 leaves out the website's takedown policy page and the terms' source.

## What changed

Two files only: the report and this hand-over. No code, no register.

## Tests run

- Website tests: `# tests 49` `# pass 49` `# fail 0` `# cancelled 0` `# skipped 0`
- Whole website build: `0 errors` `0 warnings` `0 hints`, `15 page(s) built`; lint exit 0
- Browser form checks: 12 `ok`, 0 `FAIL`
- Accessibility scan: `No WCAG A/AA problems found.`
- `tests/unit`, two store files: `Test Files  2 passed (2)`, `Tests  82 passed (82)`
- Web, three files: `Test Files  3 passed (3)`, `Tests  16 passed (16)`
- Web app build: exit 0, twice
- New tests without their change: nine changes taken out one at a time, `# pass 7` `# fail 1` each time; the three new browser checks fail on the source of `main`

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. No test or preview server is left.

## Known limits

- The host's handling of a plain form post was not tested.
- Findings 11, 12, 16, 17 and 18 were read in the code, not tried. So was finding 6; its spacing was not measured.
- One browser only, no real phone, no large text.

## What is left

- Put the ready rows of the report in `docs/OPEN-ITEMS.md` when landing.
- A short check of the privacy lines changed in `pxterms2-fix1`. I found no record of one.
- The assigned branch name does not follow the repository's branch-name rule. Push only to it was the instruction, so it was kept.
