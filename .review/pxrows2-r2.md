# pxrows2, review round 2: choices that a person takes back on the phone

Reviewed commit: 9b1aa537b, against main 37d60549e.

Blockers: 0

Majors: 1

Minors: 10

I did not write this work. Report only: nothing was fixed. "Tried" means a throwaway test with made-up people; none is committed. The repository is public, so triggers are in general words. Paths are under `apps/mobile/src/features/` unless they start elsewhere.

The repair is good. The major of round 1 is closed, and so are nine of the minors 2 to 12; two are half closed. One way is left by which a question goes out after Tilly was turned off. Main has it too. The fix is three lines in one file, and I tried it.

## Majors

1. **[major] An "Allow" that is answered late counts again after a newer withdrawal.** `ask/useAiGate.tsx:154-164`. Main has it too.
   - Trigger: Tilly allowed on the card, on a slow line, and turned off in Permissions before the answer to that "Allow" has come. The server has the yes, then the no. Then the answer to the yes arrives.
   - What happens: the page takes the late yes as the newest word. The waiting question goes out, and so does the next one, until the page is read again. Permissions shows Tilly as off all the while. The same happens when the withdrawal is still on its way.
   - Tried three ways, once with the real Ask and Permissions pages. It failed each time, here and on main. The server does not check this permission itself, so nothing else stops it.
   - It is graded as finding 1 of round 1 was: the result is the same, though this trigger is rarer.
   - Smallest fix, tried alone: take `takenBack("consent", C_AI.type)` before the answer goes out. After it is saved, use `know(back() ? "no" : "yes")`. All three cases are then right, and the 12 tests of `tillyStaysOpen.test.tsx` stay green.

## Minors

2. **[minor] After a withdrawal that nobody confirmed, a question still goes out if the server has the old yes.** `ask/useAiGate.tsx:76-79`. Main sends it at the tap, so this is better than main.
   - Trigger: Tilly turned off, with a lost connection or no answer in 15 seconds, and the server did not get it, or not yet. A question asked meanwhile goes out by itself.
   - The hand-over names it: "the server's word counts". The person is told that the withdrawal could not be confirmed, and Permissions shows Tilly as on. It is not what "never on a yes from before a withdrawal" says, so it is the owner's choice. Tried.
   - Smallest fix, not tried: after a withdrawal that was not confirmed, treat a yes from the server as "ask again". A real refusal can go on counting as it does now.

3. **[minor] A "Not now" that was not saved is forgotten when the page is closed.** `ask/aiConsent.ts:63-67`. Main has it too.
   - Trigger: the card shows because the answer could not be read, "Not now" is tapped, and that is not saved either. On the open page it holds. Opened again with a connection, the page uses the server's older yes. Tried.
   - Smallest fix, not tried: send that "no" as a kept choice (`choose`), so that it counts at once and leaves the line.

4. **[minor] The card's buttons can stay busy.** `ask/useAiGate.tsx:154-155`. Main has it too.
   - Trigger: "Allow" or "Not now", and the call never ends. There is no limit of 15 seconds here, as there is for everything else. The question hangs without a word until the page is closed. Tried.
   - After a withdrawal that was saved, refused, lost or late, the buttons do come back.
   - Smallest fix, tried: the same limit, then the line that is there already.

5. **[minor] The line "We couldn't save your answer. Check your connection and try again." is not always true.** `ask/useAiGate.tsx:158`. New here, because the line was never seen before.
   - a. The answer was saved and only the reply was lost: the server has the yes. Tried.
   - b. The server refused, or had an error: the connection is fine. Tried.
   - c. The line stays after the page has read the yes and the question has gone out. Tried.
   - Smallest fix, not tried: the words of `notSaved(e)`, and clear the line when a yes comes in.

6. **[minor] What the last person tapped on the card can touch the next person.** `ask/useAiGate.tsx:155-162`. Main has it too.
   - Trigger: somebody else signs in while the first person's answer is on its way.
   - After "Allow", the new person sees the line about an answer that they never gave. After "Not now", the new person is asked although they have a yes. No question goes out in the wrong name. Tried.
   - Smallest fix, tried: do the check for another person right after `setBusy(false)`, before anything else is set.

7. **[minor] Without a connection, somebody with a yes is asked for permission again.** `ask/useAiGate.tsx:79, 133`. New here when the page comes back into view; main has it only for a page opened without a connection.
   - The yes no longer counts until it is read, and that read fails. The Ask page then shows "Ask Tilly, our AI helper?" in place of its own words for no connection. The bar at the top of the app still says "You're offline". Only after "Allow" does the card say so too. Tried. The Tilly sheet is right: it sends and asks nothing while offline.
   - Smallest fix, not tried: when the read fails for lack of a connection, say that, and keep the question.

8. **[minor] Of two questions asked while the answer is read, the first goes without a word.** `ask/useAiGate.tsx:129`. New here each time the page comes back into view; main has it only at opening.
   - The second one goes out once. The waiting line speaks of "your question". Tried.
   - Smallest fix, not tried: keep the composer busy while a question waits, or say which question waits.

