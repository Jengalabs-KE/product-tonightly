# pxrows3, review round 1 of 2: small open rows about Tilly's no, the saved account and the plan page

Reviewed commit: `bba0c5f7a`, against `origin/main` `db6d0bc89` (looked up again at the end: main has not moved).
Blockers: 0
Majors: 0
Minors: 8 (6 from this work, wholly or in this form; 2 older)
Tests: pass
Verdict: may it land: **yes**

I did not write this work. Report only: nothing was fixed. "Tried" means a throwaway test or a trial change with made-up people; none is committed. The repository is public, so triggers are in general words.

All 18 rows that it calls closed are closed. In no order that I tried does a web search start after a recorded no that the server could read, or one person see another's data. Take finding 1 first: it is one line, and people will see it.

## Findings

1. **[minor] A question stopped by a withdrawal says something untrue.** `apps/mobile/src/features/ask/components/TurnView.tsx:172`. New here.
   - Trigger: somebody takes the yes to Tilly back while a question is being worked out.
   - What happens: on the Ask page and on the sheet the question reads "Stopped. Tilly is on your newer question." There is no newer question. Those words were written for another case.
   - The stop itself is right, and nothing is lost. Nobody is led to a wrong act, so it is not a major.
   - Smallest fix, tried: say only "Stopped." when it is the latest question. One line.

2. **[minor] An answer cut short by one person's no is kept and given to others.** `services/agents/src/finder/router.ts:421`, `:529`, `:557`. New here.
   - Trigger: a no saved within the seconds in which a question is worked out. The same happens when the record cannot be read at that moment.
   - What happens: the short answer goes into the store of answers that everybody shares, for up to 4 hours with no result and up to 12 hours with places. Whoever asks the same gets it, with "Searching the web is off for now." So does the same person after a new yes.
   - The store holds no person and no words of the question as typed. Everybody still gets an answer, only a poorer one.
   - Smallest fix, tried: do not keep an answer that was cut short. 5 lines.

3. **[minor] Of two quick changes to the account, the page can show the older one.** `apps/mobile/src/shell/session.ts:268-276` (`setUser`). New in this form.
   - Trigger: a second change while the phone still writes the first.
   - The copy on the phone is right, and the next renewal puts the page right. It is always the same person's data.
   - Main shows it only when the two writes land in the other order. Here it also happens when they land in order.
   - Smallest fix, tried: show what is stored now, not what was handed in. One line. After it, none of my orders is wrong.

4. **[minor] An answer about an old time can be shown for a new time.** `apps/mobile/src/features/plan/data/usePlan.ts:220`. New here.
   - Trigger: the plan's time was moved, and in the next read only the time answers cannot be read.
   - What happens: the page keeps the answers it held and shows "Works for me" as the person's answer to the new time. The server has none. The next good read puts it right.
   - Main shows no answer then.
   - Smallest fix, tried: keep the held answers only while the day and the times of the plan are the same. 2 lines.

5. **[minor] The copy of a plan that is not the person's any more can come back once.** `usePlan.ts:213-216`, `:230-236`. Partly closed here; main always keeps the copy.
   - Trigger: a read that set out before the refusal lands after it. By reading only: the same when the page was left before the refusal came.
   - The next read drops it again. Without a connection it stays until then.
   - Smallest fix, tried for the first case: note the time of the refusal, and leave out any read that set out earlier. 3 lines.

6. **[minor] On the web, an account that waits to be deleted goes round in a circle on an invite.** `apps/web/app/(consumer)/seen/_components/SeenPages.tsx:316`. New here.
   - Trigger: such an account, with the terms still open, opens an invite link. It reads "Sign in to follow". The sign-in page sends it straight back.
   - Tried: the sign-in page opens the terms for every other signed-in account, but not for this one (`SignIn.tsx:155`).
   - Main offers Follow here, but by reading, the server takes no follow from such an account. So nobody loses anything that worked.
   - Smallest fix, not tried: count the open note only when the account does not wait to be deleted.

7. **[minor] An answer made for somebody signed out is given to a member who asks the same.** `router.ts` (the key of the stored answers). Main has it too.
   - A visitor gets no web search. The member then gets that answer without one, for as long as it is kept.
   - Smallest fix, not tried: put "may search the web" into the key.

