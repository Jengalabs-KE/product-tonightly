Round: 3
Blockers: 0
Majors: 0
Minors: 4 (2 new, 2 still open from round 2)
Tests: pass (three tests fail, and fail the same way on `main`)
Verdict: good to land, after a small hand merge (minor 1)

# pvcons, third check: the second fix (consent and saving)

Reviewed: `claude/pvcons-fix2-review-82gyde` at 2b7b18fb8. It holds code and tests, not only a report. Merged locally with `main`, not pushed. `main` moved three times while I worked, so I tested on 0730253ec first and then repeated the parts it touches on 5741e256d, 0f0139a87 and ee710824f.

## Is the round 2 major closed?

**Yes.** The list of places closest to a person's taste now goes in the same step as the "no".

- **The job and the "no" at the same moment.** I ran the refresh job against withdrawals, new picks and new answers, at random times. After a latest "no", a list or a profile was left in **0 of 438** checks. With the old way of refreshing, the same test left something in 36 of 468.
- **The other order.** When the "no" comes first and the job has to wait for it, the job writes nothing back.
- **No long wait.** The slowest "no" took 88 ms with the job running. This was a small test set, with six people at a time.
- **Nobody else's list is touched.**

## Round 2 minors

| Round 2 finding | Now | What I saw |
| --- | --- | --- |
| Minor 1: the warehouse says "on" after a "no" | **Open**, left on purpose | Needs a migration (minor 3 below). |
| Minor 2: off and on again | **Partly closed** | Today is personal again at once. A late "off" job no longer unlinks someone who said yes since. The rest is minor 4 below. |
| Minor 3: words of a voice note after a "no" | **Closed** | I searched a full copy of the test database for the spoken word: 0 hits. The run and its cost are kept. A follow-up question and "something is missing" still work on that run. |

## Did the fix break anything nearby?

No, in everything I ran.

- **WhatsApp:** 472 rounds of random answers with the jobs in random order. Number still linked after a "no": 0. News and offers still on after a "no": 0. Number missing after turning it on in WhatsApp settings: 0.
- **Voice notes:** still work with a yes, and when the person has not answered yet. No, then yes again while the note is heard: the words are kept, which fits the latest answer.
- **Sign-up, push tokens, Plans, Takes, account deletion, privacy:** their tests pass.
- **The new tests are real.** With the code from before this fix, each one fails.

## Minors

1. **[minor, new] It no longer merges cleanly with `main`, and one test on `main` needs a change.** Three files conflict, in the import lines only: `ask/routes.ts`, `ask/stream.ts` and `whatsapp/jobs.ts` (all under `apps/api/src/modules/`). Keep both sides. After that the type check still fails: `ask/test/stt-minimum.test.ts:42`, new on `main`, calls `transcribe` without its last argument, which PVCONS made required.
   Fix: pass `env.deps` there. I did both locally: the type check passes and so do that file's tests.

2. **[minor, new] `apps/api/src/modules/whatsapp/jobs.ts:241`: an old "news and offers off" job that runs late also takes back a newer yes.** The fix made the "WhatsApp off" job look at the latest answer, but not this one. Seen in 3 of 472 rounds, with the job order mixed on purpose. It errs on the safe side: the person gets fewer messages, never more. The app then shows news and offers as on.
   Fix: read the latest `marketing` answer first, as `contact_off` now does.

3. **[minor, still open] The warehouse records a person who said "no" to personal picks as "on".** `supabase/migrations/20261130120000_b32_warehouse.sql:409`. Nothing acts on that column today.
   Fix: a migration that reads the latest answer, where no answer means off.

4. **[minor, still open] Off and on again does not bring everything back.** "New near you" notices wait until Interests are saved again. Turning WhatsApp on in the general Settings switch does not link the number (24 of 472 rounds). The phone sends its push token again only at certain moments. The hand-over gives a fair reason for each. They need their own tasks, and the first two need a product decision.

## Before release, not counted

- **One-time clean-up of older withdrawals.** Still to do. The table in the fix's hand-over is right and complete, as far as I can see.
- **Older gaps, unchanged:** the file of a waiting voice note when its account is deleted; food and health needs written straight to the database after a withdrawal; questions to Tilly after a "no" to the AI helper.
- **Founder question** on "not answered yet": still open.

