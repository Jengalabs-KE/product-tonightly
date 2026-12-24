# pxwaoff: WhatsApp off in Settings reaches everyone we know on WhatsApp

Status: finished
Model: opus (Opus 5.6), effort medium
Started from `oracle/pxcons2` (b4a3149e4) with `main` (d08d1609e) merged.

## Founder said

(nothing)

## What changed

1. **WhatsApp off, and news and offers off, now reach people who came in by writing to us** (`whatsapp/jobs.ts`). The `contact_off` and `marketing_off` jobs withdraw for the app's link and for every number in `whatsapp_contacts` with this account. The same holds after off in Settings and then START.
2. **On again works for them too** (`contact_again` in the same file). Without this they would have stayed off after a new yes. The number gets back only the yes that a no in the app took from it. No link is made. A STOP still stands until START.
3. **The clean-up counts the same people** (`consents/cleanup.ts`): numbers in `whatsapp_contacts` whose latest gateway answer is a yes. A number that is also linked counts once. The line "linked WhatsApp numbers" is now called "WhatsApp numbers still on". One line added to `docs/ops/CONSENT-CLEANUP.md`.
4. **`putMyWhatsapp` and `deleteMyWhatsapp` try again when the database breaks a deadlock** (`whatsapp/routes.ts`). Before, the person got an error (503).

No migration. The clean-up ran with `--delete` only inside its own tests, on a local test database with made-up people.

## Tests

Local PostgreSQL 17 (Supabase in Docker). The full suite was not run, as briefed.

**New tests on the code from before**

- `whatsapp/test/consent-race.test.ts`: `Tests  6 failed | 14 passed (20)`. The six: a booking changes after a no (wrote to us; off then START), the app's own switch, news and offers, and the two deadlocks. The new STOP test passed before too; it guards the change.
- `test/contract/consent-cleanup.test.ts`: `Tests  1 failed | 5 passed (6)`. That run failed on the new line name. Run again with the old name, it fails for the right reason (counted 1, expected 2): `Tests  1 failed | 5 skipped (6)`.

**With this change**

- All of `whatsapp` in the API: `Test Files  10 passed (10)` `Tests  95 passed (95)`
- Consents, clean-up, order, save race, switch (`test/contract/consent*`): `Test Files  4 passed (4)` `Tests  41 passed (41)`
- Consent unit tests: `Test Files  1 passed (1)` `Tests  31 passed (31)`
- WhatsApp without a database: `Test Files  3 passed | 1 skipped (4)` `Tests  20 passed | 9 skipped (29)`; the skipped file on a scratch database: `Test Files  1 passed (1)` `Tests  9 passed (9)`
- WhatsApp service (not changed): `Test Files  29 passed (29)` `Tests  870 passed (870)`
- Database tests, all passed: `b22_whatsapp` 1..111, `optout_p1_links` 1..80, `pex_affinity` 1..150, `001_coverage` 1..1909, `006_data_rights_retention` 1..70, `012_deletion` 1..49. The other database tests were not run: no SQL changed.
- Type check of `api`: clean. Lint of the changed folders: clean.

## Done when

- The off jobs also withdraw for numbers in `whatsapp_contacts`: yes.
- The clean-up counts the same people: yes.
- `retrying` around both routes: yes.
- For both ways in, a no and then a booking change sends nothing, and a yes again sends: yes, failed first.
- All WhatsApp and consent tests, database tests, type checks: yes, as listed.

## Known limits

1. **1:1 plans on WhatsApp (`services/whatsapp/src/people`), found by reading, not tested.** Within 24 hours of the person's last message, that flow sends plain messages, and those are not checked against the consent. So after off in Settings its updates can still go out until the 24 hours end. STOP does end them. This flow is off in staging and production unless `WA_PEOPLE_FLOW=1`. Fix it before switching that on. Open question for Nilay: should off in Settings also end a plan the person started, as STOP does?
2. "On again" restores only the account's current number. An older number of the same account is turned off, and stays off.

## Left

- Landing by the orchestrator. The migration from pxcons2 (`20261224020700_pxcons2_01_consent_order.sql`) comes with this branch; its number is given at landing.
- Limit 1 above.

## Line for STATUS.md

> pxwaoff: turning WhatsApp, or news and offers, off in Settings now also reaches people who came in by writing to us on WhatsApp, and on again brings it back. The clean-up counts them. Open: 1:1 plans on WhatsApp do not check the consent inside the 24-hour window (flow is off in production).
