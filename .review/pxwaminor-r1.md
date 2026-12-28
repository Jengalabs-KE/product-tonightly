# pxwaminor: small WhatsApp join fixes, check round 1

Reviewed commit: `a91b315b7`, the head of the pxwaminor fix branch (`pxwaminor-fix-vdclqs`). It sits straight on today's `origin/main` (`27ffd33b4`, looked up again at the end), so the join with `main` is that same commit. No clash.
Blockers: 0
Majors: 1 (old cause, not from this branch; it does not hold up the landing)
Minors: 7 (3 from this branch, 4 old)
Tests: pass
Verdict: may it land: **yes**. Fix finding 1 before WhatsApp is switched on.

The checker did not write the code. Made-up data only, on a local throw-away database. WhatsApp stayed off. The same trial messages were sent to this branch and to `main`, to tell new faults from old ones.

## 1. A code in small letters

**What is read as a code now.** Only a message that is just "join" and six letters without I or O, in any mix of small and capital letters. "join:", "join code", "join plan" before it and "please" after it are fine.

**Ordinary messages now read as a code:** "join plansy" (our own name), "join sunday", "join events", "join tables", "join myself", "join always", "join member", "join baadae", and six-letter names and towns such as "join wanjau" and "join nakuru". "join later", "join dinner" and "join friday" are not: wrong length, or an I or O. The five words on the list (please, thanks, asante, brunch, supper) are not either.

**What the person reads.** "That plan code didn't work. Check the link from your crew, or open the plan in the app." On `main` they read what the number is for, with a link to the app. "join events" pointed them to the search in the app.

**Does a wrong guess use something up?** Yes, one of the person's limited tries for six-letter codes. After ten such words within an hour, a right six-letter code got the same "didn't work". The share link's code still worked. See finding 3.

**Codes of other shapes.** As before. 300,000 made-up messages were read by the old and the new code: 4,418 were read differently, and every one was "join" and six such letters. Capitals, codes with a digit, ten-character codes and links gave the same answer.

## 2. JOIN on a decided plan

**Who can read a place and a time they could not read before? Nobody.** The reply tells it only to someone who is on the plan. The app shows them the same, and on `main` the place was one tap away.

| Who sends JOIN | What they read | Place or time told |
| --- | --- | --- |
| On the plan already | "You're already in ... It's on at (place), (day, time)" | yes, as in the app |
| New, group-loop plan | "you're in ... It's on at (place), (day, time)", and how to stop | yes, they are in |
| New, older kind of plan | "has ended, so it can't take new votes" | no |
| Taken off by the organiser | the same "has ended" | no |
| Blocked | "That plan code didn't work" | no |
| Waiting to be let in | "You're not in that plan yet" | no |
| New, link switched off | "has ended" | no |
| First JOIN when the plan has its most people | their number in line | no |
| A guest with no account | they get a guest account and join like anyone new | as for anyone new |
| A party | not found by JOIN, as before | no |

| Plan | What they read |
| --- | --- |
| Decided, no time | the place, and no time. Right |
| The chosen event is called off | "(event) was cancelled. Check with the organiser." Right |
| Called off, happened or run out | "has ended", no vote button. Better than `main`, which offered a vote |
| Its time is over, but still marked decided | "It's on at ..." with the past day. See finding 5 |

**The look at the plan fails after the join was accepted.** They are in, and read nothing. The message is tried again after about 10 seconds. If that works they read "You're already in ...", without the line on how to stop. If all eight tries fail (about 21 minutes) they read nothing, and they are in. This now also happens on a plan that is still open. See finding 2.

## 3. JOIN by someone who had said they can't come

It puts them in again, on both kinds of plan. That is right: JOIN is their own clear yes, and an earlier test asks for it. The answer does **not** say so: it says "You're already in". See finding 4.

## Findings

Lines are those of `a91b315b7`.

1. [major, old cause] `apps/api/src/modules/whatsapp/adapters.ts:195`, reply at `services/whatsapp/src/flows/user.ts:196`. Someone the organiser invited who has not answered, or someone waiting in line for a seat, sends JOIN on a decided plan. They read "You're already in ... It's on at (place), (time)". They are not counted, or have no seat. `main` says "already in" too, but the new reply also tells them where to go, and a decided plan has no vote that would count them later. The same goes for "I'm in" on an invite, which uses the same code (read, not run).
   Smallest fix: on line 195, `if (p.already && (r.state === "out" || r.state === "invited"))`. Tried: the invited person is counted as in, and the person in line reads their number again. The JOIN and called-off tests still pass with it.
2. [minor, new] `adapters.ts:200-203`. The extra look at the plan runs on every JOIN, also on an open plan where its answer is not used. When it fails for another reason than 403 or 404, the reply is held up as described above. The second try also leaves out the line on how to stop while the consent is noted, and never tells the booking agent that somebody joined.
   Smallest fix: treat any failure as "hidden" (`() => true`). Tried: they read at once that they are in and to open the app for the place and time, with the stop line, and the agent is told.
3. [minor, new] `services/whatsapp/src/flows/scope-guard.ts:95`. Ordinary six-letter words after "join" are read as a code and use a try.
   Smallest fix: add the likely ones to the list: PLANSY, SUNDAY, EVENTS, TABLES, MEMBER, MYSELF, ALWAYS, BAADAE, NAKURU.
