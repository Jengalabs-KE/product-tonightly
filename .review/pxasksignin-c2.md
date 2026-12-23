Round: 2 (check of the first fix)
Findings: 3
Blockers: 0
Majors: 0
Minors: 3
Tests: pass

Reviewed: `origin/claude/pxasksignin-fix1-7k3qla` at `07e66d6bf`, with `origin/main` at `0730253ec`. The branch already holds that main, so the local merge changed nothing. Not pushed.
Reviewer: a fresh session that built neither the work nor the fix.

**Verdict: both majors are closed. No blocker or major is left. It can land.**

## The four questions

| Question | Answer |
|---|---|
| Major 1: does an ended sign-in still get an answer? | **Closed.** The person gets a visitor's answer, under the visitor limit. The notice says their saved allergies and diet were not used, with "Sign in again" beside it. It also shows after a reload, on the next question, and when the answer itself fails. |
| Major 2: do browsers that block storage share one limit? | **Closed for Ask.** No device number is sent, so the API counts the address. Also right when storage can be read but is full. |
| Is anyone told their allergies were used when they were not, or treated as another person? | **No, in every case tried** (below). Two gaps the browser cannot know about are under "Limits to accept". |
| Can the visitor limit now be escaped? | **Not without end.** The fix opens no new way round it. The device number is kept by the browser, so it is a fair-use count and not proof of who is asking. The firm stop is the count per address, which the browser cannot change: 20 Asks a day today (see "Older faults", 1). |

## What was tried

The real Ask page and session code, mounted, with made-up people. These are on top of the branch's own 25 tests.

| Case | Result |
|---|---|
| A's answer is on screen, then B signs in on the same page | Only B's answer shows, no notice |
| B signs in while the visitor's answer for A is on its way | Only B's answer shows, no notice |
| B is stored while A's sign-in is being renewed and the API reports a conflict | One Ask, as B |
| A signs out elsewhere during the same conflict | Asked as a visitor, with the notice |
| The sign-in ends by itself while A's answer is on screen | A's answer goes; a visitor's answer shows with the notice |
| Visitor's answer kept, then a sign-in that ended, back within 5 minutes | The notice shows |
| "Sign in again" pressed, then back without signing in | The notice still shows |
| A 401 that comes from a proxy and not from our API | "Try again in a moment", sign-in kept |
| Chosen sign-out, then Ask opened again | A plain visitor's answer, no notice |

**Visitor count, on the real count code and its real database function** (throwaway Postgres 16, only the limit table and function):

| Case | Answered |
|---|---|
| One browser, 12 Asks | 10 |
| No device number, own address, 12 Asks | 10 |
| No device number, a second address, 3 Asks | 3, so nothing is shared between addresses |
| One address, many browsers | 20 in all |

**Do the tests hold the fix?** I broke eight lines one at a time. Six broke a test: the notice on the visitor's answer, the ended mark, the shared device text, clearing the mark on a chosen sign-out, the person in the answer's key, and the no-go areas in the answer cache. Two did not. One is a second guard for something already guarded. The other is finding 2.

**The older answer-cache point from round 1** is fixed. The no-go areas are in the key, sorted, and the test fails without the line.

**The shared session code** (`SessionProvider.tsx`) was read line by line, as the builder asked. Both changed behaviours are right and safer than before: a call begun for one person is never sent as another, and a sign-out elsewhere during a conflict is respected.

## Findings

1. [minor] `apps/web/app/(consumer)/ask/AskAnswer.tsx:75`. **The notice can speak to the wrong person.** The mark stays until someone signs in and then signs out by choice. On a shared computer, the next visitor reads "Your sign-in has ended. Your saved allergies and diet were not used here", though they never had an account. Someone who saved no allergies reads it too. Nothing about the earlier person is shown, and the mistake is on the safe side. Fix, words only: "The last sign-in on this browser has ended. No saved allergies or diet were used here. Sign in to use yours."
2. [minor] `apps/web/src/consumer/session/SessionProvider.tsx:182`. **The check that a renewed sign-in is the same person's has no test.** With it taken out, all 25 tests still pass, because the Ask page has its own guard. Every other signed-in call relies on this line. I tested it on its own and it works. Fix: add that test (start a call for A, store B during the renewal, expect no token).
3. [minor] `apps/web/src/consumer/session/ended.ts:4,21`. **With storage blocked, the notice can outlast a chosen sign-out.** After "Sign in again", signing in and then signing out by choice, Ask still says the sign-in has ended, until the page is reloaded. An Ask page that is open during a chosen sign-out also says it once. Both warn too much, never too little. Fix: clear the value on sign-in.

## Older faults, not from this branch and not counted

1. **The address limit for visitors is 20 a day, not the 200 that the code and its README say** (`apps/api/src/modules/ask/store.ts`, `take`). The member's cap of 20 is passed in and the lower of the two is used. So everyone signed out on one shared network gets 20 Asks between them, then reads that they used "today's 10". A browser with no device number gets fewer still there, because other people's Asks at that address count against its 10. This corrects round 1, which said 200. It is still better for the web than main, where the whole address had 10. It keeps the limit tight, but offices and mobile networks will meet it. It needs its own task, and Nilay should choose the number. I would rate it major for launch.
2. **Browsers that block storage still share one device text when they ask for a sign-in code** (`apps/web/src/consumer/session/SignIn.tsx:140,150`), as the builder noted. They then share one limit there too, so some may be unable to sign in. Same small cure as here: send none. It needs its own task. I would rate it major.

## Limits to accept

- If the browser itself clears its storage, both the sign-in and the mark are gone, so Ask shows a plain visitor's answer. The page then shows them as signed out. The same holds after a reload with storage blocked.
- A sign-in that ended before this release left no mark, so its owner sees no notice until they sign in again.
- The plan page is about 5 bytes under its 300 KB limit (the builder's figure; the check shows 300.0 KB and passes). The next change to shared web code will probably break the check. Save weight there first.

## Tests

- Diff tests with the files beside them (ask-signed-in, ask-page, ask-tilly, plus, consumer, lib): `Test Files  6 passed (6)`, `Tests  278 passed (278)`.
- Wider web run (Ask, Plus, sign-in, view-as, Me, Takes, and the shared consumer, component and plan tests): `Test Files  124 passed (124)`, `Tests  2073 passed (2073)`.
- `services/agents` (limits-pt38, finder, advisory-finder): `Test Files  3 passed (3)`, `Tests  52 passed (52)`.
- Extra cases written for this review, not committed: `Tests  11 passed (11)` and `Tests  1 passed (1)`.
- Type check of `apps/web` and `services/agents`: pass. Lint of the changed Ask, session, Plus, finder and test files: pass.
- First-screen check: pass. `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 300.0 KB.`
- A first web run failed only because the shared packages were not built yet in the fresh copy. After building them, all passed.
- Not run: the full suite, the API's own database tests (no Docker here, and this branch changes no API file), the Playwright suite, and a look in a real browser (the builder did one).
