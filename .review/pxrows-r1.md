# pxrows: check of the ten small rows

Round: 1 of 2

Reviewed commit: bb3d5d5c5, the end of the pxrows branch, on a private join with main e15619795, still the newest main at the end. The one conflict was `docs/OPEN-ITEMS.md`: the rows of both sides stay, but for the two this work closed.

Blockers: 0

Majors: 2

Minors: 7

Plan paths are under `apps/mobile/src/features/plan/`. "Tried" means a throw-away test on the stand-in server, run on the join and on main. None of that is committed.

## Majors

1. **[major, new here] `data/usePlan.ts:411` (`patch`) and `:191-200` (`refresh`). An answer saved after its page was left is not shown on the page opened again.**
   - Trigger: a time answer on a slow connection, the page left before the reply, the plan opened again.
   - What happens: the answer is saved, but the open page goes on showing no answer, or the older, different one. It lasts until the next read: 15 seconds, or 60 when live updates are on.
   - Tried both ways: a first answer, and an answer changed from "Works for me" to "Can't make it". Wrong on the join, right on main.
   - Cause: the page that has gone raises the number of the copy, but keeps nothing (`store` stops when the page has gone). The read made to show the answer then counts as old and is dropped.
   - Smallest fix, tried: the diff below. Add one test: page left, opened again, then the reply.

2. **[major, new here] `data/usePlan.ts:45-46`. A test of the phone app is red with this work.**
   - Trigger: the whole phone run. `src/shell/__tests__/onePersonStores.test.ts` lists everything the app keeps in memory. `copyAt` and `order` are new and not on it. Red each time on the join, green on main.
   - The hand-over ran the plan and night folders only, so it was not seen.
   - Nothing is kept that should go: `copyAt` is emptied with the person, `order` is a number only. Only the list lacks them.
   - Smallest fix, tried: the two lines in the diff below.

## Minors

3. **[minor, new here] `data/usePlan.ts:194-199`. A saved answer can be told as not saved.** Trigger: an answer is saved but its reply is lost, and another change is saved while the page looks. The look is dropped, so the page judges by its old copy: the button goes back and "try again" is shown, until the next read. Tried: wrong on the join, right on main. Fix: read again instead of dropping. In the diff below.
4. **[minor, main too] `data/usePlan.ts:257-259`. The refusal of the second of two quick yeses is still not told when the page was left.** Trigger: an "I decide" plan, two quick yeses, the page left, the time changed between them. On an open page it is closed. Tried. Settle it before `I_DECIDE` is on in production. The diff below closes it.
5. **[minor, new here] `data/usePlan.ts:286`. "We couldn't check if your time answer was saved" stays on a plain plan that shows the answer.** Trigger: the same answer tapped again with no connection, then the plan is read. Main says nothing there. The words are true, and round 4 of pfp5 expected them, but no read ever takes them away. Fix: use the "held already" rule for a lost connection only on plans with a version (`iDecide.rev`). Not tried.
6. **[minor, main too] `data/usePlan.ts:365-371`. A slow read still takes a saved vote off the page.** Trigger: a read that set out before the vote lands after it. The vote is shown as not given until the next read. Tried: the same on main. The hand-over names it as a limit, but no row has it. Fix: give the copy a new number when a vote is saved, and put the vote into it.
7. **[minor, main too] `supabase/tests/idecide_phone_redaction_test.sql:71`. A false alarm in about 1 run in 100.** See point 4 below. Fix, tried, 0 red in 1,000: leave the two hashes and the time out of the search, `(to_jsonb(a) - 'prev_hash' - 'row_hash' - 'created_at')::text`.
8. **[minor, main too] `services/whatsapp/src/flows/user.ts:177-179`. JOIN still counts a person in on two kinds of plan whose day has passed.** Trigger: a decided plan with no time set, and a plan still open after its time. Tried with a database. Neither was in the row. Fix: give the plan summary its last day, and use it when there is no time; for an open plan look at the end of its window too.
9. **[minor, main too] `apps/web/app/(consumer)/night/_night/SquareUpView.tsx:512`. "Ask in the plan" still shows on a called-off or ended plan,** where the message box is gone as well. The phone leaves it out. The hand-over says so. Fix: the phone's condition.

## One fix for 1 to 4