## Failing on `main` too, not from this fix

- `ask/test/level1.test.ts`, "with every free host at its limit". Seen in round 2 as well.
- `whatsapp/test/order-and-crash.test.ts`, "keeps the delivery and cost rows of what it sent", and `whatsapp/test/webhook.test.ts`, "stores each event once". Both fail since 0f0139a87. I ran the suite on that `main` alone and got the same two. I did not look for the cause; it may depend on my setup.
- The ranking database tests cannot load their made-up data, as the hand-over says. I switched off the same trigger in my own throwaway database.

## Tests run

Local PostgreSQL 17 (Supabase in Docker), all 132 migrations, each group on its own copy.

**On the merge with `main` at 0730253ec**

- Consent race, consent-switch, people, plan-rules, privacy, no-leak, limits: `Test Files  8 passed (8)` `Tests  87 passed (87)`
- All of `whatsapp`: `Test Files  7 passed (7)` `Tests  58 passed (58)`
- All of `ask`: `Test Files  1 failed | 9 passed (10)` `Tests  1 failed | 93 passed (94)`
- All of `takes`: `Test Files  11 passed (11)` `Tests  134 passed (134)`
- Plans, two parts: `Tests  189 passed (189)` and `Tests  193 passed (193)`
- Sign-in, guests, today, wiring, pitches, route table: `Test Files  22 passed (22)` `Tests  282 passed (282)`
- Worker, scenarios, ask-rungs: `Test Files  11 passed (11)` `Tests  64 passed | 10 expected fail (74)`
- Integration, parties, crews, saves, night: `Test Files  18 passed (18)` `Tests  179 passed (179)`
- Consent unit tests: `Test Files  1 passed (1)` `Tests  31 passed (31)`
- Ranking unit tests: `Test Files  17 passed (17)` `Tests  343 passed (343)`
- Ranking on the database: embeddings `Tests  6 passed (6)`, twice; the rest `Tests  99 passed (99)` and `Tests  32 passed (32)`
- Notify unit tests: `Test Files  15 passed (15)` `Tests  269 passed (269)`
- Phone (plan, onboarding, settings, ask, night, me, tonight, explore, shell): `Test Files  1 failed | 88 passed (89)` `Tests  1 failed | 1525 passed | 2 skipped (1528)`. The one failure, `afterSaveMount.test.tsx`, passed both times when run alone (`Tests  1 passed (1)`), and the fix does not touch it.
- The four race files, three more times each: all passed (16, 7, 3 and 3 tests).
- Type check of `apps/api`, `apps/mobile`, `packages/ranking`, and lint of the changed files: pass.

**The new tests on the code from before this fix**

- Taste list and Today: `Tests  2 failed | 14 passed (16)`
- WhatsApp: `Tests  1 failed | 6 passed (7)`
- Voice words: `Tests  1 failed | 2 passed (3)`
- The refresh job: `Tests  1 failed | 5 passed (6)`

**Again on newer `main`, with minor 1 done locally**

- 5741e256d: `takes` `Tests  134 passed (134)`; `services/agents` `Tests  2192 passed (2192)`
- 0f0139a87: `whatsapp` `Test Files  2 failed | 6 passed (8)` `Tests  2 failed | 71 passed (73)`; `main` alone `Tests  2 failed | 64 passed (66)`
- 0f0139a87: consent race, people, privacy, today, worker `Test Files  12 passed (12)` `Tests  106 passed (106)`
- 0f0139a87: `services/whatsapp` `Tests  1 failed | 53 passed (54)` in its cost-map part and `Tests  1 failed | 864 passed (865)` in all. One 5-second limit was passed while the machine was busy; alone it passes: `Tests  9 passed (9)`
- ee710824f: `ask` `Test Files  1 failed | 13 passed (14)` `Tests  1 failed | 116 passed (117)`; consent race, consent-switch, today `Tests  44 passed (44)`; type check of `apps/api` passes

My own probes were throwaway tests and are not committed. Not run: web tests (no web file is in the fix), the warehouse suite, the notify database suite, and the full suite.
