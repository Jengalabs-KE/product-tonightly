# pxrows2, review round 1: choices that a person takes back on the phone

Reviewed commit: 5c3ea1f75, against main e15619795.

Blockers: 0

Majors: 1

Minors: 11

I did not write this work. Report only: nothing was fixed. "Tried" means a throwaway test with made-up people; none is committed. The repository is public, so triggers are in general words. Paths are under `apps/mobile/src/features/` unless they start elsewhere.

Most of it is right, and better than main in nearly every case I tried. One case of row "point 2" is still open, and it is the one that matters most: Tilly after a withdrawal that nobody confirmed.

## Majors

1. **[major] A Tilly page that stays open goes on sending after a withdrawal whose answer was lost or late.** `ask/useAiGate.tsx:45` (the second part of `useKept` does nothing). Main has it too, and there also after a normal withdrawal.
   - Trigger: Tilly is turned off while a Tilly page is still open underneath. The server saves it, but its answer never comes, or comes after 15 seconds.
   - What happens: Permissions reads again and rightly shows it as off. The open Tilly page does not read again and keeps its old yes, so the next question goes out without asking. The server does not check this permission itself, so nothing else stops it. Tried both ways, once through the real Permissions page. Explore and the picks do read again, and are right.
   - Smallest fix, tried: let that second part read the answer again, and hold questions until it is in (`aiRef` back to "loading"). The same fix closes findings 2 and 3a. With it 535 tests in 22 files stayed green (all of Tilly, the picks, Takes and the kept choices).

## Minors

2. **[minor] A question held while Tilly is being turned off disappears when that is refused.** `ask/useAiGate.tsx:74-80, 100`. New here.
   - Trigger: a question asked while the withdrawal is on its way, and the withdrawal is then refused.
   - The card goes away. The question is not sent, and nothing says so. Tried. Fix: finding 1's.

3. **[minor] Tilly can stay "off" on a page although there is a yes.** `ask/useAiGate.tsx:41-45, 57`. New here; main sends in both cases.
   - a. A Tilly page opened while the withdrawal is on its way, which is then refused. The hand-over names this one. Fix: finding 1's.
   - b. Turned off and saved, then turned on again in Settings, with the Tilly page open all the time. It asks once more. Fix, not tried: read again when the page comes back into view, as Explore does.
   - Both err on the careful side and cost one tap. Tried.

4. **[minor] "Allow" on that card can overtake the withdrawal.** `ask/useAiGate.tsx:82-101`; `ask/aiConsent.ts:63`. New here, because the card now shows while the withdrawal is on its way.
   - Trigger: allowed again on the card before the withdrawal has landed. The yes does not wait in the withdrawal's queue.
   - The server can end with the older "off". The one question goes out under the new yes, then Tilly asks again. Tried. It never ends with an older yes.
   - Smallest fix, not tried: keep the card's buttons busy while the withdrawal is on its way.

5. **[minor] The picks can stay personal after the withdrawal is saved.** `tonight/TillyPicks.tsx:108`; `tonight/picks/usePersonalised.ts:62-68`. New here: main reads them again when the app comes to the front.
   - Trigger: personalised picks turned off with Today open underneath. The shelf reads again at the tap, while the server still has the yes, and not again once it is saved.
   - What happens: cards chosen from the person's taste stay under "not personalised", until the place changes or the page is pulled down. Tried on both; main is right. Today nobody meets it: the shelf has only made-up picks in test builds. It must be closed before real picks go in.
   - Smallest fix, tried: read the shelf again when the withdrawal is saved.

6. **[minor] The warning line can go although the page shows the wrong choice.** `me/data/choices.ts:127`. New here: main keeps the line.
   - Trigger: a choice given up after 15 seconds, then a newer one. The older one lands last, but its answer comes first.
   - The page shows the newer, narrower choice with no line, while the server has the older one. Tried. It needs several things in a row, like finding 5 of the last round.
   - Smallest fix, tried: when a saved choice takes a line away, read again as well.

7. **[minor] More pages can bring a blocked person's rows back, or a deleted Take.** Main has all of these.
   - a. The next page of comments on a Take. `takes/TakeView.tsx:51-63`. The same fault as row #6, on a list that row did not name. Tried. Fix, tried: the same check of `timesRemoved()`.
   - b. A refresh that set out before a Take was deleted on the page in view puts it back until the next refresh. `me/data/load.ts:84-93`. Tried on "Yours". Fix, tried: read again when `timesRemoved()` has changed meanwhile.
   - c. The Takes on a place's page and the friends' row on Today do not hear of a block; what they hold stays until they are read again. `place/ReviewsTab.tsx:183, 232-242`; `tonight/TonightScreen.tsx:179`. By reading.

