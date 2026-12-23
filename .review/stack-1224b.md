# stack-1224b: test run before landing

Commit tested: `d081db35e7346f79061610e1f809d2eb290d8793` (the head of `origin/oracle/stack-1224b` at the time),
on base `91a1692cc6` (stack-1224a). Plain `main` for comparison: `d08d1609e0`. Report only; no code, workflow or
setting was changed.

Run on 23 December 2026 in a cloud container: Node 22.24.0, pnpm 12.23.0, the repo's local database stack
(Postgres 17), made-up data only.

**The stack is green. The one failure is old: it is the same on the base and on plain main.**

## Count lines

| Part | Database | Result |
| --- | --- | --- |
| Type check, 9 packages and what they need | none | `Tasks: 15 successful, 15 total` |
| Lint, the same 9 | none | `Tasks: 15 successful, 15 total` |
| API, `test/**` (all of it) | `stk_api` | `Test Files 155 passed (155)` `Tests 2164 passed \| 10 expected fail (2174)` |
| API module: advisory | none | `Test Files 3 passed (3)` `Tests 39 passed (39)` |
| API module: ask | `tonightly_b28` | `Test Files 16 passed (16)` `Tests 125 passed (125)` |
| API module: consents | none | `Test Files 1 passed (1)` `Tests 31 passed (31)` |
| API module: editorial | none | `Test Files 1 passed (1)` `Tests 6 passed (6)` |
| API module: freshness | none | `Test Files 2 passed (2)` `Tests 20 passed (20)` |
| API module: seen | `tonightly_seen` | `Test Files 2 passed (2)` `Tests 20 passed (20)` |
| API module: takes | `tonightly_b30` | `Test Files 11 passed (11)` `Tests 143 passed (143)` |
| API module: whatsapp | `tonightly_b22` | `Test Files 10 passed (10)` `Tests 82 passed (82)` |
| Admin unit | none | `Test Files 18 passed (18)` `Tests 197 passed (197)` |
| Admin `test:db` | `stk_admin` (migrations and seed) | `Test Files 9 passed (9)` `Tests 242 passed (242)` |
| Web | none | `Test Files 165 passed (165)` `Tests 2580 passed (2580)` |
| Phone | none | `Test Files 142 passed (142)` `Tests 2165 passed \| 2 skipped (2167)` |
| Phone to API (`test:api`) | `tonightly_mobile_it` | `Test Files 2 passed (2)` `Tests 5 passed (5)` |
| Notify unit | none | `Test Files 15 passed (15)` `Tests 278 passed (278)` |
| Notify `test:db` | `tonightly_b24` | `Test Files 8 passed (8)` `Tests 116 passed (116)` |
| Notify SQL checks | `tonightly_b24` | `total 27 checks, 0 failed, 0 files with problems` |
| WhatsApp service | none | `Test Files 29 passed (29)` `Tests 870 passed (870)` |
| Nairobi listings scraper | none | `69 passed in 17.16s` |
| Contracts | none | `Test Files 26 passed (26)` `Tests 359 passed (359)` |
| Agents (it reads API and service source) | none | `Test Files 53 passed (53)` `Tests 2673 passed (2673)` |
| Repo checks (`tests/`) | none | `Test Files 1 failed \| 25 passed (26)` `Tests 1 failed \| 393 passed \| 4 expected fail \| 48 todo (446)` |
| pgTAP (`supabase test db`) | the stack's `postgres` | `Files=73, Tests=5798` `Result: PASS` |
| `infra/staging/test-staging.sh` | none | 215 `ok`, 0 `FAIL`, exit 0 |
| Web first-screen check | none | `First screens: 63 measured, 0 over 300.0 KB; biggest /plans/<id> at 297.0 KB.` |

The plan page has 3.0 KB to spare.

### `plans-late-close.test.ts`, with the clock moved (test process and database together), database `stk_late`

| Nairobi time | Result |
| --- | --- |
| 24 Dec, 11:00 | `Test Files 1 passed (1)` `Tests 34 passed (34)` |
| 24 Dec, 18:00 | `Test Files 1 passed (1)` `Tests 34 passed (34)` |
| 24 Dec, 23:30 | `Test Files 1 passed (1)` `Tests 34 passed (34)` |

The clock was put back after the three runs. The file also passed inside the full API run (about 01:00 Nairobi).

## Every failure

One: `tests/unit/visible-name.test.ts > the old name is not shown to anyone > no line of screen text, message,
template or store copy says it`.

`AssertionError: expected [ …(6) ] to deeply equal []`. The six lines:

- `apps/mobile/src/features/plan/data/remindSheet.ts:5`
- `apps/mobile/src/shell/leaving.ts:13`
- `apps/mobile/src/shell/push.ts:13`
- `apps/mobile/src/shell/push.ts:15`
- `apps/web/src/consumer/session/SessionProvider.tsx:45`
- `apps/web/src/consumer/session/browserKeys.ts:14`

The same six lines fail on `91a1692cc6` and on plain `main` (`Tests 1 failed | 4 passed (5)` on both). They are
storage key names and a comment, already recorded in `.handover/pxmainreds.md` (fault 2). No commit of this stack
causes it.

## For whoever lands it

- **Merge conflict with `main`:** `docs/OPEN-ITEMS.md`. `main` has two commits the stack does not have
  (`eb74b5cd7`, `d08d1609e`). A trial merge (`git merge-tree`) stops on that one file only. The merged result
  was not tested.
- `scripts/db-start.sh` fails when the Docker network does not exist yet (`network supabase_network_tonightly
  not found`). The network was made by hand with the same localhost bind. `.handover/pxmainreds.md` saw this too.

## Verdict

Passed: type check, lint, API (all test folders and all eight module suites), admin unit and database, web, phone, phone to API, notify, WhatsApp service, Nairobi listings, contracts, agents, pgTAP, staging checks, first-screen check, late-close at three clock times.

Failed: 1 test, `visible-name`, which fails the same way on `91a1692cc6` and on plain `main`.

Not run: packages the diff does not touch and nothing above needs (ranking, warehouse, payments, trust, ingest, and the other shared packages' own tests); the marketing site; browser and phone end-to-end tests; `test-staging.sh --build` (no images built); `test-front-door.sh`; `pnpm build` of the whole repo (the WhatsApp service build is a known fault on `main`); the merge with `main`; GitHub Actions.

Verdict: GREEN. The stack breaks no test. One old failure and one docs merge conflict remain.