9. **[minor] A question can go out from a page that was closed.** `ask/useAiGate.tsx:154-164`. Main has it too.
   - Trigger: "Allow" on a slow line, and the page closed before the answer. The question is sent although nobody will see the reply, and it may use up one Ask. Tried. A question that only waits for a read does not go out: right.
   - Smallest fix, not tried: drop the waiting question when the page is closed.

10. **[minor] Finding 10 is half closed: an empty answer, or somebody else's JSON, is still told as "That wasn't saved".** `me/data/say.ts:18`. Main has it too.
    - Trigger: something between the phone and the server answers with a 4xx that has no body or its own JSON. The client gives this the code `internal`, not `unavailable`. Tried with 408 in both forms.
    - Smallest fix, tried: also leave out `internal` when the message is the client's own ("HTTP 408"). A refusal of our API with a code that this app does not know yet keeps its words.

11. **[minor] Finding 11 is half closed: a change saved while the phone writes the renewed session is still undone.** `apps/mobile/src/shell/session.ts:175-184`. Main has it too.
    - a. The answer of the renewal is in, and the phone is writing it down. "I'm under 18" saved at that moment goes back on the page. The copy on the phone has the new one. Tried. The time is very short.
    - b. If that write takes longer than a whole sign-in by somebody else, the app shows the first person while the calls go out for the second. Tried with a write that I held back. Not likely on a real phone.
    - Smallest fix, tried for both: after the write, stop when the sign-in has changed, and take the person from what is stored.

## The seven points

| Point | Result |
| --- | --- |
| 1. Tilly's page, with a no | Right in these cases: saved, refused, saved with the answer lost, late, two withdrawals with the first one late, the app at the back and the page behind another, off on another phone, closed and opened again after a saved one, a question held for the last person. Not right: findings 1, 2 and 3. |
| 1. Tilly's page, with a yes | A waiting question goes out once, also when the page and the app come back together. A slow line is told after a second. A page that is closed drops it. Findings 4, 7, 8 and 9. **Speed:** opening the page makes one read, as main does, and the first question waits for that one alone. Coming back into view costs one more small read. |
| 2. The card | The buttons come back after every end of a withdrawal. Findings 4 and 5 for the rest. |
| 3. Findings 5 to 12 | See below. |
| 4. The words | Right for our own refusal (400, 401, 429, and a code that is new to the app), a page, 502, a cut-off answer and no connection. Finding 10 for the rest. All eleven calls of `notSaved` are about a save, so the words fit. |
| 5. The renewed session | With somebody else signing in, a sign-out, or an app start after it: the right person each time, and nobody signed out. Finding 11 is what is left. |
| 6. The tests | See below. |
| 7. The join | See below. |

### Findings of round 1

| Finding | State | Case tried |
| --- | --- | --- |
| 1, 2, 3 | closed | see point 1 |
| 4 | closed | "Allow" tapped while the withdrawal is on its way sends nothing; the buttons come back |
| 5 | closed | a withdrawal answered late, and one refused: the shelf is read again each time (main: not) |
| 6 | closed | their case, and an older one refused after the newer was saved: no line, and the page shows what the server has |
| 7 | closed | comments: the next page adds nothing, and the button goes on working. "Yours": a read from before a deletion is asked for again. An event's Takes: read again, and more can be asked for |
| 8 | closed, both halves | withdrawn with the answer lost: the open Take asks, and reads no place. Refused: the check works again |
| 9 | closed | their case for the place; for the yes, which had no test: answered after a sign-out, no place is read |
| 10 | half | finding 10 |
| 11 | half | finding 11 |
| 12 | closed | with a 500 counted as a refusal, both new rows go red |

### Red without its change

Eighteen changes taken out, each alone. All eighteen turned tests red, and only tests of that point:

- Tilly: the read after a withdrawal; the read when the page is back in view; the busy buttons; the line above the card; the "Not now" that was not saved; the waiting line;
- the read when a line goes; the next comments; the older refresh; a place's Takes; the friends' row; the visit check; the place after a sign-out; the picks;
- somebody else's page; the plain words; the renewed session; a 500 is no refusal.

### The older tests

None is weaker. In the refusals only the answer changed, from 500 to 400, because "That wasn't saved" is now true only then. The four stand-ins for the router got one empty function. No assertion changed, none was skipped or taken out.

## The join

Main is still 37d60549e, and the branch holds it already, so the branch is the join.

`pxneeds-fix1` is pushed (4890a3727, its hand-over still says "started"). A private trial merge with it, not pushed: **nothing clashes**. Two files are changed on both sides and join by themselves: `apps/mobile/src/shell/__tests__/onePersonStores.test.ts` and `docs/OPEN-ITEMS.md`. On that merge the phone app's types are right, and six test files around both changes pass. Look again when that branch is finished.

## Tests: pass