8. **[minor] The visit check of a new Take still uses the place while location is being turned off.** `takes/Composer.tsx:156, 279-295`. Main has it too.
   - Trigger: a Take being written, and location turned off on the way. The phone's place is read and sent. Once the server has the withdrawal it refuses the check, but the phone has still read the place and sent it, as this page reads the permissions only once.
   - Tried while on its way; the rest by reading. Fix, tried for the first half: ask `wantedNow` here too. Better: `useConsents` in place of its own read.

9. **[minor] A place asked for before the person left can be used afterwards.** `explore/hub/location.ts:199-205`. Main has it too.
   - Trigger: "Use my location" on a slow phone, and a sign-out before the answer. Explore then measures from it for whoever is there, until it is read again. Tried.
   - Smallest fix, tried: drop it when the account has changed since the tap.

10. **[minor] A refusal that is not from our API is told as "That wasn't saved", with a technical message.** `me/data/choices.ts:90`. Main has it too.
    - Trigger: something between the phone and the server answers a choice with its own 4xx page, a time-out for example. The save may have been made. Tried with 408, 409 and 499.
    - Smallest fix, tried: leave out the code `unavailable`, as row #7 does. The message needs plain words too.
    - The same kind of line in `me/data/say.ts:12` still says "That wasn't saved" after a server error or a lost answer: notification switches, reactions, votes, saves. By reading.

11. **[minor] A renewed session can put an older "I'm under 18" answer back.** `apps/mobile/src/shell/session.ts:215-219`. Main has it too.
    - Trigger: the session is being renewed at the very moment the switch is saved, and the renewal's answer comes last. The phone then uses the older answer until the next renewal. Tried.
    - Smallest fix, not tried: when the signed-in state changed since the renewal set out, keep the person that is there.

12. **[minor] No test holds the next step after a 500 for an unfollow and "I'm under 18".** `me/__tests__/keptChoices.test.tsx:247, 315`. The line after a 500 and a 502 is held, on Who sees what, and three tests still refuse a withdrawal with a 500. The code is shared, so the risk is small. Fix: add a 500 row to those two tables.

## The six points

| Point | Result |
| --- | --- |
| 1. What is taken back | **Explore:** right in every case tried: on its way, refused, no answer, answered late, answer lost, a slow place read, the app back to the front, on again at once. **Picks:** off at the tap, right after a refusal; finding 5. **Tilly:** right at the tap and when saved; findings 1 to 4. **Several at once**, one refused and one saved: each is right, one line. **Somebody else signs in:** no line and no choice of the first person; finding 9 apart. **Elsewhere:** finding 8. |
| 2. A queue for each consent | Two withdrawals of one consent go one after the other, and the server also takes them one at a time. After a give-up an older one can land late, but every choice in this queue is "off", so the server never ends with an older yes. A yes does not use the queue: finding 4, on the careful side. |
| 3. After a block or a deleted Take | The five lists of row #6 are closed. Finding 7 for the rest. |
| 4. The line | True for 400, 429, 500, 502, no connection, no answer and a cut-off answer. It shows on Today and Explore and goes at OK or when a newer choice is saved. Findings 6 and 10. What a 500 does: held for the line; finding 12. |
| 5. "I'm under 18" | The older read is closed and held by a test. Finding 11 is another way in. |
| 6. The tests | See below. |

### Red without its change

Fourteen changes taken out, each alone, against the new file (25 tests). All fourteen went red, and each time only the tests of that row:

- the own queue for each consent; Tilly's open page asking again; Tilly's read from before the save; Explore off at the tap; the picks off at the tap;
- the next page of Seen; "That wasn't saved" for 400 to 499 only; the line on Explore; the age read;
- the read after a late failure; the line that goes when a newer choice is saved; the old food note; 403 and 404 not from our API; "Saving…" in Find friends.

The six older tests: only the refusal changed from 500 to 400. No assertion changed, none skipped.

## The join

5c3ea1f75 joined with baabb7d8e, in private: 21b568c6f, not pushed. Only `docs/OPEN-ITEMS.md` conflicts. Drop the nine "pfp7 round 2" rows, which this work closes, and the `pxtermt` row, which the other branch took out (my private join still had it; no code reads it). Keep the "pxrows round 2" rows that main has now.

While I worked, baabb7d8e landed on main as 37d60549e. The code there is the same. Main 37d60549e with 5c3ea1f75 gives the same `apps`, `packages` and `services` as the join I tested, and again only `docs/OPEN-ITEMS.md` conflicts. So the counts below hold for today's main.

## Tests: pass

All on the join 21b568c6f, node 22, four cores. The whole phone app once, with nothing beside it:

    apps/mobile, vitest run     Test Files  188 passed (188)    Tests  2932 passed | 2 skipped (2934)

