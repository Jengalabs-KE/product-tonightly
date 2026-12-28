# pxrows: short check of the repair

Round: 2 of 2, the last

Reviewed commit: baabb7d8e, against bb3d5d5c5 and main e15619795. Main had not moved at the end, and the branch already holds it, so no join was needed.

Blockers: 0

Majors: 0

Minors: 6

All 9 findings of round 1 are closed. Two of the six minors are new with this work, four are on main too. "Tried" means a throw-away test, run on the branch and on main. None of that is committed.

## Findings

Findings 1 to 4 and 6 are in `apps/mobile/src/features/plan/data/usePlan.ts`, lines as on the branch.

1. **[minor, new here] `:206`. A refused change can be told as "We couldn't check if…" though the plan was read.**
   - Trigger: a vote or an answer is refused, and other changes are saved during each of the three reads that follow. For example, quick votes on several places on a slow line.
   - What happens: the end after three reads answers "not read". The vote page then says "We couldn't check if your vote was saved", with the server's reason after it. By the code, that stays until the next tap there. For a time answer the next read puts it right. Nothing is told as saved.
   - Main: no. It gives the plain reason.
   - Smallest fix, tried: answer with the last read, and keep the held copy on the page. Each of these reads set out after the refusal, so it can judge it. In the diff below.
2. **[minor, main too] `:246`. A vote that waited for a connection can leave the page for a moment after it was sent.**
   - Trigger: an old read sets out before the waiting vote is sent and lands after it. The vote is shown as not given until the read that follows the sending, or the next one if that read fails.
   - Smallest fix, tried: count a sent waiting vote as a saved change. One line, in the diff below.
3. **[minor, main too] `:214`. A saved time answer goes off the page when the answers can't be read.**
   - Trigger: the answer is saved, and in the read after it only the answers fail. The page shows no answer and says nothing, until a read that works.
   - Smallest fix, tried: keep the answers and totals held before when a read has none. In the diff below.
4. **[minor, main too] `:425-432`. A vote refused after its page was left is still shown as given when the plan is opened again with no connection.**
   - The line "Your vote … wasn't saved" is there too, so the page says both. It is right after the first read.
   - Smallest fix, tried: take the vote out of the kept copy also when the page has gone. In the diff below.
5. **[minor, new here] `services/whatsapp/src/flows/user.ts:177`. JOIN refuses some people the app still takes.**
   - Trigger: a plan still open after its time, before its organiser moves it; or a plan with no time, after midnight in its city.
   - Tried: the app lets the person in, JOIN says that the plan has ended. Main counts them in on both. After the organiser moves the plan, JOIN works again.
   - Round 1 asked for this rule, and the hand-over names both limits. No code was found that saves a plan with no time. WhatsApp is off.
   - Smallest fix: a choice for before WhatsApp goes on. Either the app closes at the same moment, or JOIN stays open for as long as the app does.
6. **[minor, main too] `:221-228`. A person taken off a plan goes on seeing the copy they had.**
   - Trigger: the plan is open or was opened before, and the next read says it is not theirs. The page keeps the old copy until the app is closed or the person signs out. A change they make is refused, and the page says so.
   - Smallest fix, not tried: drop the kept copy when the server says the plan is not theirs.

## One fix for 1 to 4

Tried on a copy, not committed. The cases then come out right. In the plan folder one committed test goes red, as expected: it asks for "nothing" after three reads (`pxrows.test.tsx`, "a plan that keeps being changed…"). It should ask for the plan instead. No type error in the file.

    @@ refresh
    -        if (reads === MAX_READS) return null;
    +        if (reads === MAX_READS) {
    +          check(k, b, since);
    +          return b;
    +        }
    @@
    -      store(b);
    +      store({ ...b, totals: b.totals ?? held?.totals ?? null, availability: b.availability ?? held?.availability ?? null });
    @@ flush, after flushOutbox
    +    if (r.sent && memory.has(k)) savedAt.set(k, ++order);
    @@ vote, where a refused vote is put back
    +          memory.set(k, { ...cur, votes });
               store({ ...cur, votes });

## What was looked at

**1. The plan page.** The cases of round 1 are now in `pxrows.test.tsx`, and all are green. New cases:

| Case | Branch | Main |
|---|---|---|
| Three reads all overtaken: not loading, no false word, next read catches up | right | not a case there |
| The same, a time answer refused | "couldn't check", put right by the next read | plain reason |
| The same, a vote refused | "couldn't check" stays (1) | plain reason |
| Saved vote taken back, or changed, while an old read is out | right | wrong |
| Two quick votes on one place; then a refused one | right | right |
| Vote made with no connection, sent, old read lands | gone for a moment (2) | the same |
| Vote on a plan decided meanwhile | right, told as not saved | right |
| Totals after a saved vote, old read lands | right | wrong |
| Vote refused after the page was left, opened with no connection | shown as given, with the line (4) | the same |
| Vote saved after the page was left, page opened again | right | right |
| Vote saved on one page while another page of the plan reads | right on both | wrong |
| Change saved after its account signed out, page open or gone | nothing kept | right |
| Signed out with a vote on its way | no line, no copy | right |
| Taken off the plan, then a vote | refused and told; old copy stays (6) | the same |
| Answers can't be read after a saved answer | answer goes off the page (3) | the same |

Does a caller take "not read" for "no connection"? No. The callers that look at the result are the ones that judge a refused change. They say "couldn't check" and give the server's own reason. All the others ignore it.

Another person signing in was not played through as one flow. The copy is kept per account and emptied at sign-out, and a late change finds nothing to write to. The app's own test for that is green.

