Round: 2
Blockers: 0
Majors: 1
Minors: 3
Tests: pass (one Ask test fails, and fails the same way on `main`)
Verdict: fix needed, small

# pvcons, second check: the first fix (consent and saving)

Reviewed: `claude/pvcons-fix1-3xvh59` at be3681eff, merged locally with `main` at 80aeea1cf (clean, not pushed). `main` moved to 06399e11c while I worked. The merge is still clean, but the tests ran on 80aeea1cf.

## Is each round 1 finding closed?

| Round 1 finding | Closed? | What I saw |
| --- | --- | --- |
| Major 1: WhatsApp turned off in Settings | **Yes** | Number still linked after a "no": 0 of 600 rounds with one worker loop, as in production. On `main` it stayed linked every time. |
| Major 2: push tokens and voice notes | **Yes** | Nothing left after a "no". One small voice gap remains (minor 3). |
| Major 3: taste pick and profile | **Mostly** | The pick is refused and the profile row goes at once. A list made from the profile now stays (major 1 below). |
| Minor 4: a withdrawal could make an account deletion fail | **Yes** | 0 failures in 50 rounds, two people sharing six Plans. |
| Minor 5: a withdrawal waited for someone else's deletion | **Yes** | At most 29 ms, all eight consents, with a deletion held open for 3 seconds. |
| Minor 7: missing tests | **Yes** | Added, and they catch the old faults. |
| Minor 6: questions to Tilly after a "no" | Not claimed | Still open. Decide it before an AI key is set. |

**Both at once.** My own random test sent saves, two withdrawals, sometimes a new yes, and an answer to another consent, all within 10 ms. It covered location, food needs, push, taste and microphone. After a latest "no", something was left in 0 of 392 rounds. The same test on `main` left something in 146 of 192.

## Did the fix break anything?

- **Sign-up: no.** After a "no" to personal picks the taste step still answers 200, and nothing is stored.
- **Push registration: no.** "Not answered yet" and "yes" still save the token. For off and on again, see minor 2.
- **Voice notes: no.** The upload link, hearing the note and deleting the file still work.
- **Account deletion: no.** It succeeded in all 60 rounds with the person's own withdrawals and saves at the same moment, and nothing of theirs was left in the tables I checked.

## Major

1. **[major] `apps/api/src/modules/consents/routes.ts:81`: the list of places closest to the person's taste stays after a "no".** `ranking.taste_neighbours` holds up to 100 places per person, worked out from the taste profile. The job that refreshes it only visits people who have a profile. Before this fix the profile stayed, marked off, so the next run cleared the list. Now the profile is gone, so no run visits the person and the list stays until they delete their account. Checked: 9 rows before the "no", 9 after it, 9 after the job. On `main` the job brings it to 0. The Settings line promises that Off deletes the taste profile within 24 hours. The harm today is small: the list is not used while the answer is "no", and I found no schedule that runs the job, only a script.
   Fix: in the same transaction, after the answer is stored and before the profile is deleted, call `ranking.refresh_taste_neighbours(<user>, 1)`. It clears the list when the answer is "no". I tried it with the API's own database role: 11 rows went to 0, with no migration. Let the job also drop lists whose person has no profile, for a run that is under way at that moment. Add a test.

## Minors

1. **[minor] `supabase/migrations/20261130120000_b32_warehouse.sql:409`: the warehouse now records a person who said "no" as "on".** The export reads the flag from the taste profile and takes a missing profile as "on". The fix deletes the profile, so the flag goes from on to on. On `main` it goes to off. Only a column in the people table uses it today; nothing acts on it.
   Fix: a migration that reads the flag from the latest answer, where no answer means off.

