Round: 1
Blockers: 0
Majors: 3
Minors: 4
Tests: pass
Verdict: fix needed

# pvcons, first review: consent and saving in one step

Reviewed: `claude/pvcons-concurrent-save-withdrawal-mbrf22` at 8a8219ca2, merged locally with `main` at f4032ee60 (clean, not pushed). While I worked, `main` moved to 01594096b. In `apps/api` that adds only how a Plan's "who is coming" count is read (`plans/card.ts`, `plans/read.ts`), no save and no consent. The merge is still clean, but the tests below ran on f4032ee60.

## Does it meet the must?

"After a withdrawal nothing more is saved, also when both arrive together."

| Save | Consent | Met? |
| --- | --- | --- |
| Allergies, diet, faith (profile) | sensitive_profile | Yes |
| A Plan's diet and allergies | sensitive_profile | Yes |
| A Plan's start point | location | Yes |
| Location check, and the visit proof on a Take | location | Yes |
| WhatsApp number, turned off with `DELETE /me/whatsapp` | whatsapp_reminders | Yes |
| WhatsApp number, turned off in Settings | whatsapp_reminders | **No** (major 1) |
| Voice note | microphone | **No** (major 2) |
| Phone's push token | notifications | **No** (major 2) |
| Taste pick | personalisation | **No** (major 3) |

The food, health and location work is right. The branch makes nothing worse for the person's data. Major 1 is in a save this branch says is fixed. Majors 2 and 3 are older, but the hand-over's list of "every place" misses one and marks the other "already right".

## Majors

1. **[major] `apps/api/src/modules/whatsapp/jobs.ts:198-205`: a number can still be linked after the person turned WhatsApp off in Settings, and it stays linked.** The job reads the answer without the lock, then links the number in a later transaction. The comment says a withdrawal in between brings its own `contact_off` job. Only `DELETE /me/whatsapp` does that. The Settings switch on web and phone uses `POST /me/consents`, which queues nothing. In 60 rounds with both at once, 8 numbers were linked after the withdrawal had been answered. The new race test uses only `DELETE`, so it cannot see this. The hand-over's known limit 2 is the other half: a number linked before the switch also stays, and the gateway still holds a yes. Notices sent through `services/notify` do check the latest answer, so this is about what is kept, not a proven unwanted message.
   Fix: in `recordConsent`, when `whatsapp_reminders` is withdrawn, queue the same `contact_off` job in the same transaction. That closes both halves. Do the same for a `marketing` withdrawal, for the marketing consent only. Turning it on again in Settings can stay as it is. Add a race test through `POST /me/consents`.

2. **[major] `apps/api/src/modules/ask/routes.ts:60` and `apps/api/src/modules/users/routes.ts:163`: two saves that rest on a consent never look at it, and the list misses both.** `docs/legal/08-record-of-processing.md` gives consent as the legal basis for voice notes (P10, C-MIC) and push tokens (P17, C-NOT). After a "no" to the microphone, the API still gives an upload link and stores the voice row (checked). After a "no" to notifications, the stored push token stays, and a new one is still saved (checked). The phone does not cover this for voice: Ask reads an answer kept on the phone (`micConsent.ts:27`), which the Settings switch does not clear (old open item, STATUS.md line 1167). Voice is switched off today and push sends check the consent, so the harm now is small.
   Fix: call `requireConsent` in the same transaction as each save. On a withdrawal, delete the person's `devices` rows and queue their waiting voice notes for deletion. First check what the apps do when someone never answered, so that push sign-up does not break. If this is too much for this branch, give it its own task and correct the hand-over's table.

3. **[major] `apps/api/src/modules/users/routes.ts:143-153`: a taste pick is saved after a "no" to personalisation, and the taste profile is never deleted.** The hand-over marks this "already right". The lock is right, but the save goes ahead whatever the answer is. Only the "use it" flag follows the answer. After a "no", `PUT /me/taste` answered 200 and stored the weights and tags (checked). The Settings line (C-PER) promises that Off "deletes your taste profile within 24 hours". I found no code that deletes `taste_profiles` on a withdrawal. `affinity` and `item_seen` are cleared correctly.
   Fix: do not store the pick when the latest answer is a "no". Delete the profile row on a withdrawal. "Not answered yet" may keep saving at sign-up, but Nilay should confirm that.

## Minors

