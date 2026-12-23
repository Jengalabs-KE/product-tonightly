# Review: stack-1224d (test run before landing)

Commit tested: `7debf0ce3f` (`oracle/stack-1224d`), checked out exactly.
Compared with: `43482c62a0` (base) and `origin/main` at `d08d1609e0`.
Code, workflow files and settings: not changed. Temporary test edits were made in throwaway copies and undone.

**Verdict: RED.** One web test fails, and it points to a real fault on the web night page.
**The commit that breaks it: `81f9c1eee` (nightfacts: into stack d).**

## Passed:

Count lines as printed.

| Part | Count line |
| --- | --- |
| Type check and lint (admin, agents, api, contracts, mobile, notify, ranking, web, whatsapp-gateway, root) | `Tasks: 24 successful, 24 total` |
| pgTAP (`supabase test db`) | `Files=73, Tests=5807` / `Result: PASS` |
| apps/admin `test:db` (own copy of the database) | `Test Files 10 passed (10)` / `Tests 250 passed (250)` |
| apps/admin unit | `Test Files 19 passed (19)` / `Tests 200 passed (200)` |
| apps/api, default run | `Test Files 159 passed (159)` / `Tests 2191 passed \| 10 expected fail (2201)` |
| apps/api whatsapp | `Test Files 10 passed (10)` / `Tests 88 passed (88)` |
| apps/api ask | `Test Files 16 passed (16)` / `Tests 125 passed (125)` |
| apps/api consents | `Test Files 1 passed (1)` / `Tests 31 passed (31)` |
| apps/api takes | `Test Files 11 passed (11)` / `Tests 143 passed (143)` |
| apps/api advisory | `Test Files 3 passed (3)` / `Tests 39 passed (39)` |
| apps/api freshness | `Test Files 2 passed (2)` / `Tests 20 passed (20)` |
| apps/api seen | `Test Files 2 passed (2)` / `Tests 20 passed (20)` |
| apps/api editorial | `Test Files 1 passed (1)` / `Tests 6 passed (6)` |
| services/agents | `Test Files 54 passed (54)` / `Tests 2685 passed (2685)` |
| services/notify unit | `Test Files 15 passed (15)` / `Tests 278 passed (278)` |
| services/notify database | `Test Files 8 passed (8)` / `Tests 116 passed (116)` |
| services/notify SQL checks | `total 27 checks, 0 failed, 0 files with problems` |
| services/whatsapp | `Test Files 29 passed (29)` / `Tests 870 passed (870)` |
| packages/contracts | `Test Files 27 passed (27)` / `Tests 362 passed (362)` |
| packages/ranking unit | `Test Files 18 passed (18)` / `Tests 353 passed (353)` |
| packages/ranking database, with one trigger off (see failure 3) | `Test Files 10 passed (10)` / `Tests 138 passed (138)` |
| phone (apps/mobile) | `Test Files 142 passed (142)` / `Tests 2180 passed \| 2 skipped (2182)` |
| web first-screen check | `Budget kept.` |
| admin `db-apply.sh`, twice, and again after the failed un-apply | passed |
| `pwfix_01_event_spot` and `pwfix_history_01` steps, twice in a row | passed |

First screen of the plan page `/plans/[planId]`: 297.2 KB of 300.0 KB (base and main: 297.0 KB).

## Failed:

### 1. Web: the night page lost the "can't be booked" note. New in this stack. Blocker.

`Test Files 1 failed | 171 passed (172)` / `Tests 1 failed | 2597 passed (2598)`

Test: `app/(consumer)/night/_tests/night.test.tsx` > "a real venue in the friends' test says it can't be booked, in place of asking you to call it".

```
AssertionError: expected ' The plan Saturday dinner Sat 5 Dec B…' to contain 'message or call the venue yourself'
```

- Base `43482c62a0`: `Tests 49 passed (49)` for this file. Main: `Tests 48 passed (48)` (main does not have this test).
- At `bf6b732db` (the commit before): `Tests 49 passed (49)`. At `81f9c1eee`: `1 failed (1)`.

Two things are wrong:

- **Real fault.** `NightView.tsx` now writes the booking line with `bookingWords(card)`, which never reads `card.venue.bookingNote`. The note is still loaded (`load.ts`, `card.ts`) but never shown. This is in the booking block that was settled by hand. I changed a copy of the test to use a plan with no booking. The page then said "No table is booked. To book one, message or call the venue yourself." for a venue that sends "Booking isn't available in this test. You can still save this and plan it." and has no number.
- **Old assertion.** The first line of the test uses a plan that is already booked. The new, intended wording for that is "The table is booked for 7pm." So the test also needs a plan with no booking for that line.

### 2. The new consent database step cannot be run twice. New in this stack (`360e6abe8`, pxcons2).

`20261224060100_pxcons2_01_consent_order.sql`: the first run passes, the second fails.

```
ERROR:  column "seq" of relation "consents" already exists
```

The same happens on a database built from base and then updated, and on a database built from all the steps. The file does not exist on base or main. The normal migration runner applies each step once, so this does not break a normal deploy. It does fail the "twice in a row" check in the brief.

### 3. Ranking database tests cannot load their made-up data. Already on main.

Head: `Test Files 8 failed | 2 passed (10)` / `Tests 3 passed | 135 skipped (138)`.
Base and main: `Test Files 8 failed | 1 passed (9)` / `Tests 2 passed | 135 skipped (137)`.

```
error: insert or update on table "menu_items" violates foreign key constraint "menu_items_menu_id_fkey"
```

Likely cause: the trigger `pf18_menus_keep_removed` silently skips menus of removed places, but the loader still inserts their items. With that trigger off in a throwaway database, head passes 138 of 138 and base passes 137 of 137.

### 4. Ranking SQL rights checks: 2 of 299 fail. Same on base and main.

`total 299 checks, 2 failed, 1 files with problems` (`b25_001_rights_test.sql`)

```
not ok 3 - no role has any right on a ranking table (reads go through the functions)
not ok 14 - B25 adds nothing the app roles can call in public or private
```

### 5. Admin `db-unapply.sh` stops with an error. Same on base and main.

```
ERROR:  cannot drop function private.admin_keep_removed_children() because other objects depend on it
DETAIL:  trigger pf18_menus_keep_removed on table menus depends on function private.admin_keep_removed_children()
```

## Not run:

- services/warehouse tests: the test image would not build here (`pip install` inside Docker failed). The changed export view is partly covered: `b32_warehouse_test.sql` passed in pgTAP.
- services/ingest, services/discovery, services/payments, services/trust, apps/site, packages core, geo, fixtures, tokens, huddle-engine, analytics, ui-web, ui-native, and `tests/`: not touched by the diff.
- Browser end-to-end tests and GitHub workflows: not asked for.

## Verdict:

**RED. Do not land as it is.** Fix failure 1 (`81f9c1eee`): show the venue's or event's booking note on the web night page, and give the first assertion a plan with no booking. Decide whether failure 2 (`360e6abe8`) needs a repeat-safe step. Failures 3 to 5 are not caused by this stack.
