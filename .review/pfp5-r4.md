# pfp5: the one check of the last repair of the plan screens

Round: 4 (no further round follows)

Reviewed commit: b20c0217f (the pfp5-fix3 branch), against its merge 4261e21ed, the end of the repair before it (ff248bbac) and main 38d5ae279. That is still the newest main, and the branch holds all of it, so the private join is the reviewed commit itself.

Blockers: 0

Majors: 0

Minors: 3

Plan paths are under `apps/mobile/src/features/plan/`. "Tried" means a throw-away test on the stand-in server showed it. None of that is committed.

## 1. Is each finding of the third check closed?

| Finding | Closed? | The case tried here |
|---|---|---|
| Major 1, a refused yes to a new time is taken as saved | Closed. A yes that never reached the server is a neighbour of it and still open: minor 1 | Refused on an open page: told, and a second yes is saved and the words go. Page left at the tap and opened again before the refusal came: told there, and it stays after more reads. "Can't make it" and then yes, both refused: told. Before the repair the first two said nothing. |
| Major 2, an older time answer replaces a newer one | Closed | Two pages of the plan open, one answer waiting on the lower one, a newer one given on the upper: the waiting one is not sent, and both pages show the newer. Before the repair the older one was sent last and stood. |
| Minor 1, nothing shows that the page still waits | Closed | No answer at all: "Still sending…" is there at 5 seconds and gone when the wait ends. |

**The new tests are red without the repair.** On the old code all 7 fail. With only the "not sent" line taken out, its 2 tests fail and 5 pass. With only the "refused again" rule taken out, its 2 tests fail and 5 pass.

Minors 2 to 5 of the third check are rows in `docs/OPEN-ITEMS.md`, and the counts of minor 6 are in. Both as the hand-over says.

## 2. Where the check looked hardest

**The page left while an answer is on its way.** Each came out right:
- One answer on its way and one waiting, page left, nothing newer: the waiting one is still sent, and the page opened again shows it.
- The newer answer on the page opened again is refused: told, and the older waiting one is not sent.
- Five changes of mind, then the page left: only the first and the last are sent, the last one stands, and the person is still in the plan.
- One on its way, page opened again, another answer: the later one stands when they arrive in the order sent. The hand-over names the other order as a limit. It can't be called back from the phone.

**The seven joined files.** Every line that main or the branch added or took out since they parted (4db071e55) was compared with the result, in all 16 files that both had changed.
- No line of main is lost but one: the older letter widths in `ui/index.tsx`, replaced by the branch's wider digits on purpose.
- No plan line is lost. One import line in `sheetFrame.tsx` differs, because that file is main's whole. All of `packages/` equals main.
- Files that only one side had changed are the same as on that side.
- `screens/Result.tsx` and `screens/Booking.tsx` were read in full where they were joined. Main's rule for who asks the venue, and its missing cancel button, are there. So are the kept line, the reveal and the "sending" line.

## 3. Did the repair or the merge break anything?

Nothing found that was right before. Minor 1 below is on the branch since the second repair. It is not new in this one.

## Minors

1. **[minor today, must be fixed before `I_DECIDE` is on in production] `data/usePlan.ts:263`. A new yes that never reached the server is taken as saved when the plan still holds the old yes.**
   - Trigger: an "I decide" plan whose time changed, a yes from before, and no connection at the new tap.
   - What happens: the page says "We couldn't check if your time answer was saved." At the next read that line goes, though nothing was sent. If the call hangs instead, nothing is said at all once "Still sending…" goes. Tried, page open and page left.
   - Main keeps its reason on the open page in the first case. So there the branch is a step back from main.
   - Why minor: the switch is off in production, so nobody there can start such a plan. With the switch on this would be a major.
   - Smallest fix, tried: the diff below. Add one test for no connection and one for no answer.
2. **`data/usePlan.ts:235`. The same loss in a very small window.** Trigger: two quick yeses, no answer before them, and the time changes between the two. The second is refused and nothing is said, because "held already" is looked up before the first one is saved. Only on "I decide" plans. Fix: look it up after the wait. In the diff below.
3. **`data/usePlan.ts:269`. A refusal is told as "We couldn't check if…".** Trigger: the plan held the same answer, the server refused, and the plan can't be read after it. The line then stays that way after later reads. The reason is right, the first half is too careful. Fix: a refusal by the server itself is known. In the diff below.

