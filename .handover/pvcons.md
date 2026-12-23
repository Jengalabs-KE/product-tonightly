# pvcons: a consent and the save that needs it are one step

Status: finished
Model and effort: opus, medium. Started from `origin/main` at f4032ee60. Not reviewed yet.

## What changed

After a withdrawal nothing more is saved, also when the save and the withdrawal arrive together.

How: one database lock per person and consent. A save shares it, a new answer takes it alone. `latestConsent()` now takes the lock, so any save that checks with it in its own transaction is safe. No migration, no contract change.

One commit per item:

1. **2681df644, allergies, diet and faith.** The check and the save were in two transactions. Now one. A withdrawal also clears the diet and allergies kept in each Plan. Before, they stayed in the table (unused). Other limits stay.
2. **1f534c287, the start point.** On main the check was already in the save's transaction, but without a lock, so the race was still open. Also, saving any other limit wrote the old point back. Both are closed from the withdrawal's side, by locking the person's Plans first. `plans/routes.ts` is not touched.
3. **de35ec245, location checks and Takes.** A location check had its consent read in another transaction. Now one. A withdrawal also deletes the saved checks (they were kept up to 7 days). A Take can no longer get "was there" proof once the withdrawal is in.
4. **0e99ba5fe, WhatsApp number.** The job that links a number did not look at the consent. If it failed once and ran again after the withdrawal, it linked the number again. Now it reads the latest answer first.

## Every place in apps/api where a save needs a consent

| Place | Consent | Result |
| --- | --- | --- |
| `users/routes.ts:118`, saved `:126` (food, health, faith profile) | sensitive_profile | fixed |
| `plans/routes.ts:637`, saved `:666` (start point) | location | fixed, file not touched |
| `plans/routes.ts:643`, saved `:666` (a Plan's diet and allergies) | sensitive_profile | fixed, file not touched |
| `takes/takes.ts:561` (location check) | location | fixed |
| `takes/takes.ts:89` (visit proof on a Take, new and edited) | location | fixed |
| `whatsapp/jobs.ts:194` (number linked for updates) | whatsapp_reminders, marketing | fixed |
| `users/routes.ts:149` (taste pick) | personalisation | already right: `lockPersonalisation`, and the triggers in migration `20261207120500_pex_07`; `consent-switch.test.ts` passes |
| `ranking.affinity`, `ranking.item_seen` | personalisation | already right: trigger `pex32_only_with_consent` in `20261207121000_pex_05`, line 114 on |
| `takes/takes.ts:326`, `:388`, `:396` and `system/uploads.ts:167` (Take photo on the place page) | tick on the Take | already right: the tick is saved with the photo, edits lock the Take, the copy is kept only `and share_consent` |
| `night/album.ts:138`, `submissions/routes.ts:238`, `places/photos.ts:98` | tick in the same request | already right: no earlier answer is read |
| `guests/routes.ts:385-408` (guest limits) | tick in the same request | already right by reading: the guest row is locked first. Not tested here, file owned by others |
| `contact_matches` | contacts | nothing writes it yet. The first writer must call `requireConsent` in the save's own transaction |

## Shared files changed

- `consents/switch.ts`: new `lockConsent` and `readConsent` (no lock, for requests that save nothing). `latestConsent` now locks.
- `consents/routes.ts`: `recordConsent` takes the lock, clears more, and tries again up to 5 times after a deadlock or a new Plan.
- `consents/test/switch.test.ts`: "other types take no lock" became "every answer takes its own lock before it is stored", because the rule changed.

## What files owned by others need

- `plans/routes.ts` (`putNeeds`): nothing now. Better later: write only the fields that were sent. Then a withdrawal need not lock Plans.
- `plans/close.ts` and `guests/`: nothing.

## Tests run

Real local PostgreSQL 17 (Supabase in Docker). Each race test is 40 to 120 rounds. All 12 new database tests failed first.

- New, `consent-save-race.test.ts`: before `Tests  7 failed (7)`, after `Tests  7 passed (7)` (4 full runs)
- New, `takes/test/consent-race.test.ts`: before `Tests  3 failed (3)`, after `Tests  3 passed (3)` (3 full runs)
- New, `whatsapp/test/consent-race.test.ts`: before `Tests  2 failed (2)`, after `Tests  2 passed (2)`
- API beside them (people, consent-switch, plan-rules, plans, limits-pt38, no-leak, sc-04, sc-19): `Test Files  8 passed (8)` `Tests  71 passed | 3 expected fail (74)`
- Takes (takes, photo-consent, trust): `Test Files  3 passed (3)` `Tests  47 passed (47)`
- WhatsApp (routes, review-fixes, notify-outbox, consent-race): `Test Files  4 passed (4)` `Tests  35 passed (35)`
- Consent unit tests, no database: `Tests  30 passed (30)`
- Typecheck of apps/api and lint of the changed folders: clean.

The full suite was not run, as briefed.

## Done when

- "for each place a test runs the save and the withdrawal at the same moment, many times, on a real local PostgreSQL": yes, for each place marked fixed. Places marked already right got no new race test.
- "no value is left after a withdrawal": yes for those places, 0 rounds with a value left. Two older gaps outside these saves are below.

## Known limits and what is left

1. **A signed-in person can still write `user_sensitive` straight to the database (PostgREST), with no consent check.** Policy `user_sensitive_own`, `20261130100100_b08_02`, line 353. This needs a migration, so I stopped there. It is the old B08 item in STATUS.md. Matching ignores such a row.
2. **Turning off "WhatsApp reminders" in Settings (web and phone) does not unlink the number.** It goes through `/me/consents`, and only `DELETE /me/whatsapp` unlinks. Older gap, found here. Not changed: someone must decide if turning it on again links the number.
3. **`PUT /me/whatsapp` with marketing off does not take an earlier marketing yes back inside the WhatsApp gateway.** Found by reading, not tested.
4. A Take posted with "was there" proof before the withdrawal keeps it.
5. If a yes and a no overlap, the one whose request started last counts, as before.

## Line for STATUS.md

> pvcons: a consent and the save that needs it are now one step (allergies, diet and faith; a Plan's start point, diet and allergies; location checks; Take visit proof; WhatsApp number). Closes the open minor "consent and the write are in separate transactions". Left: direct writes to `user_sensitive` need a policy (migration); the WhatsApp switch in Settings does not unlink the number.
