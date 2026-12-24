# pxanyage2-chk3: third and last check of the age-rating branch

Status: finished
Ran as: the model the brief set, effort high, as the brief set them. The session cannot confirm its own effort setting. No helpers.
Kind: review. Nilay typed nothing here.
Branch: `product-tonightly-review-e4wius`

Report: `.review/pxanyage2-chk3.md`

## Result

Blockers 0, majors 0, minors 5. Tests: pass (2 advisory tests fail, and the same 2 fail on `origin/main`)

**Land it.** "No bars" and the like now leave bars out. Supper clubs come through from the web. The five failing tests pass.

Fix soon after landing: "we have no dinner plans" now finds nothing, where it found food before. The brief says small wording cases are minors, so it does not hold the branch.

## What changed

- Merged `pxanyage2-fix2-p63m3t` (`bdeff8d09`) with `origin/main` (`b474be546`). No clash: main was already inside it. The merge is `d57a10323`.
- Wrote the report and this file. No product file was changed.

## Tests run

| What | Result |
| --- | --- |
| API, whole, on a database (4 parts) | `620 passed (620)`, `521 passed, 5 expected fail (526)`, `710 passed, 4 expected fail (714)`, `586 passed (586)` |
| API ask, database | `179 passed (179)` |
| API advisory, database | **`2 failed, 37 passed (39)`**; on main: `2 failed, 37 passed (39)`, the same 2 |
| API takes, seen, editorial, whatsapp, freshness, consents | `154`, `20`, `6`, `108`, `20`, `31 passed` |
| agents, whole | `2885 passed (2885)` |
| ranking, unit and database | `380 passed (380)`, `140 passed (140)` |
| ranking, SQL checks | `total 299 checks, 0 failed, 0 files with problems` |
| database rules, whole | 75 files, 5846 checks ok, 0 not ok. One file hit a deadlock while two ran at once; alone it passed, 21 ok |
| importers, whole, with database tests | `1166 passed` |
| notify, unit and database | `292 passed (292)`, `126 passed (126)` |
| core, contracts, tokens | `6`, `378`, `22 passed` |
| store text and store age | `82 passed (82)` |
| web, whole | `2836 passed (2836)` |
| phone, whole | `2480 passed, 2 skipped (2482)` |
| ui-web, ui-native | `1405 passed (1405)`, `1366 passed (1366)` |
| type checks | clean: every app, package and service that has one |
| lint | clean: ranking, and the agents and ask folders this fix changed |

My first API run gave false failures: three parts ran at once and shared one counter of made-up phone numbers. I stopped it and ran the whole API again, each part with its own database and counter. The numbers above are from that second run.

## Done when

- Fix hand-over and second check read: done.
- Branch merged with main and pushed, each clash named: done, no clash.
- The two majors closed: yes.
- The failing tests closed: yes, all five.
- "No bars" and the like exclude: yes. A few rarer wordings still do not (minor 2).
- Plain asking finds: yes.
- Tests of changed packages and type checks: done.
- Report written: done.

## Known limits

- Tilly was tried on her written rules only. There was no model key.
- The real place data was not looked at.
- The web first-screen check was not run again. This fix changed no web file.
- The merge brings in branch names that the repository's naming rule does not allow, and so does this session's own branch. I pushed only there, as told. Rename when it lands.

## What is left

1. The orchestrator lands the branch with its database step, `20261224080000`: database first, then API and notices.
2. Minor 1 of the report, then minor 2.
3. Nilay chooses Frequent or Infrequent for alcohol in the store forms.