4. **[minor] `apps/api/src/modules/consents/routes.ts:39`: the new lock on Plans can make an account deletion fail.** A withdrawal of location or food needs now locks every Plan that holds a value. Deleting an organiser's account updates the same Plans in another order. When the two people share two or more Plans, they can block each other. With the timing forced, the deletion failed with a deadlock in 2 of 6 rounds. On `main`'s code it was 0 of 6. With random timing it was 0 of 48. The withdrawal itself always succeeded, because it tries again. The nightly job logs the failed deletion and tries the next night, but the 14-day promise has only one spare night. The nightly job keeps its locks until it ends, so the real window is longer than one deletion.
   Fix: let `putNeeds` write only the fields that were sent (the hand-over suggests this too). Then the withdrawal needs no lock on Plans, and this and minor 5 both go. If the lock stays, let the nightly job try a deadlocked deletion again in the same run.

5. **[minor] same line: a withdrawal can now wait for the whole nightly clean-up.** It waits for any open transaction that holds one of the person's Plans. With a deletion transaction held open for 3 seconds, a co-member's withdrawal took 3.0 seconds. On `main` it took 10 ms. "Takes effect at once" should not depend on another person's deletion. Same fix as 4.

6. **[minor] `apps/api/src/modules/ask/stream.ts:163`: a question to Tilly is answered and its words kept for 90 days after a "no" to the AI helper.** Checked. The record of processing gives "contract" as the basis, so keeping the text may be allowed. The consent words (C-AI) say we ask before a question goes to an outside AI service, and only the app enforces that. No AI key is set today.
   Fix: decide before a key is set. The simple rule is to refuse on the server after an explicit "no".

7. **[minor] No test covers a withdrawal together with an account deletion, or the retry in `retrying()`.** Both are new behaviour. Fix: add one test with two people who share several Plans.

## Checked and found right

- **The lock.** One lock per person and consent. Saves share it, an answer takes it alone. The answer is read in its own statement after the lock, so it sees a withdrawal that was just committed.
- **Old values written back.** `putNeeds` writes the whole row again. The Plan lock, and the second look for a Plan that got its first value meanwhile, close this. I found no gap.
- **Order of locks.** A save takes the Plan first, then the consent. A withdrawal does the same. A Take holds the person's row and then the consent, and a withdrawal never needs the person's row. No deadlock found there.
- **The person's own deletion.** It takes none of the consent locks. The nightly job runs after the person is signed out, so their own withdrawal cannot meet it.
- **Personalisation.** The new lock is always taken before the older database lock, so the two do not cross.
- **Copies.** Repeating or forking a Plan does not copy needs. No history table keeps old needs.
- **Consents ticked in the same request** (Take photos, album, posters, guest limits): right by reading, as the hand-over says.

## Older gap, not counted

- A signed-in person can still write their own food and health row straight to the database after a withdrawal (checked). It is outside `apps/api` and in the hand-over as limit 1. The Plan and Ask code ignores such a row, but the must is not fully true until a migration closes it. It needs its own task.

## Tests run

Local PostgreSQL 17 (Supabase in Docker), each group on its own fresh test database with all 132 migrations. The new race files ran two or three times.

- Type check of `apps/api`: pass. Lint of `apps/api`: pass.
- New `consent-save-race.test.ts`, with people, consent-switch and plan-rules: `Test Files  4 passed (4)` `Tests  51 passed (51)`
- Plans, limits-pt38 and privacy: `Test Files  4 passed (4)` `Tests  31 passed (31)`
- All of `takes`, with the new race file: `Test Files  11 passed (11)` `Tests  134 passed (134)`
- All of `whatsapp`, with the new race file: `Test Files  7 passed (7)` `Tests  53 passed (53)`
- Consent unit tests: `Test Files  1 passed (1)` `Tests  30 passed (30)`
- sc-04, sc-19, no-leak, plans-lifecycle, plans-guests: `Test Files  5 passed (5)` `Tests  50 passed | 3 expected fail (53)`
- Seen, guests, member-gone-pitches: `Test Files  7 passed (7)` `Tests  105 passed (105)`
- The 12 new race tests with `main`'s code put back: `Tests  7 failed (7)`, `Tests  3 failed (3)`, `Tests  2 failed (2)`. So they do catch the old fault.

The extra checks behind the findings were throwaway tests and are not committed. The full suite was not run.
