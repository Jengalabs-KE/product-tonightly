# pvcons-fix2: the taste list goes after a "no", and parts of minors 2 and 3

Status: finished
Model and effort: opus, medium. Started from `origin/claude/pvcons-fix1-3xvh59`, merged with `origin/main` at 06399e11c (clean). The round 2 check is copied to `.review/pvcons-c2.md`. Not reviewed yet.

No migration. No contract change. No change to any consent text.

## What changed

1. **Major 1, the taste list stays after a "no": fixed.** `POST /me/consents` now clears the person's list of closest places in the same transaction, just before it deletes the taste profile (`consents/routes.ts`).
   **The job that refreshes the lists** (`packages/ranking/src/embeddings/job.ts`) now takes one person at a time and holds the lock of their answer. Before, one run was one long transaction for everybody. A "no" sent during a run would have waited for the whole run, and the run could still have left a new list behind.
2. **Minor 2, off and on again: two small parts fixed.**
   - Today reads the answer, not the profile. It is personal again as soon as the person says yes.
   - An old WhatsApp "off" job that runs late no longer unlinks someone who has said yes since. If news and offers are still off, that yes is taken back.
3. **Minor 3, words from a voice note: fixed.** The answer is read again, with the lock, in the transaction that saves the words. After a "no" the run is kept for its costs, without the words and without what was read from them.

## Left out on purpose

- **Minor 1, the warehouse flag:** needs a migration. Not touched. A person who said "no" is still exported as "on" in the people table. Nothing acts on that column today.
- **Minor 2, "New near you" notices:** a person with no taste profile would be judged on the general score, so they could get notices that do not fit their taste. That is a product choice.
- **Minor 2, turning WhatsApp on in Settings does not link the number:** the same answer is also given when a web guest signs in, so linking on it would start messages to more people. Needs its own decision.
- **Minor 2, the phone sends its push token again when the app opens:** a phone change, and it could show the phone's own pop-up at start. Needs its own task.

## Follow-up of its own: one-time clean-up of older withdrawals

For everyone whose **latest** answer is "no", from before these fixes. A migration or a job, before or with the release:

| Latest "no" to | Still there, to clear |
| --- | --- |
| personalisation | taste profile; taste list, also where the profile is already gone |
| notifications | push tokens |
| whatsapp_reminders | the linked number (through the gateway's `contact_off` job) |
| marketing | the gateway's marketing yes (`marketing_off` job) |
| microphone | waiting voice notes and recordings in Take drafts |
| location, sensitive_profile, contacts | check for rows saved around an old withdrawal |

The refresh job cannot do this for lists without a profile: it only visits people who have one.

## Tests run

Local PostgreSQL 17 (Supabase in Docker), all migrations. Changed files and those beside them. The full suite was not run, as briefed.

- Today, ask-rungs, consent-save-race, consent-switch, people: `Test Files  5 passed (5)` `Tests  57 passed (57)`
- Consent unit tests: `Test Files  1 passed (1)` `Tests  31 passed (31)`
- All of `whatsapp`: `Test Files  7 passed (7)` `Tests  58 passed (58)`
- All of `ask`: `Test Files  1 failed | 9 passed (10)` `Tests  1 failed | 93 passed (94)`. The failure is "with every free host at its limit" in `level1.test.ts`. The round 2 check saw the same one on `main`. I did not run it on `main` myself.
- Ranking, embeddings on the database, twice on the same database: `Test Files  1 passed (1)` `Tests  6 passed (6)` both times
- Ranking unit tests: `Test Files  17 passed (17)` `Tests  343 passed (343)`
- Type check of `apps/api` and `packages/ranking`: clean. Lint of the changed files: clean.

With the old code put back, each new test fails:
- Taste list and Today: `Tests  2 failed | 29 passed (31)`
- WhatsApp: `Tests  1 failed | 6 passed (7)`
- Voice words: `Tests  1 failed | 2 passed (3)`
- The refresh job: `Tests  1 failed | 5 passed (6)`

The "off and on again: Today" test on the real database was added after that run, so it was not run on the old code. The Today unit test was.

Two older tests changed with the code: `today.test.ts` (its stand-in now returns an answer, not a profile) and `consents/test/switch.test.ts` (the order has one more step).

**Ranking database tests cannot load their fixtures on `main`.** The loader adds menus for removed places, and trigger `pf18_menus_keep_removed` refuses them (`menu_items_menu_id_fkey`). For my run I switched that trigger off in my own throwaway test database. Nothing of that is committed. The loader needs a small fix of its own.

## Done when

- Start from fix 1, merge current main: yes.
- Copy the round 2 check: yes.
- Fix the major with a test: yes.
- Minors 2 and 3 only if small and safe: 3 yes; 2 in part, see above.
- Minor 1 left and said so: yes.
- Clean-up of older withdrawals listed as its own follow-up: yes.

## Known limits and what is left

1. The items under "Left out on purpose" and the clean-up above.
2. After off and on again, picks are general until the person saves Interests: the old profile is gone, as it should be.
3. If a "no" comes while a voice note is being heard, the answer is still shown on the phone. Only saving is stopped.
4. Open from before: questions to Tilly after a "no" to the AI helper; the founder question on "not answered yet"; the file of a waiting voice note when its account is deleted; food and health needs written straight to the database after a withdrawal.

## Line for STATUS.md

> pvcons-fix2: a "no" to personal picks also clears the taste list, also while the refresh job runs; Today follows the answer; a late WhatsApp "off" job no longer unlinks someone who said yes again; words of a voice note are not saved after a "no". Left: one-time clean-up of older withdrawals; the warehouse flag (migration); the rest of "off and on again".
