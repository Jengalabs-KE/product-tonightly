# pxbookterms-chk: check of the venue terms record

Status: finished
Model: the one the brief set (its name is left out of the repository). Effort: high (as the brief sets)
Branch: `pxbookterms-chk-review-d61sqm` (the name the session was given)

Result: **0 blockers, 1 major, 3 minors. Tests: pass.** The report is `.review/pxbookterms-chk.md`.

## What changed

- The branch `pxbookterms-venue-terms-uv52dv` (`5d9c7fbaa`) is merged here with main (`1c6f4ed8b`), as `d42eca402`. No clash, also when main moved by 8 commits during the check.
- Added: the report and this file. No code was changed by this check.

## The major

While the terms are a draft, "Get a new code" on a claim from before the switch writes a new row that names `VT-1` and holds a yes to booking requests. It turns nothing on. It was so before this change, and the change missed it. The fix is small and is in the report.

## Tests run (on the final merge)

- API, WhatsApp module: `Test Files  12 passed (12)`, `Tests  107 passed (107)`
- API, neighbours: `Test Files  8 passed (8)`, `Tests  230 passed (230)`
- Database (SQL) tests: `Files=75, Tests=5842`, `Result: PASS`
- WhatsApp gateway: `Test Files  30 passed (30)`, `Tests  882 passed (882)`
- Contracts: `Test Files  30 passed (30)`, `Tests  378 passed (378)`
- Web, venue pages: `Test Files  16 passed (16)`, `Tests  116 passed (116)`
- Phone, `reportClaim`: `Test Files  1 passed (1)`, `Tests  14 passed (14)`
- Admin, unit: `Test Files  23 passed (23)`, `Tests  226 passed (226)`
- Type checks (api, web, whatsapp, contracts, mobile, admin): no errors. Lint on the changed files: no findings.

## Done when

- Merged with main, each clash said: yes, there was none.
- Draft, no path stores a version or a yes: **no**, one path does (M1). All others: yes.
- Draft, the plain line shows: yes.
- Final, the version is stored only from a real yes: yes for booking requests; the claim itself does not ask the server for a yes (N1).
- No legal words: yes.
- Nothing else venues need broke: yes, for what was run.
- The query changes nothing and returns no names or contacts: yes.
- Report with the counts and "Tests: pass/fail": yes.

## Known limits

- No real browser and no live data. The full suite was not run.
- `scripts/db-start.sh` still fails on a fresh machine until the network is made by hand. I did not change it.
- An early SQL run failed because I ran it on a database the API tests had already filled. On a clean database every file passes.

## What is left

- Fix M1, with a test that fails first, then a short check of it.
- N1 and N2 before the terms switch is turned on.
- The founder: N3 (the tick box on the public site), and whether staff may still record a yes given by phone or email.
- `STATUS.md` was not touched, so the landing session can add its line without a clash.