**One fix for all three**, tried on a copy and not committed. Every case above then comes out right, with types clean and the whole plan folder green with no test changed (counts below). One effect to know: on any plan, the same answer tapped again with no reply from the server now says "couldn't check", which is true.

    +++ b/apps/mobile/src/features/plan/data/usePlan.ts
    @@ -233,0 +234 @@
    +      if (after) await after.catch(() => undefined);
    @@ -236 +236,0 @@
    -      if (after) await after.catch(() => undefined);
    @@ -263,2 +263 @@
    -        const again = had && !isNetwork(e);
    -        const held = again ? () => undefined : holdsIt;
    +        const held = had ? () => undefined : holdsIt;
    @@ -269 +268 @@
    -        const known = holds === false || (again && !!now);
    +        const known = holds === false || (had && !isNetwork(e));

## Rows for docs/OPEN-ITEMS.md

    | pfp5 check 4, #1 | `.review/pfp5-r4.md`; apps/mobile/src/features/plan/data/usePlan.ts | Before `I_DECIDE` is on in production: on an "I decide" plan whose time changed, a new yes that never reached the server is taken as saved when the plan still holds the old yes. The fix is in the review, tried. | minor |
    | pfp5 check 4, #2 | `.review/pfp5-r4.md`; apps/mobile/src/features/plan/data/usePlan.ts | Two quick yeses with the time changing between them, on an "I decide" plan: the refusal of the second is not told. The same fix as #1. | minor |
    | pfp5 check 4, #3 | `.review/pfp5-r4.md`; apps/mobile/src/features/plan/data/usePlan.ts | A refusal of an answer the plan held already is told as "We couldn't check if…" when the plan can't be read after it, and stays so. The same fix as #1. | minor |

## Tests: pass

In a clean copy of the reviewed commit. Parts ran at the same time, each with its own temporary folder, and each API part with its own fresh database (all 166 steps).

App: plan folder, `src/ui`, `onePersonStores`, `sheetRoom`:

    1/3  Test Files  10 passed (10)   Tests  217 passed (217)
    2/3  Test Files  10 passed (10)   Tests  124 passed (124)
    3/3  Test Files  9 passed (9)     Tests  123 passed | 2 skipped (125)

App: the onboarding and place folders, which use the tabs and tiles with the wider digits:

    1/3  Test Files  8 passed (8)   Tests  73 passed (73)
    2/3  Test Files  8 passed (8)   Tests  66 passed (66)
    3/3  Test Files  8 passed (8)   Tests  127 passed (127)

API: plan, pitch, vote, guest, crew and booking tests, 62 files:

    1/3  Test Files  20 passed (20)   Tests  366 passed (366)
    2/3  Test Files  21 passed (21)   Tests  308 passed (308)
    3/3  Test Files  21 passed (21)   Tests  344 passed (344)

The new tests without the repair:

    old code                          Tests  7 failed (7)
    without the "not sent" line       Tests  2 failed | 5 passed (7)
    without the "refused again" rule  Tests  2 failed | 5 passed (7)

The fix for the minors, on a copy, the plan folder:

    1/3  Test Files  8 passed (8)   Tests  187 passed (187)
    2/3  Test Files  7 passed (7)   Tests  77 passed (77)
    3/3  Test Files  7 passed (7)   Tests  103 passed | 2 skipped (105)

Types (app, its node config, API): no errors. Lint (plan folder, `src/ui`, `src/shell/__tests__`, API plans and its test): no errors. The two skipped only make pictures, and were skipped before. The colour test that failed once for the repair session passed here.

A first start of the app tests stopped while loading files, because the shared packages of the fresh copy were not built yet. After building them, everything above ran once.

Not checked:
- "Still sending…" on a small phone with the largest text. It was not drawn. In the people list it takes the place of a longer button.
- Anything on a real phone. The list in `.review/pfp5-r3.md` still stands.
- The cases above on the real server. Its rules were read, and its own tests ran.
- The kit's tests (the kit equals main), the rest of the app's and the API's tests, and GitHub Actions.

Verdict: yes, it may land. Both majors and minor 1 are closed, main's lines are all there, and the tests pass. Put the three rows in with it, and do row 1 before `I_DECIDE` is switched on in production.