2. **[minor] Off and then on again does not bring everything back, and the screens say it is on.** On `main` all three came back.
   - **Personal picks** (`places/today.ts:107`, `services/notify/src/producers.ts:319`): with no profile, Today says "Turn on personalisation in Settings to see this row" when it is already on. "New near you" notices stop too. This lasts until the person saves Interests on the phone.
   - **WhatsApp** (`whatsapp/jobs.ts:224`): the switch in Settings unlinks the number, but turning it on there does not link it again. `GET /me/whatsapp` then says updates are on. An old "off" job that runs late also unlinks someone who has turned it on since.
   - **Push** (`NotifyAsk.tsx:64`): the phone sends its token again only when a Plan is created or joined, or on the home-safe screen. Until then the person gets no push, also for Plans they already have.
   Fix: read the consent, not the profile, in the first two places. Queue `contact_on` when the switch is turned on in Settings, and let `contact_off` check the latest answer first. Send the token again when the app opens.

3. **[minor] `apps/api/src/modules/ask/stream.ts:253`: words from a voice note are saved when the "no" arrives while the note is being heard.** The answer is read once, before listening. Checked: the withdrawal was answered, then the note was turned into text, answered, and its words kept with the question. The sound file was deleted. `main` does the same. Voice is off today.
   Fix: read the answer again, with the lock, in the transaction that saves the words, and leave them out after a "no".

## Before release, not counted

- **Withdrawals made before this fix are not cleaned up** (the hand-over's limit 1). Someone who said "no" earlier may still have a push token, a taste profile, a taste list or a linked number. It needs a one-time clean-up.
- **Older gap: a voice note that is waiting when its account is deleted.** Its row goes with the account, and nothing queues the file, so the hourly sweep no longer knows about it. The same on `main`. Voice is off today. It needs its own task before voice is switched on.
- **Older gap: food and health needs written straight to the database** after a withdrawal. Still open, as in round 1.
- **Founder question** on "not answered yet": still open. The fix keeps today's behaviour, as briefed.

## Corrections to the hand-over

- Limit 5 is too gloomy. By reading, the nightly export does remove a taste profile it copied earlier: a profile that is no longer exported gets a "gone" mark and its old versions are deleted. An existing warehouse test covers this for a "no". I did not run it.
- Limit 4 leaves out the effect on Today and on notices (minor 2).

## Tests run

Local PostgreSQL 17 (Supabase in Docker), all 132 migrations, each group on its own copy.

- New race file, people, consent-switch, plan-rules, privacy, limits-pt38, no-leak: `Test Files  7 passed (7)` `Tests  79 passed (79)`
- All of `whatsapp`: `Test Files  7 passed (7)` `Tests  57 passed (57)`
- All of `ask`: `Test Files  1 failed | 9 passed (10)` `Tests  1 failed | 92 passed (93)`. The failure is "with every free host at its limit" in `level1.test.ts`. The fix does not touch that file. On `main`: `Tests  1 failed | 13 passed (14)`, the same test. I did not look for the cause.
- All of `takes`: `Test Files  11 passed (11)` `Tests  134 passed (134)`
- All Plans contract tests: `Test Files  22 passed (22)` `Tests  394 passed (394)`
- Sign-in, guests, today, wiring, pitches, route table: `Test Files  21 passed (21)` `Tests  282 passed (282)`
- Worker, scenarios, integration, parties, crews, saves, night: `Test Files  29 passed (29)` `Tests  245 passed | 10 expected fail (255)`
- Consent unit tests: `Test Files  1 passed (1)` `Tests  31 passed (31)`
- Phone, plan and onboarding: `Test Files  17 passed (17)` `Tests  248 passed | 2 skipped (250)`
- Phone, settings, ask, night, me, shell: `Test Files  48 passed (48)` `Tests  921 passed (921)`
- The four race files, three more times each: all passed (14, 2, 3 and 6 tests).
- Three of the race files with `main`'s code: `Tests  13 failed | 1 passed (14)`, `Tests  2 failed (2)`, `Tests  6 failed (6)`. So they catch the old faults.
- Type check of `apps/api` and `apps/mobile`: pass. Lint of the changed folders: pass.

The extra checks behind the findings were throwaway tests and are not committed. Not run: web tests (no web file changed), the warehouse and notify suites, and the full suite.

One of my WhatsApp checks first showed a number still linked in a few rounds. It ran two worker passes inside one process, which production does not do. With one pass at a time it was 0 of 600, so it is not a finding.