Then side by side:

    apps/mobile types (both tsconfigs)            exit 0
    apps/mobile lint (eslint .)                   exit 0
    services/agents, the two cost-map test files  Test Files  2 passed (2)     Tests  61 passed (61)

An earlier start of the whole phone app does not count: the shared packages were not built yet, so 127 files could not load. After the build, everything passed. My throwaway tests ran on 5c3ea1f75 and on e15619795.

## Not checked

- A phone, a simulator, a browser, the real API or a database. No database step was run.
- The app closed by the phone while a choice is on its way (kept in memory only, by design).
- Findings 7c, the second half of 8 and the last line of 10: by reading only.
- The small fixes were tried together, not one by one, and only against the tests named.

## Needs a real phone

- The line on Today and Explore: above the tab bar, with large text, with the keyboard open in search, and read out by a screen reader.
- A permission turned off on a weak connection, then back to Explore and Tilly.
- "Use my location" with a slow position.
- "pfp7 round 1, #11" (Activity for a screen reader) is still open.

## Verdict: no, not yet

May it land: no. Finding 1 should be closed first. It is about ten lines in one file, tried, and takes findings 2 and 3a with it. Nothing here is a blocker, and finding 1 is on main as well, so landing would not make that case worse. Findings 5 and 6 are new here and small; I would take them along. The rest can go to `docs/OPEN-ITEMS.md`.

## Rows for docs/OPEN-ITEMS.md

Finding 1 is not in the list, because it should be fixed before landing. Leave out the rows that are fixed with it.

| Item | Where | What | Size |
| --- | --- | --- | --- |
| pxrows2 round 1, #2 | `.review/pxrows2-r1.md`; apps/mobile/src/features/ask/useAiGate.tsx:74-80, 100 | A question held while Tilly is being turned off disappears without a word when that is refused. Fix: read the answer again after a refusal, then send it or ask. | minor |
| pxrows2 round 1, #3 | `.review/pxrows2-r1.md`; apps/mobile/src/features/ask/useAiGate.tsx:41-45, 57 | An open Tilly page can ask again although there is a yes. Fix: read again after a refusal and when the page comes back into view. | minor |
| pxrows2 round 1, #4 | `.review/pxrows2-r1.md`; apps/mobile/src/features/ask/useAiGate.tsx:82-101 | "Allow" on Tilly's card does not wait for a withdrawal on its way, so the server can end with "off". Fix: keep the buttons busy meanwhile. | minor |
| pxrows2 round 1, #5 | `.review/pxrows2-r1.md`; apps/mobile/src/features/tonight/TillyPicks.tsx:108 | Before real picks go in: the shelf is not read again once turning off personal picks is saved, so personal cards can stay. Fix: read it again then. | minor |
| pxrows2 round 1, #6 | `.review/pxrows2-r1.md`; apps/mobile/src/features/me/data/choices.ts:127 | The warning line can go while the page shows a choice the server does not have, if an older one landed last. Fix: read again when a saved choice takes a line away. | minor |
| pxrows2 round 1, #7 | `.review/pxrows2-r1.md`; apps/mobile/src/features/takes/TakeView.tsx:51-63; me/data/load.ts:84-93; place/ReviewsTab.tsx:183, 232-242; tonight/TonightScreen.tsx:179 | After a block or a deleted Take, a next page of comments or an older refresh can bring rows back, and two lists do not hear of a block. Fix: check `timesRemoved()` there too. | minor |
| pxrows2 round 1, #8 | `.review/pxrows2-r1.md`; apps/mobile/src/features/takes/Composer.tsx:156, 279-295 | The visit check still uses the place while location is being turned off. Fix: `useConsents` in place of its own read. | minor |
| pxrows2 round 1, #9 | `.review/pxrows2-r1.md`; apps/mobile/src/features/explore/hub/location.ts:199-205 | A place asked for before a sign-out can be used after it. Fix: drop it when the account has changed. | minor |
| pxrows2 round 1, #10 | `.review/pxrows2-r1.md`; apps/mobile/src/features/me/data/choices.ts:90; me/data/say.ts:12 | An error that is not from our API is told as "That wasn't saved", with a technical message; other pages say it after a server error too. Fix: leave out the code `unavailable`, plain words, and the same rule in `notSaved`. | minor |
| pxrows2 round 1, #11 | `.review/pxrows2-r1.md`; apps/mobile/src/shell/session.ts:215-219 | A session renewed while "I'm under 18" is being saved can put the older answer back. Fix: keep the person that is there when it changed meanwhile. | minor |
| pxrows2 round 1, #12 | `.review/pxrows2-r1.md`; apps/mobile/src/features/me/__tests__/keptChoices.test.tsx:247, 315 | No test holds what a 500 does to an unfollow and to "I'm under 18". Fix: a 500 row in those two tables. | minor |