The whole phone app once, with nothing beside it, node 22, four cores:

    apps/mobile, vitest run     Test Files  189 passed (189)    Tests  2964 passed | 2 skipped (2966)

Then side by side:

    services/agents, the two cost-map test files  Test Files  2 passed (2)     Tests  61 passed (61)
    apps/mobile types (both tsconfigs)            exit 0
    apps/mobile lint (eslint .)                   exit 0

On the trial merge with `pxneeds-fix1`:

    six test files of apps/mobile                 Test Files  6 passed (6)     Tests  135 passed (135)
    apps/mobile types (the app's tsconfig)        exit 0

With the tried fixes of 1, 4, 6, 10 and 11 together, in private:

    all of Tilly, the kept choices, the session   Test Files  21 passed (21)   Tests  484 passed (484)

My throwaway tests: 49 on this branch, most of them on main as well. One of them (two withdrawals) went red once on a busy machine, because I had cut the limit of 15 seconds to 60 milliseconds. With the real limit for the second withdrawal it passed three times out of three.

## Not checked

- A phone, a simulator, a browser, the real API or a database. No database step was run.
- The whole phone app on the trial merge: only types and six files.
- The fixes marked "not tried".
- What the server does with this permission: the hand-over's notes were not checked again.

## Needs a real phone

- Tilly's waiting line: how it looks above the composer, and whether a screen reader says it.
- "Allow" with no connection and on a very weak one: how long the phone itself waits (finding 4).
- Tilly turned off on a weak connection, then back to an open Tilly page.
- The list of round 1 still stands: the line on Today and Explore, "Use my location" with a slow position, and "pfp7 round 1, #11".

## Verdict: no, not yet

May it land: no. Finding 1 should be closed first: three lines in one file, tried, and it needs a test. Findings 4, 6, 10 and 11 are a few lines each and also tried; I would take them along. Nothing here is worse than main in what goes out, so landing first would do no new harm if the owner prefers that. Finding 2 is a choice for the owner. The rest can go to `docs/OPEN-ITEMS.md`.

## Rows for docs/OPEN-ITEMS.md

Finding 1 is not in the list, because it should be fixed before landing. Leave out the rows that are fixed with it.

| Item | Where | What | Size |
| --- | --- | --- | --- |
| pxrows2 round 2, #2 | `.review/pxrows2-r2.md`; apps/mobile/src/features/ask/useAiGate.tsx:76-79 | Owner's choice: after a withdrawal that nobody confirmed, a question still goes out when the server has the old yes. Fix: ask again then. | minor |
| pxrows2 round 2, #3 | `.review/pxrows2-r2.md`; apps/mobile/src/features/ask/aiConsent.ts:63-67 | A "Not now" that was not saved is forgotten when the page is closed. Fix: send it as a kept choice. | minor |
| pxrows2 round 2, #4 | `.review/pxrows2-r2.md`; apps/mobile/src/features/ask/useAiGate.tsx:154-155 | The buttons on Tilly's card stay busy when the call never ends. Fix, tried: the limit of 15 seconds. | minor |
| pxrows2 round 2, #5 | `.review/pxrows2-r2.md`; apps/mobile/src/features/ask/useAiGate.tsx:158 | "We couldn't save your answer. Check your connection" also shows when it was saved, after a server error, and after the question has gone out. Fix: the words of `notSaved`, and clear the line on a yes. | minor |
| pxrows2 round 2, #6 | `.review/pxrows2-r2.md`; apps/mobile/src/features/ask/useAiGate.tsx:155-162 | An answer on Tilly's card that comes back after somebody else signed in leaves its line, or a needless ask, for the new person. Fix, tried: check for another person first. | minor |
| pxrows2 round 2, #7 | `.review/pxrows2-r2.md`; apps/mobile/src/features/ask/useAiGate.tsx:79, 133 | Back on the Ask page without a connection, somebody with a yes is asked for permission again. Fix: say that there is no connection, and keep the question. | minor |
| pxrows2 round 2, #8 | `.review/pxrows2-r2.md`; apps/mobile/src/features/ask/useAiGate.tsx:129 | Of two questions asked while the answer is read, the first goes without a word. Fix: keep the composer busy, or say which one waits. | minor |
| pxrows2 round 2, #9 | `.review/pxrows2-r2.md`; apps/mobile/src/features/ask/useAiGate.tsx:154-164 | A question goes out from a page closed while "Allow" was on its way. Fix: drop it when the page is closed. | minor |
| pxrows2 round 2, #10 | `.review/pxrows2-r2.md`; apps/mobile/src/features/me/data/say.ts:18 | A 4xx that is not from our API, with no body or its own JSON, is told as "That wasn't saved". Fix, tried: also leave out `internal` when the message is the client's own. | minor |
| pxrows2 round 2, #11 | `.review/pxrows2-r2.md`; apps/mobile/src/shell/session.ts:175-184 | A change of the account, or another sign-in, while the phone writes a renewed session can be undone on the page. Fix, tried: after the write, check the sign-in and take the stored person. | minor |
