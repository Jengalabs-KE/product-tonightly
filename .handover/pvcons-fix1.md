# pvcons-fix1: the three majors and minors 4, 5 and 7 of the first review

Status: finished
Model and effort: opus, medium. Started from `origin/claude/pvcons-concurrent-save-withdrawal-mbrf22`, merged with `origin/main` at 098a9d0. The review is copied to `.review/pvcons-r1.md`. Not reviewed yet.

No migration. No contract change. No change to any consent text.

## What changed

1. **Major 1, WhatsApp turned off in Settings.** `POST /me/consents` now queues the job that unlinks the number, in the same transaction as the answer. A "no" to news and offers queues a new job, `marketing_off`: only the marketing yes goes, plan updates stay. Also closed: turning WhatsApp on again without news and offers now takes an earlier marketing yes back (old known limit 3).
2. **Major 2, push tokens and voice notes.** Both saves read the answer in their own transaction and refuse after a "no" (403 `consent_needed`). A "no" to notifications deletes the person's push tokens. A "no" to the microphone queues each waiting voice note for deletion twice: now, and again after its upload link has run out (2 hours 5 minutes). A note that was waiting is not listened to any more.
3. **Major 3, taste pick.** After a "no" the pick is not stored. The API still answers 200, with `saved: false`, so sign-up goes on. A "no" deletes the taste profile at once.
4. **Minors 4 and 5, the lock on Plans.** `putNeeds` writes only the fields that were sent. So a withdrawal needs no lock on Plans, and that code is gone. It no longer waits for another person's account deletion, and no longer blocks it. The must is not weaker: the "old value written back" race tests still pass.
5. **Minor 7.** New tests for a withdrawal together with an account deletion, and for the retry after a deadlock.
6. **Phone, `NotifyAsk.tsx`.** Needed by item 2. The phone sent its token only once, right after the first yes. Someone who turned notifications off, then on again on the web, would never get push again. Now, when the answer on record is yes, the phone sends its token again when a Plan is created or joined, without asking.

Minor 6 (questions to Tilly after a "no" to the AI helper) is not in this brief and not changed. Decide it before an AI key is set.

## When someone never answered (checked in the web and phone code)

| Save | What the apps do | Now |
| --- | --- | --- |
| Push token | Phone: asks, records the yes, then sends the token. Web: sends none | still saved |
| Voice note | Phone: asks and records first. Web: sends none | still saved |
| Taste pick, sign-up | Web: records the answer first, if one was given, then sends the pick. Phone: the same order | still saved, not used until a yes |

"Not answered yet" keeps today's behaviour everywhere.

## Questions for the founder

1. **"Not answered yet": may we keep saving the push token, the voice note and the taste pick?** Today we do. The taste pick is stored but not used until a yes. Stricter: save only after a yes. The apps ask first, so few people would notice, but a lost answer would then block the save.

## Tests run

Local PostgreSQL 17 (Supabase in Docker), all 132 migrations. Only changed files and those beside them. The full suite was not run, as briefed.

New race tests, with the code from before this fix put back:
- `consent-save-race.test.ts`: `Tests  6 failed | 8 passed (14)`
- `ask/test/consent-race.test.ts`: `Tests  2 failed (2)`
- `whatsapp/test/consent-race.test.ts`: `Tests  4 failed | 2 passed (6)`

With this fix:
- `consent-save-race.test.ts`: `Test Files  1 passed (1)` `Tests  14 passed (14)`
- Consent unit tests: `Test Files  1 passed (1)` `Tests  31 passed (31)`
- All of `whatsapp`, new race tests included: `Test Files  7 passed (7)` `Tests  57 passed (57)`
- Ask (`ask.test.ts` and the new race file): `Test Files  2 passed (2)` `Tests  35 passed (35)`
- Takes race file: `Test Files  1 passed (1)` `Tests  3 passed (3)`
- people, consent-switch, plan-rules, plans, plans-list, limits-pt38, no-leak, security-t9, sc-04, sc-19: `Test Files  10 passed (10)` `Tests  118 passed | 3 expected fail (121)`
- wiring2, plans-lifecycle, plan-flow, pitches-candidates, today, route-table: `Test Files  6 passed (6)` `Tests  83 passed (83)`
- Phone (plan, onboarding, Settings consents, night screens): `Test Files  1 failed | 18 passed (19)` `Tests  1 failed | 335 passed | 2 skipped (338)`. The one failure is an animation-timing check in `night/__tests__/screens.test.tsx`, a file this branch does not touch. It ran with other checks at the same time. Alone it passed twice: `Tests  76 passed (76)`.
- Type check of `apps/api` and `apps/mobile`: clean. Lint of the changed folders: clean.

Web tests were not run: no web file changed.

Two older tests changed because the rule changed: in `consents/test/switch.test.ts` and `consent-switch.test.ts`, a "no" now deletes the taste profile instead of marking it off.

## Done when

- Fix all three majors: yes.
- Minor 4 with 5, without weakening the must: yes.
- Check web and phone when someone never answered: yes, table above.
- "Not answered yet" keeps today's behaviour and is a founder question: yes.
- A race test for each: yes. WhatsApp (2), push token, voice note, taste pick, and withdrawal with account deletion (2).
- No change to consent text: yes.

## Known limits and what is left

1. **Withdrawals made before this fix are not cleaned up.** Someone who said "no" earlier may still have a push token, a taste profile or a linked number. This needs a one-time clean-up (a migration or a job), before or with the release.
2. The unlink runs as a job, so it takes effect when the WhatsApp worker next runs, not in the same instant. The answer itself counts at once.
3. After the unlink, the account id stays on the `whatsapp_contacts` row, as it already did with `DELETE /me/whatsapp`. The same row also serves people who plan inside WhatsApp, so removing it is a separate decision.
4. After personalisation is turned off and on again, there is no taste profile until the person saves Interests again. The phone keeps the picks and shows them there.
5. The nightly warehouse export sends current taste profiles only. By reading, I found nothing that removes a copy exported before the withdrawal. Not tested.
6. A signed-in person can still write their own food and health row straight to the database after a withdrawal. This needs a migration and its own task (old item).
7. A Take posted with "was there" proof before the withdrawal keeps it (old item).
8. The merge commit's default message holds this session's assigned branch name, which includes a vendor name. It was pushed before I noticed, and force-push is not allowed. A squash when landing removes it.

This replaces the hand-over table in `.handover/pvcons.md` for push tokens and voice notes (missing there) and for the taste pick (marked "already right" there; it was not).

## Line for STATUS.md

> pvcons-fix1: turning WhatsApp off in Settings unlinks the number; push tokens, voice notes and taste picks are not saved after a "no" and are deleted on a withdrawal; a withdrawal no longer waits for, or blocks, someone else's account deletion. Left: clean up withdrawals made before this fix; founder question on "not answered yet".