8. **[minor] Two small things still happen after a no that comes while a question is worked out.** `router.ts:492`, `apps/api/src/modules/ask/stream.ts:257`. Main has both.
   - A count of what people look for (area, tags, kind) is still added when nothing was found. It holds no person and no words.
   - A no saved in the few thousandths of a second between the look and the reading of the question does not stop that one model call. The web step after it is stopped, and nothing is kept.
   - Smallest fix, not tried: ask `stopWeb` before the count too. The second is not worth a change.

## The seven points

### 1. The rows

The new tests of the branch were run on main's code. They fail there and pass here, so each trigger is still on main and gone here.

| Part | On main's code | On the branch |
| --- | --- | --- |
| Phone (session, plan, Tilly, arrival) | 15 failed, 117 passed (132) | all pass |
| Website (consents, Me, invite) | 3 failed, 19 passed (22) | all pass |
| API (a no, a pause) | 8 failed, 20 passed (28) | all pass |

Rows left, by reading. The reasons are true:

| Row | Reason |
| --- | --- |
| pxaiyes round 1 #4 and #7; the website never asks; pxrows2 round 3 #5 | The owner's choice, or tied to it |
| pxneeds round 2 #3 | Needs a new field in what a link's sign-in says |
| pxrows round 2 #5; WhatsApp words; microphone | Nobody can reach them today: WhatsApp and voice are off |

### 2. A no at each step

| The no is saved | Branch | Main |
| --- | --- | --- |
| Before the look | Refused. No model, nothing kept, no count | The same, but counted as asked |
| Just after the look | One model call. No web search, no words kept | Model, web search, words kept |
| While the model reads the question | No web search, no words kept | Web search, words kept |
| While the web search is out | The search and the reading of pages go on. No words kept | The same, but words kept |

- Page reading sends the text of the pages, not the person's words.
- The API's log holds no words in any of these.
- A withdrawal stops the running question on the phone. It never stopped somebody else's question, nor one asked after a new yes. An answered question stays, and is not told as stopped.
- A withdrawal that the server refused says "We couldn't confirm that was saved".

### 3. The other side

- **The wait of 3 seconds.** Eight saves and questions at the same time, with a standing yes: all answered, in about 0.3 seconds. The limit is met only when the person's own save hangs. The cleanup of old records takes the same lock, for a moment and one person at a time.
- **No answer recorded, or a yes:** nobody was refused.
- **The offline line:** it shows only when the read itself failed. With a phone that says "no internet" while our server answers, the card shows and the person can say yes.
- **"Not now" saved each time:** the last answer counts. A later yes opens Tilly again.

### 4. The saved account

I ran 690 orders of two sign-ins, a sign-out, a renewal and a change, twice: with the phone's writes in order, and overtaking each other.

| | Result on the branch |
| --- | --- |
| One person's data on another's page | 0 |
| A sign-out that comes back | 0 |
| An older change on the page | Only two changes one after the other: finding 3 |

Main has further wrong orders, such as a renewal beside a change. They are gone here.

### 5. The plan page

| Case | Result |
| --- | --- |
| A refused vote | The plain reason. Not shown as given, also when its page was left |
| A vote that waited, then sent | Shown as saved only after the server took it |
| A vote that waited, then refused | Told, and taken off |
| Time answers or totals that cannot be read | What was held stays. Finding 4 |
| A failed read (500, 429, 401, a refusal by something between us and the phone) | The copy stays |
| "Not found" or "not yours" from our own server | The copy goes, on the plan, vote and members pages. Finding 5 |
| The person is added again | The plan is back |

### 6. The two of pxneeds

- **Invite with an open terms note:** Follow is not offered. The sign-in page asks for the terms, then goes back to the invite. Finding 6 is the one exception.
- **One step at a time:** the phone does not open the terms or the name step on top of itself.

### 7. The tests

- 20 changes taken out, one at a time: 20 of 20 red, each only in the tests of its point.
- The `stopWeb` look before the deep search (`router.ts:447`) has no test. Not tried: that search is off.
- Older tests changed: `said-no.test.ts` (two places), `pause.test.ts`, `consents.test.ts`, `pxrows.test.tsx` (one). Each because the behaviour that was asked for changed. None weaker, none skipped.

