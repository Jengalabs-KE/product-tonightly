# pxcons2-p1: a consent turned off and on again keeps the latest answer

Status: finished
Model: opus (Opus 5.6), effort medium
Started from `main` at f58ce8595.

## Founder said

(nothing)

## What changed

Every item was still open on `main`.

1. **A late "news and offers off" job no longer takes back a newer yes.** The job reads the latest answer first, as the WhatsApp "off" job already did (`whatsapp/jobs.ts`).
2. **The latest answer goes by its order in the database.** Each answer now has an order number, `seq`. All 12 queries in the API and the notification service use it, and so does the database's own rule for personal picks. The WhatsApp routes and the WhatsApp worker now take the same lock as Settings before they save an answer, so the numbers follow the order of saving. The WhatsApp gateway's own consent log also loads by order, not by time.
3. **The warehouse no longer records a no as "on".** `personalisation_on` is now the latest answer, and no answer is off. Everyone is exported once more, so an old "on" is replaced.
4. **Off and on again:**
   - WhatsApp on again in Settings links the number again. News and offers on again gives the gateway its yes back. Only what that person had before on that number comes back. A number that was never linked is not linked.
   - For the rest, the screen says what to set again. Phone: Interests (for "New near you" alerts) and voice notes not yet posted. Web: Interests, opening the phone app again for push, and START after a STOP on WhatsApp.
   - The phone's Permissions page has no "Turn on" for notifications, WhatsApp, and news and offers. It now says to use the website.
5. **One-time clean-up of older withdrawals:** `apps/api/src/consent-cleanup.ts`, guide in `docs/ops/CONSENT-CLEANUP.md`. It lists counts and changes nothing. It deletes only with `--delete`. It reads each answer again, under the lock, just before deleting. No deploy, timer or job runs it, and a test checks that. **I ran it only on my own test database.**

## For the landing

- **New migration: `20261224020700_pxcons2_01_consent_order.sql`. Its number is given at landing.** It must run before the new code starts, because the code reads `seq`.
- It numbers the existing answers in the order they were read in until now, so nobody's current answer changes. For that one statement it switches off the table's append-only guard, then switches it on again.
- **One existing database test changed: `pex_affinity_test.sql`.** It stored a "no" dated before a "yes" and then expected personal picks to be on. By the new rule that "no" is the latest answer. The test now checks that nothing is learned until a new yes. Its other checks are the same, and it has one more.
- Two other tests changed only in the order they read (`consents/test/switch.test.ts`, `whatsapp/test/consent-race.test.ts`).

## Choices that are Nilay's (listed, not built)

1. **Typed questions to Tilly after a "no" to the AI helper.** They are still answered. Decide before an AI key is set.
2. **Running the clean-up with `--delete`.** It cannot be undone. List first.
3. **Should a first yes to WhatsApp in Settings link the number?** Today it does not, and no screen in the apps calls the route that links one. The same yes is also given at web sign-in, so linking on it would message more people.
4. **"New near you" for people with no saved interests:** they get none until they save Interests. The website has no Interests page after sign-up, so web-only people cannot do this.
5. **"Not answered yet":** still open from before. The push token, voice note and taste pick are still saved.

## Tests

Local PostgreSQL 17 (Supabase in Docker), all 146 migrations, on my own databases. The full suite was not run, as briefed.

**New tests on the code from before**

- Order and warehouse (`consent-latest.test.ts`): `Tests  7 failed (7)`. "Sent again" had a mistake at that time. Corrected and run again on `main`'s migrations, it fails for the right reason: `Tests  1 failed | 6 skipped (7)`.
- WhatsApp (`consent-race.test.ts`): `Tests  7 failed | 6 passed (13)`. Two of the seven are older tests that failed only because they now read `seq`.
- Web: `Tests  3 failed | 6 passed (9)`. The page test had a wrong button lookup at that time. Corrected and run again with the old page, it fails for the right reason: `Tests  1 failed (1)`.
- Phone: `Tests  2 failed | 1 passed | 56 skipped (59)`
- `pex_affinity_test.sql` on `main`'s migrations: the new check fails.
- The clean-up is a new command, so there was no old code to run its tests on.

**With this change**

- Clean-up, order, plan rules, privacy, guest place, today, wiring, sc-04: `Test Files  8 passed (8)` `Tests  115 passed | 1 expected fail (116)`
- Consent race, consent switch, people, clean-up, order: `Test Files  5 passed (5)` `Tests  49 passed (49)`
- All of `whatsapp` in the API: `Test Files  10 passed (10)` `Tests  88 passed (88)`
- Phone, Me and Settings: `Test Files  6 passed (6)` `Tests  157 passed (157)`
- Web, Me and consents: `Test Files  6 passed (6)` `Tests  21 passed (21)`
- Warehouse, export and build: `13 passed`. I switched off the trigger `pf18_menus_keep_removed` in my own database first, because the made-up world cannot load with it. That fault is on `main` too.
- Database tests that touch consents, rights or the warehouse: all pass on a clean database, among them `001_coverage` 1915, `b32_warehouse` 96, `b22_whatsapp` 118, `pex_affinity` 162.
- The migration on made-up older answers: the order is kept, and the append-only guard is on again.
- Consent unit tests: `Test Files  1 passed (1)` `Tests  31 passed (31)`
- WhatsApp service: `Test Files  29 passed (29)` `Tests  870 passed (870)`
- Notifications: `Test Files  15 passed (15)` `Tests  278 passed (278)`; on the database `Test Files  8 passed (8)` `Tests  116 passed (116)`
- Type check and lint of `api`, `mobile`, `web`, `notify` and the WhatsApp service: clean

## Done when

- Each item has a test that failed first and passes now: yes for items 1 to 4. The clean-up (5) is a new command, so its tests had no old code to fail on.
- No existing test was weakened: yes. One changed with the rule, see "For the landing".
- The hand-over lists what was not reached and every choice that is Nilay's: yes.

## Not reached, and known limits

1. If the database clock steps back by more than an hour, the nightly export can miss an answer until the clock has caught up. It reads by time, with one hour of overlap.
2. Start points in Plans and "Visited" checks are deleted when location is turned off, and nothing on screen says so. I found no screen in the apps that sets a start point.
3. Friend matches: nothing on the server reads contacts yet, so there is nothing to bring back.
4. Older gaps, unchanged: the file of a waiting voice note when its account is deleted; food and health needs written straight to the database after a withdrawal.
5. `fastsetup db create` refuses this repository. I used `apps/api/scripts/test-db.sh` with my own names instead, and dropped those databases at the end.

## Line for STATUS.md

> pxcons2-p1: the latest consent answer goes by its order in the database; a late "news and offers off" job no longer takes back a newer yes; the warehouse records a no as off; WhatsApp on again in Settings links the number again, and the screens say what else to set again. New: a one-time clean-up command that lists first (`docs/ops/CONSENT-CLEANUP.md`), not run. Nilay: when to run it with `--delete`; typed questions to Tilly after a "no"; whether a first yes in Settings links WhatsApp. One migration, number given at landing.