About a dozen lines, tried on a copy and not committed. The cases of 1, 3 and 4 then come out right and the list test is green. The plan and night folders pass with no test changed but the list (count below). Types and lint: no errors.

    +++ b/apps/mobile/src/features/plan/data/usePlan.ts   (refresh)
    -    const since = linesSoFar();
    -    const at = ++order;
         try {
    -      const b = await loadBundle(api, kv, myId, planId);
    -      // A read that set out before the copy we hold was made says nothing newer: the copy stands.
    -      const newer = memory.get(k);
    -      if (newer && (copyAt.get(k) ?? 0) > at) {
    -        store(newer);
    -        return newer;
    -      }
    -      copyAt.set(k, at);
    +      let since: number, at: number, b: PlanBundle;
    +      // A read that set out before the copy we hold was made may lack what was saved since: the plan is read again.
    +      do {
    +        since = linesSoFar();
    +        at = ++order;
    +        b = await loadBundle(api, kv, myId, planId);
    +      } while (memory.has(k) && (copyAt.get(k) ?? 0) > at);
    +      // Only a page that is open keeps what it read, so only then does the copy have a new number.
    +      if (alive.current) copyAt.set(k, at);
           store(b);
    +++ (patch)
           copyAt.set(k, ++order);
    -      store(fn(cur));
    +      const next = fn(cur);
    +      // Kept also when this page has gone: the ones open now show it.
    +      memory.set(k, next);
    +      store(next);
    +++ b/apps/mobile/src/shell/__tests__/onePersonStores.test.ts
    +  "src/features/plan/data/usePlan.ts: copyAt": GOES,
    +  "src/features/plan/data/usePlan.ts: order": COUNT,

## What was looked at

**1. The plan page.**

| Case | Join | Main |
|---|---|---|
| Slow answer, page left and opened again | wrong (1) | right |
| The same, an older answer changed | wrong (1) | right |
| Saved, reply lost, another change saved meanwhile | wrong (3) | right |
| "I decide", two quick yeses, time changed between, page open | right | wrong |
| The same, page left | wrong (4) | wrong |
| "I decide", refused while the page is covered, then uncovered | right, said once | right |
| No connection, then a second yes that is saved | right, no line stays | right |
| The same answer again with no connection, then read | line stays (5) | right |
| An old read after a saved answer, page open | right | wrong |
| An old read after a saved vote | wrong (6) | wrong |

The slow-read guard did make something stale stay: findings 1 and 3. The vote page's count (`Vote.tsx`) follows the server's own rule for who gets counts: right.

**2. WhatsApp join.** A plan called off, ended, or decided with its time over says so before anybody is counted in. "Joined" goes out only with a seat. For open and still-running decided plans the path is unchanged, so nobody who got in before is refused. Finding 8 is what is left. Somebody in line who gets a seat later is never told as "joined"; nothing was found that acts on that event. No switch was touched: WhatsApp stays off.

**3. The web line, the scripts, the shaky test.**
- Web line: right, one condition. Finding 9 is next to it.
- Side scripts: right, no more than needed. Both databases build with all 169 steps, and the terms test gives 28 ok in each. With main's warehouse script it stops with an error.
- Shaky test: only waits were added, no expected value changed. Green in the whole run. The old failure was not made to happen, here or there, so it can't be called proven.

**4. The two files that failed once.**
- **Phone redaction: cause found, on main too. It is the test, not the protection.** The last search looks for "0700" in whole log rows. Those rows also hold two random hashes and the time to the microsecond, and by chance these hold "0700" too. 16 red in 2,060 runs over both databases, always this one line. In the 6 of them looked into, every hit was in a hash or the time, and none held the words. With those three fields left out: 0 red in 1,000 runs. It has nothing to do with this work.
- **Guest pitches: cause not found.** 0 red in 1,160 runs over both databases, 100 of them while other files ran in the same database, and green in all 6 runs of all files. The code shows no random value, no shared row that stays, and only dates a few days ahead. When three whole runs shared one database, other files stopped on a deadlock, as older hand-overs also saw. That could be the cause if two runs met, but it was not seen for this file.
- Both side databases, all 79 files, once alone: all green.

**5. The new tests without the change.** All of them, not a sample of six:

    phone, pxrows.test.tsx            Tests  7 failed (7)
    message service, user-flows       Tests  2 failed | 34 passed (36)
    API, join.test.ts, database       Tests  2 failed | 5 passed (7)
    web, squareup.test.tsx            Tests  1 failed | 42 passed (43)
    terms records, main's script      stops with an error: no record of steps

**The rows taken out of `docs/OPEN-ITEMS.md`:**

| Row | Closed? |
|---|---|
| pfp5 check 4, #1 and #3 | yes |
| pfp5 check 4, #2 | on an open page; not when the page was left (4) |
| pfp5 check 3, #2 | on an open page; the fix brought in 1 and 3, and votes are not covered (6) |
| pfp5 check 3, #3 and #4 | yes |
| pfgapm check, #1 | yes |
| pxshaky | can't be proven; fair to take out |
| pxwaminor round 2, #1 and #2 | yes, as the rows were written |
| pxblock round 3, #1 | yes |
| pxtermt | yes |

## Tests: fail

On the join. The phone run was alone; the others ran after it, some at the same time.

    whole phone app            Test Files  2 failed | 185 passed (187)     Tests  2 failed | 2898 passed | 2 skipped (2902)
    web, consumer pages        Test Files  138 passed (138)                Tests  2137 passed (2137)
    services/whatsapp          Test Files  30 passed (30)                  Tests  912 passed (912)
    API WhatsApp, database     Test Files  12 passed (12)                  Tests  123 passed (123)
    API WhatsApp, offline      Test Files  5 passed | 1 skipped (6)        Tests  43 passed | 10 skipped (53)
    cost map                   Test Files  2 passed (2)                    Tests  61 passed (61)

The two red ones in the phone app:
- `onePersonStores.test.ts`: major 2.
- `place/__tests__/premium.test.tsx`, M3-13: the known shaky one, already a row. Alone it passed on the join: `Tests  18 passed (18)`.

Types (phone and its node config, web, message service, API): no errors. Lint of the changed files: no errors. Both scripts parse.

The tried fix, on a copy, plan and night folders and the list test:

    Test Files  33 passed (33)   Tests  627 passed | 2 skipped (629)

Not checked:
- A real phone. Covering a page was tried with a stand-in for the navigator.
- The plan cases on the real server.
- The size of the web plan page's first screen, which the hand-over gives.
- The rest of the API, web and repository tests, and GitHub Actions.
- The whole phone app with the tried fix.

Verdict: may it land: no. Fix majors 1 and 2 first; the diff above does both, with minors 3 and 4. Then one short round on `usePlan.ts` and the whole phone run is enough. The WhatsApp, web, script and shaky-test commits are fine as they are and could land alone.

## Rows for docs/OPEN-ITEMS.md

Rows 3 and 4 only if the diff above is not taken. Majors 1 and 2 get no row: they are to be fixed before landing.

    | pxrows round 1, #3 | `.review/pxrows-r1.md`; apps/mobile/src/features/plan/data/usePlan.ts | An answer that was saved, its reply lost, can be told as not saved when another change is saved while the page looks. It rights itself at the next read. The fix is in the review, tried. | minor |
    | pxrows round 1, #4 | `.review/pxrows-r1.md`; apps/mobile/src/features/plan/data/usePlan.ts | Before `I_DECIDE` is on in production: two quick yeses with the time changing between them, and the page left: the refusal of the second is not told. The fix is in the review, tried. | minor |
    | pxrows round 1, #5 | `.review/pxrows-r1.md`; apps/mobile/src/features/plan/data/usePlan.ts | On a plain plan, the same time answer tapped again with no connection leaves "We couldn't check if your time answer was saved" on the page, also after the plan is read and shows it. Fix: use the "held already" rule for a lost connection only on "I decide" plans. | minor |
    | pxrows round 1, #6 | `.review/pxrows-r1.md`; apps/mobile/src/features/plan/data/usePlan.ts | A slow read that set out before a vote was saved can land after it; the vote is then shown as not given until the next read. Fix: count a saved vote as a saved change. | minor |
    | pxrows round 1, #7 | `.review/pxrows-r1.md`; supabase/tests/idecide_phone_redaction_test.sql | The last log search is red by chance in about 1 run in 100: it also searches random hashes and the time. The protection itself works. Fix: leave `prev_hash`, `row_hash` and `created_at` out of the search. | test repair |
    | pxrows round 1, #8 | `.review/pxrows-r1.md`; services/whatsapp/src/flows/user.ts | JOIN still counts a person in on a decided plan with no time whose day has passed, and on a plan still open after its time. WhatsApp is off. Fix: use the plan's last day, and the end of the window for an open plan. | minor |
    | pxrows round 1, #9 | `.review/pxrows-r1.md`; apps/web/app/(consumer)/night/_night/SquareUpView.tsx | On the web, "Ask in the plan how to pay them." still shows on a called-off or ended plan, where the message box is gone. Fix: leave it out there, as the phone does. | minor |
    | pxrows round 1, guest pitches | `.review/pxrows-r1.md`; supabase/tests/ps11_guest_pitches_test.sql | Failed once in a side database; cause not found, 0 red in 1,160 runs since. If it is red again, keep the output. | test repair |