Count lines on `bba0c5f7a`:

    phone, the whole app, nothing beside it   Test Files  193 passed (193)   Tests  3047 passed | 2 skipped (3049)
    web, the whole app                        Test Files  231 passed (231)   Tests  3060 passed (3060)
    services/agents, all                      Test Files  61 passed (61)     Tests  2897 passed (2897)
    API, ask module                           Test Files  20 passed (20)     Tests  191 passed (191)
    API, consents module                      Test Files  1 passed (1)       Tests  31 passed (31)
    API, neighbours (ask, consents, routes,
      coverage, contract, privacy)            Test Files  107 passed (107)   Tests  1477 passed (1477)
    types: api, agents, web, phone            exit 0
    lint: api, agents, web, phone             exit 0

No red test on the branch. My very first phone run was red, because the shared packages were not built in my copy. That was my set-up, not the branch. The full run above came after it.

The fixes tried for findings 1 to 5, all together:

    phone: plan, ask, session, Tilly, and my cases   Test Files  48 passed (48)   Tests  879 passed | 2 skipped (881)
    services/agents, all                             Test Files  61 passed (61)   Tests  2897 passed (2897)
    API: a no, and my cases                          Test Files  2 passed (2)     Tests  18 passed (18)

Not checked:
- A real phone, a simulator or a browser. The pages were drawn in a test page only.
- A real model or a real search host. Stand-ins were used.
- The deep search step, which is off.
- The whole phone app with the tried fixes in it.
- Page sizes of the website.

Needs a real phone:
- The stopped question on the Ask page and on the sheet, also with a screen reader.
- The offline line on a network that the phone calls "no internet" although it works.
- Back, after a tapped notification while the terms step is open.

## Rows for docs/OPEN-ITEMS.md

The branch takes its 18 rows out itself. Add these, unless round 2 closes them:

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxrows3 round 1, #1 | `.review/pxrows3-r1.md`; apps/mobile/src/features/ask/components/TurnView.tsx:172 | A question stopped by a withdrawal says "Tilly is on your newer question", and there is none. Fix, tried: only "Stopped." on the latest question. | minor |
| pxrows3 round 1, #2 | `.review/pxrows3-r1.md`; services/agents/src/finder/router.ts:421, 529, 557 | An answer cut short by one person's no is kept and given to others who ask the same, for up to 4 hours, or 12 with places. Fix, tried: do not keep it. | minor |
| pxrows3 round 1, #3 | `.review/pxrows3-r1.md`; apps/mobile/src/shell/session.ts:268-276 (`setUser`) | Of two quick changes to the account, the page can show the older one until the next renewal. The stored copy is right. Fix, tried: show what is stored. | minor |
| pxrows3 round 1, #4 | `.review/pxrows3-r1.md`; apps/mobile/src/features/plan/data/usePlan.ts:220 | After a plan's time was moved, an old time answer can be shown for the new time when the answers can't be read. Fix, tried: keep them only for the same time. | minor |
| pxrows3 round 1, #5 | `.review/pxrows3-r1.md`; apps/mobile/src/features/plan/data/usePlan.ts:213-236 | The dropped copy of a plan can come back until the next read, when an older read lands late or the page was left first. Fix, tried for the first: note the time of the refusal. | minor |
| pxrows3 round 1, #6 | `.review/pxrows3-r1.md`; apps/web/app/(consumer)/seen/_components/SeenPages.tsx:316 | An account that waits to be deleted, with open terms, goes round in a circle between an invite and the sign-in page. Fix, not tried: leave the note out for such an account. | minor |
| pxrows3 round 1, #7 | `.review/pxrows3-r1.md`; services/agents/src/finder/router.ts (key of the stored answers) | A member can get the answer made for a visitor, without a web search. Older than that work. Fix, not tried: put "may search the web" into the key. | minor |
| pxrows3 round 1, #8 | `.review/pxrows3-r1.md`; services/agents/src/finder/router.ts:492 | After a no while a question is worked out, a count without person or words is still added. Older than that work. Fix, not tried: look at the answer before the count too. | minor |
| pxrows3 round 1, test | services/agents/src/finder/router.ts:447 | Before the deep search is switched on: its look at the person's no has no test. | test repair |