**2. JOIN.** With a database:

| Case | Result |
|---|---|
| 9pm to 2am, JOIN at half past midnight, open or decided | in |
| No time, one minute before midnight on its last day, open or decided | in |
| No time, a city on each side of the date line and Nairobi | in half an hour before that city's midnight, "has ended" half an hour after |
| No time, no city, no day | in |
| Open after its time, then moved by its organiser | refused, then in |
| Open after its time, not moved; no time, after midnight | refused, the app takes them (5) |

No switch was touched: WhatsApp stays off.

**3. The other minors, one look each.** 3, 4, 5 and 6: closed, each with a test. 7, 8 and 9: closed. The web line now has the phone's condition.

The redaction test goes red, on the right line, for a made-up number or name in each of these: a value in the details, a value deep in them, the name of a field, the action, the table name, the role, and the reason of a decision. As committed: 0 red in 40 runs.

**4. "4 failed on a database used before".** Main too. The same four in `order-and-crash.test.ts` fail there. They count rows of the whole database, so rows of an earlier run are counted as well. One test in `consent-race.test.ts` also failed on each side, not the same one. All green on a fresh database, on both sides. The tests are at fault, not this work.

**5. The new tests without their change.** More than the sample of six:

    phone, plan page and list     Tests  8 failed | 24 passed (32)
    message service, user-flows   Tests  3 failed | 38 passed (41)
    API, join.test.ts, database   Tests  3 failed | 8 passed (11)
    web, squareup.test.tsx        Tests  2 failed | 43 passed (45)

## Tests: pass

The phone run had nothing beside it. The others ran after it, some at the same time.

    whole phone app                Test Files  187 passed (187)            Tests  2907 passed | 2 skipped (2909)
    web, consumer pages            Test Files  138 passed (138)            Tests  2139 passed (2139)
    services/whatsapp              Test Files  30 passed (30)              Tests  917 passed (917)
    API WhatsApp, fresh database   Test Files  12 passed (12)              Tests  127 passed (127)
    API WhatsApp, offline          Test Files  5 passed | 1 skipped (6)    Tests  43 passed | 10 skipped (53)
    cost map                       Test Files  2 passed (2)                Tests  61 passed (61)

    main, fresh database           Test Files  12 passed (12)              Tests  121 passed (121)
    branch, used database          Test Files  2 failed | 10 passed (12)   Tests  5 failed | 122 passed (127)
    main, used database            Test Files  2 failed | 10 passed (12)   Tests  5 failed | 116 passed (121)

Types (phone and its node config, web, message service, API): no errors. Lint of the changed code files: no errors.

The tried fix, plan folder with the throw-away cases:

    Test Files  2 failed | 22 passed (24)    Tests  3 failed | 394 passed | 2 skipped (399)

The three red ones ask for the old ending after three reads: the committed one named above and two throw-away ones.

Not checked:
- A real phone, and the plan cases on the real server. They ran on the stand-in server.
- The real database stack. The database was a throw-away local one with stand-ins for the hosted parts. "Fresh" means a copy of a newly built one. Run the database tests again on the real stack when landing.
- The rest of the API, web, database and repository tests, and GitHub Actions.
- The whole phone app with the tried fix.
- Live totals over the real connection.

Verdict: may it land: yes. Nothing found says saved when it is not without also saying that it was not, and the six minors can follow as rows.

## Rows for docs/OPEN-ITEMS.md

    | pxrows round 2, #1 | `.review/pxrows-r2.md`; apps/mobile/src/features/plan/data/usePlan.ts (`refresh`) | A refused vote is told as "We couldn't check if…" when other changes are saved during all three reads after it, and stays so on the vote page. Fix, tried, in the review: judge by the last read. | minor |
    | pxrows round 2, #2 | `.review/pxrows-r2.md`; apps/mobile/src/features/plan/data/usePlan.ts (`flush`) | A vote that waited for a connection can be shown as not given for a moment after it was sent, when an old read lands. Older than that work. Fix, tried, in the review: count it as a saved change. | minor |
    | pxrows round 2, #3 | `.review/pxrows-r2.md`; apps/mobile/src/features/plan/data/usePlan.ts (`refresh`) | When only the time answers can't be read, a saved answer goes off the plan page until the next read. Older than that work. Fix, tried, in the review: keep the ones held before. | minor |
    | pxrows round 2, #4 | `.review/pxrows-r2.md`; apps/mobile/src/features/plan/data/usePlan.ts (`vote`) | A vote refused after its page was left is still shown as given when the plan is opened again with no connection, beside the line that says it wasn't saved. Older than that work. Fix, tried, in the review. | minor |
    | pxrows round 2, #5 | `.review/pxrows-r2.md`; services/whatsapp/src/flows/user.ts (`join`) | Before WhatsApp is on: JOIN says "has ended" on a plan still open after its time, or with no time after midnight in its city, while the app still takes people. Choose one rule for both. | minor |
    | pxrows round 2, #6 | `.review/pxrows-r2.md`; apps/mobile/src/features/plan/data/usePlan.ts (`refresh`) | A person taken off a plan goes on seeing the copy they had until the app is closed or they sign out. Older than that work. Fix: drop the copy when the server says the plan is not theirs. | minor |
    | pxrows round 2, used database | `.review/pxrows-r2.md`; apps/api/src/modules/whatsapp/test/order-and-crash.test.ts; consent-race.test.ts | On a database used before, four tests of the first file and one of the second fail, on main too. The first file counts rows of the whole database; the cause in the second was not looked into. The usual command builds a fresh one and is green. Fix: count only the test's own rows. | test repair |
