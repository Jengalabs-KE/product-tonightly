# stack-j: four checked pieces put together

Base: `origin/main` at `9da3f1079`. One squashed commit for each piece, then one for these notes and the status.

## What is in

| # | Commit | Piece |
| --- | --- | --- |
| 1 | `00911872e` | Takes lists belong to one account (phone) |
| 2 | `1e075b059` | pxanyage2: store age rating. Food first, bars only when asked for, casinos, betting and strip clubs kept out |
| 3 | `71f6c89c1` | pxnightline: a night card test waits for the right text (test only) |
| 4 | `19f6d055d` | pxidec: "I decide" fixes, with the report of their check |

Nothing was left out. Pieces 2 to 4 started from an older main; only their own changes were taken. This was checked file by file: apart from the points below, each piece changes the same lines here as on its own branch.

## Clashes, and what was kept

| Where | Clash | Kept |
| --- | --- | --- |
| `STATUS.md` (2, main) | Entries in the same place. The only clash Git reported | Every entry |
| Phone `plan/__tests__/screens.test.tsx` (2, 4) | Both change it, in different places. Git joined it | Both |
| Places routes, Tilly's `router.ts`, two snapshot files, phone plan test (2, main) | Both sides changed them. Git joined them | Both. Their tests pass |
| Database step of piece 2 (main) | It replaces two database functions and one read rule. Main has not changed them since the branch began | Piece 2's, which hold all that main's have |

`STATUS.md` and `docs/OPEN-ITEMS.md` were compared line by line with main and every branch. No line is missing. The status entry that piece 4's notes asked for was added.

In the notes the pieces brought, model names and the vendor part of branch names were taken out. No piece touches `/privacy/` or `/privacy/app/`, so the role and data-label on their cells are as on main.

## Database steps

One: `20261224080000_pxanyage2_01_kept_out`. It kept its number, which is after main's last. The other pieces have none.

- It would have stopped on a second run, at its three triggers. It is now safe to run again.
- On a filled database (1359 made-up people, 439 plans, 1096 places, 89 events) it ran three more times. No place or event changed, and the structure stayed the same as a clean build.
- With its triggers taken out and one listed casino put in, the first run hid the casino and the second changed nothing.

**Order of release:** database, then API and notices, then web, website and phone. The API must be live before the next phone build: today's API refuses a time answer that carries a version.

## Counts

By the rule of 22 December only the changed parts and those beside them were run, plus all database rules. Each API group had its own database.

| What | Result |
| --- | --- |
| Database rules (pgTAP), all 76 files | 5871 ok, 0 not ok |
| API contract tests, in two halves | 585 passed (44 files), 618 passed (44 files) |
| API top-level tests, guests, privacy | 512 passed (38 files) |
| API integration, scenarios | 268 passed, 9 expected fail (24 files) |
| API modules | ask 179, advisory 39, takes 154: all passed |
| Ranking | unit 380, database 140 passed; SQL checks 299, 0 failed |
| Notices | unit 292, database 126 passed |
| Tilly's finder, ask words, saved needs | 332 passed (8 files) |
| Importers, whole, with database tests | 1166 passed |
| Web: visitor pages, guest pages, plan, session | 2079 passed (143 files) |
| Web first-screen check | 67 pages measured, 0 over 300.0 KB. The plan page is the biggest: 298.8 KB |
| Phone: ask, explore, event, me, place, store pictures | 919 passed (56 files) |
| Phone: takes, night, onboarding, plan, search, thing, u1 | 792 passed, 2 skipped, **2 failed** (50 files). See below |
| Phone against the real API | 7 passed (2 files) |
| Shared parts, web and phone | 1405 / 1367 passed |
| Contracts / core / tokens | 378 / 6 / 22 passed |
| Store text, store age and the other unit tests | 172 passed (19 files) |
| Website, with `app-privacy` | 39 passed, after a build |
| Type checks | api, web, phone, website, contracts, core, tokens, agents, ranking, notices, ui-web, ui-native: no errors |
| Lint of every changed code file | no errors, but for one line in the importers that main has too |

## Three phone tests that fail now and then

Each failed once here, while other suites ran at the same time. Each has passed in every other run.

| Test | Failed | Then |
| --- | --- | --- |
| Night: "a Square up row highlights and keeps its size" | once | passed in 12 runs. Piece 3's notes saw the same failure on an older main |
| Onboarding, `lostAnswer`: "is not called saved while a change is still on its way" | once | passed in 12 runs. Piece 3's notes saw another test of this file fail |
| Thing: "an event's Plan this starts a plan with the event" | once | passed in 5 runs |

- No piece changes these three tests. Pieces 2 and 3 change other tests in the night and thing files.
- They were run side by side with main, also on a loaded machine. **Neither side failed again, so it is not shown that main fails them too.** They look like short waits that run out on a busy machine.

## Failures that main has too

| What | Here | Main |
| --- | --- | --- |
| `services/whatsapp` build | Fails on a folder setting, 2 errors | The same 2, built again today |
| Importers lint | 1 line too long in `test_wikiviews_db.py` | The same 1 |

On the way, five website tests failed only because the website had not been built yet. After a build all 39 pass.

## Not run

- The rest of the web and phone suites, the console, WhatsApp, payments, and the other API modules.
- A real phone, browser journeys, and the full CI run. Tilly was tried on her written rules only.
- Nothing was loaded anywhere.

## To know at landing

- **For Nilay:** is alcohol "Frequent" (18+) or "Infrequent" (13+) in Apple's form? See `docs/product/27-store-age-rating.md`.
- **Fix soon:** "we have no dinner plans" now finds nothing (minor 1 of `.review/pxanyage2-chk3.md`).
- **Before "I decide" is switched on in production:** a postponed event can still be put "on" (finding 3 of `.review/pxidec-chk.md`).
- The other open minors are in those two reports. They were not added to `docs/OPEN-ITEMS.md`, as the brief did not ask for it.
- No switch changed. Parties, WhatsApp and "I decide" stay off.
- The plan page has 1.2 KB left before its limit.

## Verdict

**Ready for the merge session.** All four pieces are in. No failure was traced to them; three phone tests failed once each on a busy machine and are listed above.