4. [minor, old cause] `adapters.ts:195-198` and `user.ts:187, 196`. Someone who had said they can't come is put back in and reads "You're already in". The booking agent was told they can't come, and is not told they are back. The "I'm back in" button does both.
   Smallest fix: let the join say `backIn: true` in that case, then start the reply with the words of `copy.backIn` and send the `back_in` event.
5. [minor, old cause] `user.ts:214-218`. A plan whose time is over stays "decided" for up to two days. JOIN then says "It's on at ..." with a day gone by. Someone new is let in too, as on `main`.
   Smallest fix: when the plan has a time and `windowEnd` is past, say `copy.planClosed`.
6. [minor, old] `user.ts:208` and `services/whatsapp/src/flows/notify.ts:45`. JOIN on an open plan with no time still names a made-up time (the deadline, or now). The invite does too (read, not run). The new note at `services/whatsapp/src/clients/huddle.ts:27` says this time is "never told to anyone", which is not so.
   Smallest fix: leave the time out there too when `noTime` is set.
7. [minor, new, tests only] No test covers four new rules: the "hidden" reply, the called-off event in the JOIN reply, the plan without a time, and no vote button on an ended plan. With all four taken out together, every WhatsApp test still passes (891 and 116).
   Smallest fix: one short test for each, next to the new ones.
8. [minor, old, words only] `user.ts:178`. Someone who was taken off, a new person when the link is off, and a new person on an older decided plan read that the plan "has ended". It has not.
   Smallest fix: "This plan isn't taking new people. Ask the organiser."

## 4. Tests

**Each new test without its repair**

| Test | Without the repair |
| --- | --- |
| Three small-letter codes (scope guard) | red, 3 of 3 |
| Five "is not a code" (scope guard) | "join please" and "join brunch" go red with the word list emptied. The other three stay green: they were never read as codes, and guard against a wider rule |
| JOIN on a decided plan (service) | red |
| Says where and when, someone already in and someone new (API) | red, 2 of 2 |
| Says nothing about the place, two cases (API) | green on `main` too: they guard what must not change |

**Runs on the join with today's `main`**

```
services/whatsapp, all                    Test Files  30 passed (30)   Tests  891 passed (891)
apps/api WhatsApp, database, part 1 of 4  Test Files  3 passed (3)     Tests  27 passed (27)
apps/api WhatsApp, database, part 2 of 4  Test Files  3 passed (3)     Tests  44 passed (44)
apps/api WhatsApp, database, part 3 of 4  Test Files  3 passed (3)     Tests  16 passed (16)
apps/api WhatsApp, database, part 4 of 4  Test Files  3 passed (3)     Tests  29 passed (29)
apps/api WhatsApp, test-offline, with SQL Test Files  6 passed (6)     Tests  53 passed (53)
services/agents, cost map                 Test Files  1 passed (1)     Tests  54 passed (54)
```

The four database parts make 12 files and 116 tests, the same as in the hand-over. Each part had its own copy of a database built from all 166 migrations.
Type checks: `services/whatsapp` and `apps/api` clean. Lint of the changed folders: clean.

Not checked: the full repository suite; the type check of `services/agents` (this change does not touch it); a real WhatsApp message; the 1:1 plan flow, which is switched off (its own tests passed); a person told to be under 18; plans outside Nairobi's time zone. The trial fixes were run against the JOIN and called-off tests only, not every suite.

## Rows for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxwaminor round 1, #1 | apps/api/src/modules/whatsapp/adapters.ts:195 | JOIN by someone invited who has not answered, or waiting in line, says "already in" and, on a decided plan, where and when; they are not counted or have no seat. Older than that work. Fix: save "invited" as in, as is done for "out" (tried). Fix before WhatsApp goes on. | major |
| pxwaminor round 1, #2 | apps/api/src/modules/whatsapp/adapters.ts:200 | When the look at the plan fails after a JOIN was accepted, the person is in but reads nothing until a later try, and then misses the line on how to stop. Fix: treat any failure as "hidden" (tried). | minor |
| pxwaminor round 1, #3 | services/whatsapp/src/flows/scope-guard.ts:95 | "join" and an ordinary six-letter word (plansy, sunday, events) is read as a code and uses a try. Fix: add the likely words to the list. | minor |
| pxwaminor round 1, #4 | services/whatsapp/src/flows/user.ts:196 | JOIN after "can't make it" puts the person back in but says "already in", and the booking agent is not told. Fix: say they are in again and send `back_in`. | minor |
| pxwaminor round 1, #5 | services/whatsapp/src/flows/user.ts:214 | JOIN on a plan whose time is over but which is still marked decided says "It's on" with a past day. Fix: say it has ended. | minor |
| pxwaminor round 1, #6 | services/whatsapp/src/flows/user.ts:208, notify.ts:45 | JOIN and the invite on an open plan with no time name a made-up time. Fix: leave it out when `noTime` is set. | minor |
| pxwaminor round 1, #7 | services/whatsapp/test/user-flows.test.ts, apps/api/src/modules/whatsapp/test/called-off-vote.test.ts | No test for four new JOIN rules: hidden plan, called-off event, no time, ended plan. | minor |
| pxwaminor round 1, #8 | services/whatsapp/src/flows/user.ts:178 | People who may not join a plan that goes on read that it "has ended". Fix: say it isn't taking new people. | minor |
