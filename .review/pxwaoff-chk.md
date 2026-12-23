Round: 1
Findings: 5
Blockers: 0
Majors: 3 (1 about how to land it, 1 old, 1 in a flow that is switched off)
Minors: 2 (both old)
Tests: pass

Checked: `claude/whatsapp-consent-retrying-da5jzo` at `18a01f256`, merged locally with `origin/oracle/stack-1224d` at `7debf0ce3`. Not pushed.
Reviewer: a fresh session that did not write the code. Made-up data only.

**The change is right and can land, but not by a plain merge. See finding 1.** Turning WhatsApp off in Settings now reaches the gateway for every way a person can join today. Nothing we start is sent to them afterwards. Nobody else's consent changes.

## The questions asked

| Question | Answer |
|---|---|
| Does off in Settings reach the gateway for every way in? | **Yes, for every way that is live.** 9 ways tried, each with both switches. Not for the 1:1 plan flow, which is off in production (finding 3). |
| Is nothing sent afterwards? | **Yes.** Nothing was sent, also after a restart. |
| Do retries end safely? | **They end. Safe up to the last try, not after it** (finding 2, old). |
| Does nobody else's consent change? | **Yes.** A friend on the same Plan kept the same rows, and still got their messages. |

## What was tried

My own test, 25 cases, not in git. It passes on the merge. 17 of the 25 fail on the stack without this change.

**Ways in.** Each was tried with the switch in Settings and with the app's own WhatsApp switch:
- JOIN with the link code, with an account
- JOIN with the 6-letter code
- JOIN with no account, then sign-in to the app with the same number
- the "I'm in" button
- the app's WhatsApp switch, joined in the app
- wrote to us, then the app's switch
- the app's switch, off, then START
- STOP, then START
- START first, then JOIN

**Messages tried after off:** Plan reminder, vote reminder, invite, bill split and the Take prompt, by account and by number. The builder's test covers a booking that changes.

**Also tried:**
- A message already queued when the person turns WhatsApp off is not sent.
- A venue's own number keeps its booking requests when its owner turns their personal updates off. That is a separate consent.
- An off job that fails 5 times and then works: nothing is sent.

## Findings

1. [major, landing only] **A plain merge does not work.**
   - The stack already holds the earlier consent work (pxcons2) as its own commit, so 7 files conflict.
   - The branch also brings `20261224020700_pxcons2_01_consent_order.sql`. The stack has the same file as `20261224060100_…`. With both, the second one stops with "column seq already exists", and so does the deploy.
   - Fix: cherry-pick `0cbb97084`, `8e1c965da` and `18a01f256` onto the stack. Tried: no conflict, no second migration, and the same files as the ones tested here.
2. [major, old] `apps/api/src/worker/worker.ts:141`. **An off job that fails 6 times is dropped, and the person keeps getting messages.**
   - The tries take about 5 minutes. After that the app says off, the gateway still says yes, and there is only an error line in the log. Tried: 5 messages went out after the no.
   - The same happens without this change. New with this change: the clean-up command now finds these people, and running it stops the messages. It is run by hand.
   - Fix: keep trying an off job until it works, as a Plan's deadline job already does, with one alarm. Do it as its own small job.
3. [major, not live] `apps/api/src/modules/whatsapp/jobs.ts:164` (`refsOf`). **Off in Settings does not reach people who came in only by a 1:1 plan on WhatsApp.**
   - Their number has no account on it, so the job finds nothing and ends as done. Tried with the flow on: the gateway kept its yes and 2 messages went out.
   - The hand-over describes only the 24 hours after the person's last message. The gap is wider: approved templates go out later too, and the clean-up does not count these people.
   - Nobody is affected now. The flow is off in staging and production, and its database step is not among the migrations. Fix it before the flow is switched on.
   - Suggested fix, not tried: `refsOf` also adds the account's own number, as `contact_again` already does. The clean-up needs the same.
4. [minor, old] `services/whatsapp/src/flows/user.ts:182` and `:242`. **A JOIN or START sent before the no, but handled after it, turns WhatsApp on again.** This needs a delay in our queue, for example a retry. Settings then shows on, so the person can see it and turn it off again. STOP already goes by the time it was sent. Fix: compare with the time of the latest no in the app.
5. [minor, old] `services/whatsapp/src/flows/user.ts:182`. **Settings can say off while messages go out.** Someone with an account sends START without being on a Plan, turns WhatsApp off in Settings, then sends JOIN. JOIN is a new yes, so the messages are fair, but the app is not told and still shows off. Turning it off once more works. The fix for finding 3 should cure this too.

## Read, no fault found

- `retrying` runs a save at most 6 times, only when the database broke a deadlock. Nothing from a failed try stays, so the answer and its job are saved once.
- On again gives back only what a no in the app took. A STOP stands until START.
- An account has one number, set when it is made, and a number belongs to one account. So the off job cannot touch another person's number.
- An account made with Google or Apple has no number. It cannot be matched to a person who joined on WhatsApp. STOP works for them.

## Tests run

Local database stack with all 152 migrations of the merge. Each run had its own database.

On the merge:
- WhatsApp in the API, all 10 files, in three parts: `Tests  20 passed (20)`, `Tests  25 passed (25)`, `Tests  50 passed (50)`
- Consents, `test/contract/consent*`: `Test Files  4 passed (4)`, `Tests  41 passed (41)`
- Consent unit tests: `Test Files  1 passed (1)`, `Tests  31 passed (31)`
- WhatsApp without a database: `Test Files  4 passed | 1 skipped (5)`, `Tests  28 passed | 9 skipped (37)`. The skipped file on a scratch database: `Tests  9 passed (9)`
- WhatsApp service: `Test Files  29 passed (29)`, `Tests  870 passed (870)`
- Database tests (`b22_whatsapp`, `001`, `006`, `012`, `pex_affinity`, `pf37a_account_deletion`): `Files=6, Tests=2334`, `Result: PASS`
- Type checks of `api` and the WhatsApp service: clean. Lint of the changed folders: clean.

The builder's new tests on the stack without the change, to see that they catch the fault:
- `consent-race.test.ts`: `Tests  6 failed | 14 passed (20)`, the same six as in the hand-over
- `consent-cleanup.test.ts`: `Tests  2 failed | 4 passed (6)`. One is the new test. The other failed only because my own test file was in the folder it scans.

Not run: the full suite, web and phone tests, and the other database tests. This change touches none of them.
