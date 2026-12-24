# stack-i: five checked pieces put together

Base: `origin/main` at `b474be546`. One squashed commit for each piece, then one for this note and the status.

## What is in

| # | Commit | Piece |
| --- | --- | --- |
| 1 | `ff90cbe02` | pwfix-chk-o: last wording repairs, web and phone |
| 2 | `5efc65b98` | pxrestore: a restore works on the small database container |
| 3 | `79c971127` | pxtillyreds: the advisory tests' stand-in database (tests only) |
| 4 | `f7f23769a` | pxvenueage-chk2: an event keeps its venue's age limit |
| 5 | `b7fdfbcb4` | pxwasettings: the WhatsApp settings are required, no defaults |

Nothing was left out. Pieces 2 to 4 started from an older main; only their own changes were taken.

## Clashes, and what was kept

| Where | Clash | Kept |
| --- | --- | --- |
| **API start with no WhatsApp settings** (1, 5; Git saw no clash here) | Piece 1's "WhatsApp off" routes loaded the WhatsApp settings. Piece 5 refuses to load them without two of them. Joined as they were, **the API would not have started** | Both. The four things a venue can still do with WhatsApp off (read its claims and its booking setting, withdraw, turn off) no longer read any setting. They moved within `whatsapp/routes.ts`; their code is the same. With `WA_WITH_API=1` the two settings are still required |
| `required-settings.test.ts` (5) | It expected the claim route to be missing with WhatsApp off. Piece 1 keeps it, to answer "Claims open soon." | Piece 1's behaviour. The test now expects "sign in first" there, and still expects no webhook and no staff claims route. One start now has none of the settings at all; before, they were given empty |
| `runtime.test.ts` (1) | It turned WhatsApp on without the two settings | The test gets the made-up ones |
| `server-main.ts` notes (1, 5) | Two notes in one place | Both |
| `infra/staging/compose.yaml` (1, 5) | Both pass `WA_WITH_API`: piece 1 to API and worker, piece 5 to the API only | Piece 5's, once. The worker never reads it |
| `staging.env.example` (1, 5) | `WA_WITH_API` was listed twice | Once, with both notes |
| WhatsApp and API `.env.example`, WhatsApp README (1, 5) | Piece 5's "required everywhere" was no longer right beside piece 1 | "Required wherever WhatsApp is loaded" |
| `STATUS.md` (4, 5) | Entries in the same place | Every entry |

`STATUS.md` and `docs/OPEN-ITEMS.md` were compared line by line with main and all five branches. No line is missing.

All other code is the same as on the checked branches. In the notes the pieces brought, model names and the vendor part of branch names were taken out.

## With none of the WhatsApp settings

Tried with the built API, set up as staging, and the built web app:

- The API starts and answers. `GET /venue-claims/open` says `false`. No webhook, no staff claims route.
- Six venue pages opened in a browser at 390 px, signed out: all 200, no page error, no failed call. Only the draft venue terms page speaks of claims, as piece 1's check says it should.
- As a signed-in venue owner, by direct calls: the claim list and booking setting answer, turning off works, and a new claim gets "Claims open soon."
- With `WA_WITH_API=1` and neither setting, the API stops and names both.

## Database steps

One: `20261224070600_pwfix7_01_not_arrived`. The number is the one it had; it comes right after main's last. The other pieces have none.

- It would have stopped on a second run. It is now safe to run again.
- On a filled database (601 made-up people, 270 plans, 35 bills) with the step taken out, it ran three times. People, sign-ins, plans, places, bills and shares did not change. The structure is the same after each run, and the same as a database built from nothing.

**Order of release:** database, then API, then web and phone.

## Counts

By the rule of 22 December the changed parts and those beside them were run, plus all database tests and all WhatsApp tests. Each API group had its own database.

| What | Result |
| --- | --- |
| Database tests (pgTAP), all 75 files | 5846 ok, 0 not ok |
| WhatsApp service | 882 passed (30 files) |
| API module whatsapp | 112 passed (12 files) |
| API module whatsapp offline, with the real SQL | 53 passed (6 files) |
| `tester-codes.test.ts`, named in the brief | 39 passed |
| API: guests, privacy, limits, demo, own bookings, venue guard, route table | 387 passed (22 files) |
| API: integration, scenarios, age limits | 332 passed, 9 expected fail (27 files) |
| API: plans, places, listings, people, sign-in | 485 passed (31 files) |
| API modules | advisory 39, ask 145: all passed |
| Web, whole suite | 2901 passed (220 files) |
| Web: venue pages, with their own settings | 81 passed (8 files) |
| Web first-screen check | 67 pages measured, 0 over 300.0 KB. The plan page is the biggest: 298.8 KB |
| Phone, whole suite | 2507 passed, 2 skipped (163 files) |
| Phone against the real API | 7 passed (2 files) |
| Contracts / agents | 378 / 2747 passed |
| Shared parts, web and phone | 1405 / 1367 passed |
| Staging set-up check (`test-staging.sh`) | 223 ok, 0 FAIL |
| Monitoring and backup | `test.sh` 91 passed; `test-backup.sh` 100 passed; `test-restore-shm.sh` 17 passed |
| Type checks | api, web, phone, console, contracts, agents, notify, whatsapp, ui-web, ui-native: no errors |
| Lint of every changed code file | no errors |

**Failures on the way, all from this session's own set-up or tests, none from the pieces:**

- `required-settings.test.ts`, 4 cases: new lines written here asked for an answer that needs a database, and that test has none. Changed; `runtime.test.ts` checks the answer.
- `test-backup.sh`, 22 checks: a web server left open here held a port the test then used. With it closed, 100 of 100 passed.
- Phone, 3 files: the installed packages were changed by the comparison with main while the suite ran. After a clean install the whole suite passed. The phone tests against the real API and the ask module also ran again and passed.

## Failures that main has too

| What | Here | Main |
| --- | --- | --- |
| `services/whatsapp` build | Fails on a folder setting, 2 errors | The same 2, built again today |

Main's two red advisory tests ("Let Tilly pick") pass here, by piece 3. No other failure was seen.

## Not run

- The rest of the API tests, the console, notices, ranking, payments and the Python jobs.
- A real phone, and the signed-in venue pages in a browser on the joined code.
- Anything on staging, and the full CI run. Nothing was loaded anywhere.

## To know at landing

- **Before `WA_WITH_API=1` on any server,** set `WA_PHONE_HASH_PEPPER` and `WA_CONTACT_VAULT_KEY` there. Without them the whole API stops, and `deploy.sh` does not check first.
- The run commands in the WhatsApp module's README do not name the two settings yet (minor 4 of `.review/pxwasettings-chk.md`).
- Open minors, none blocking, are in `.review/pwfix-chk-o.md`, `.review/pxwasettings-chk.md` and `.review/pxvenueage-chk2.md`. They were not added to `docs/OPEN-ITEMS.md`, as the brief did not ask for it.
- No switch changed. Parties stay off. WhatsApp stays off.
- The plan page has 1.2 KB left before its limit.

## Verdict

**Ready for the merge session.** All five pieces are in, and no failure from this stack is left. Database first, then API, then web and phone. Parties and WhatsApp stay off.
