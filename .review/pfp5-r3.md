# pfp5: third and last check of the plan screens

Round: 3

Reviewed commit: 51850e07db1fd5b3512e8f2a74bf25e06e5b759e, what was added since 3aa19c043 and what it reaches (it holds main 4db071e55, still the newest main)

Blockers: 0

Majors: 2

Minors: 6

Plan paths are under `apps/mobile/src/features/plan/`. "Tried" means a throw-away test, or the real web build in a desktop browser, showed it. None of that is committed.

## Majors

1. **A true refusal is lost when the plan already held the same answer.** `data/usePlan.ts:259`, with `screens/PlanHome.tsx:278` and `data/told.ts:85`.
   On an "I decide" plan, a new time does not wipe the old answers. A yes from before is kept, and counts as old until the person answers again. So saying yes again is the expected step.
   - If the page still shows the old time at that tap, the server refuses: "The time has just changed. Have a look, then answer." The app then reads the plan, finds the old yes, and takes the new one as saved.
   - The person is told nothing, and the button says "Works for me, your answer". For the organiser the yes is still an old one.
   - Tried on the stand-in server, page open and page left: nothing is said. The real server's rule was read, not run. On 3aa19c043 it was told both times, and on main it is told on the open page. So this round brought it in.
   - It matters only where "I decide" is switched on. The page must show the old time, as it can for up to 15 seconds, or longer on a slow connection.

   Smallest fix, tried: if the plan held the change already at the tap and the server itself refused, tell the refusal, and do not let a later read take it away.

2. **An older time answer can replace a newer one, without a word.** `data/usePlan.ts:233`, with `screens/PlanHome.tsx:299`.
   Time answers from one page wait for each other. One that is waiting is still sent after its page was left, also when a newer answer was saved meanwhile on the page opened again.
   - Tried in the real web build on a slow connection, with nothing refused and no limit reached. The plan ended on "Can't make it". The page went on saying "Works for me, your answer" for about ten seconds, then changed by itself.
   - "Can't make it" also takes the person out of the plan, so friends are told something they did not mean.
   - With every call equally slow, main ends on the right answer and this branch on the wrong one. It was in 3aa19c043 too; the second check missed it.
   - It is the rarer of the two: it needs a slow connection, more than one change of mind, and the page left in between. On a page that stays open it is right.

   Smallest fix, tried: an answer that had to wait is not sent if it is no longer the newest one.

**Both fixes together**, about a dozen lines in two files, tried on a copy and not committed. Types, lint and all plan tests pass with no test changed (counts below), and both faults are gone. Add one test for each.

    +++ b/apps/mobile/src/features/plan/data/usePlan.ts
    @@ -227 +227 @@ export function usePlan(planId: string, opts: { realtime?: RealtimeConfig | null
    -    async <T>({ about, lost, unsure, held, here: fits, after, noLimit, onHeld }: AskOptions, send: () => Promise<T>): Promise<AskOutcome<T>> => {
    +    async <T>({ about, lost, unsure, held: holdsIt, here: fits, after, noLimit, onHeld }: AskOptions, send: () => Promise<T>): Promise<AskOutcome<T>> => {
    @@ -233 +233,4 @@ export function usePlan(planId: string, opts: { realtime?: RealtimeConfig | null
    -      await after?.catch(() => undefined);
    +      // The plan held this already at the tap: that it still does proves nothing about a refused try.
    +      const cur = memory.get(k);
    +      const had = !!cur && holdsIt(cur) === true;
    +      if (after) await after.catch(() => undefined);
    @@ -235,0 +239,2 @@ export function usePlan(planId: string, opts: { realtime?: RealtimeConfig | null
    +      // A newer try was made while this one waited its turn: that one is what the person wants.
    +      if (after && !newest()) return { ok: false, message: "", unsure: null, here: false };
    @@ -252,0 +258,2 @@ export function usePlan(planId: string, opts: { realtime?: RealtimeConfig | null
    +        const again = had && !isNetwork(e);
    +        const held = again ? () => undefined : holdsIt;
    @@ -262 +269 @@ export function usePlan(planId: string, opts: { realtime?: RealtimeConfig | null
    -        const known = holds === false;
    +        const known = holds === false || (again && !!now);
    +++ b/apps/mobile/src/features/plan/screens/PlanHome.tsx
    @@ -259 +259 @@ function TimeAnswer({ q, d, agreed, setAgreeing }: { q: UsePlan; d: PlanBundle;
    -  const sending = useRef<Promise<unknown>>(Promise.resolve());
    +  const sending = useRef<Promise<unknown> | undefined>(undefined);

## Minors

1. `screens/PlanHome.tsx:324`: with no answer from the server, nothing shows that the page is still waiting. Tried: for 28 seconds the button said "your answer", with no other word and nothing marked as busy. Then the old state came back with the reason. "Time agreed" and "Let in" work the same way (read). Showing the tap at once is the agreed design (M8-04), and it ends in the truth. Fix: after about 3 seconds, say "Still sending…".
2. `data/usePlan.ts:178`: a slow read that set out before an answer was saved can land after it. The page then shows no answer until the next read, up to 15 seconds. Tried. Main does the same. Fix: drop a read that set out before a newer one was stored.
3. `data/usePlan.ts:261` and `:374`: `here` means the page still exists, not that it is seen. After a tap and a step forward to another page, the reason stands only on the page beneath. The person feels the error buzz and reads the reason on the way back. Tried: it was there. It is lost only if that page goes without being seen again. Fix: count a covered page as left.
4. `screens/PlanHome.tsx:294`: on a page that stays open, "We couldn't check if your time answer was saved. We can't reach Plansy right now." stays after the connection is back and the plan was read. Tried. A kept line does change to "wasn't saved"; the page's own reason does not. Fix: let the page's reason follow the same change.
5. Largest text, 320 wide: the plan page's title is cut to "S…" beside "Closes in 5h", and "Done for now" and "Lock it now" touch the edge of their buttons. The hand-over names both. Not from this round.
6. `.handover/pfp5-fix2.md`: the mark "API_COUNTS" is still there. The counts are below.

## What was tried and holds

**1. The kept line.** In the orders below no line was untrue and no refusal was lost. The one lost refusal is major 1.
- The five ways of round 2: right each time. Their tests were read and are in the whole run.
- Three tries with the page left between them, only the last saved: no line, right answer.
- Three tries, the last refused: told. When the first one landed late with the same answer, the line went by itself.
- The read slower than the next try, on one page and on two: no line. See minor 2 for the button.
- No internet and back, page open and page left: "couldn't check", then right after the next tap. See minor 4.
- Two pages of one plan open: refused on the upper page, which then went: told on the lower one. Refused on one and saved on the other: the reason went.
- Votes: three quick ones for one place end on the last. One made offline and refused later is told, with the place's name.
- Two people refused, page left: both named, the shared reason once.

**2. The line in the page.** The real web build, 24 drawings: plan, vote, pitch and people pages, 320 by 568 with text at 2 and 48 points kept, with no line, one and two, light and dark; also text at 1, and 390 by 844.
- Whole words, nothing off the side, always in the part that scrolls. The room to scroll in is the same with and without a line.
- Every bottom button ends at 508. The phone's own strip starts at 520.
- The x is 44 by 44, and a tap 3 points from its corner clears the line.
- Two lines at the largest text are taller than the page. They scroll, and the x is at the top.
- For a screen reader it is one button that holds the words once, then "Tap to dismiss". The x is hidden from it. What is really spoken needs a phone.

**3. The server change.** "Let in" sent again gives the same answer and writes one notice. The plan's row is locked first, so two at once cannot both write. The answer has the same shape, so old phone builds go on working. No database step. The minors of round 2 are done as the hand-over says.

**4. No test weakened.** In the tests of the app and the API only lines were added; no expected value was changed or taken out. The stand-in server now refuses a second Undo, as the real one does. The app has 24 tests more than in round 2: 23 for the plan and one for the tabs.

## Tests

The whole run, once, on the reviewed commit in a clean copy, in parts at the same time. Nothing failed, so nothing was run again on main.

App, `vitest run --shard=n/6`:

    1/6  Test Files  30 passed (30)   Tests  339 passed (339)
    2/6  Test Files  30 passed (30)   Tests  487 passed (487)
    3/6  Test Files  30 passed (30)   Tests  443 passed (443)
    4/6  Test Files  30 passed (30)   Tests  480 passed (480)
    5/6  Test Files  29 passed (29)   Tests  543 passed | 2 skipped (545)
    6/6  Test Files  29 passed (29)   Tests  448 passed (448)

Together 178 files, 2740 passed, 2 skipped. The two skipped only make pictures, and were skipped before.

Kit, `vitest run`:

    Test Files  30 passed (30)
         Tests  1401 passed (1401)

API, each part on its own fresh database with all 166 steps:

    Plan contract tests, first half     Test Files  16 passed (16)   Tests  280 passed (280)
    Plan contract tests, second half    Test Files  15 passed (15)   Tests  302 passed (302)
    All guest tests (guest-place too),
    and the other plan and pitch tests  Test Files  26 passed (26)   Tests  372 passed (372)

Two of them once more by themselves, for their own counts:

    guest-place.test.ts       Test Files  1 passed (1)   Tests  41 passed (41)
    contract/plans.test.ts    Test Files  1 passed (1)   Tests  10 passed (10)

Types: app, the app's node config, kit, API: no errors. Lint: app, kit, API: no errors.

The fixes for the two majors, tried on a copy (not committed), the whole plan folder in three parts:

    Test Files  7 passed (7)   Tests  159 passed (159)
    Test Files  6 passed (6)   Tests  63 passed (63)
    Test Files  6 passed (6)   Tests  96 passed | 2 skipped (98)

GitHub Actions and the rest of the repository's suite were not run.

## Needs a phone

About ten minutes. An Android phone with three buttons, then an iPhone.

1. Place page, "Report": scroll to the end. "Send report" is clear of the phone's buttons.
2. The same with the keyboard up, then closed. The sheet does not jump, and the button can be reached.
3. Switch Android to the thin line at the bottom and repeat step 1.
4. Open a sheet, close it with the keyboard still up, and open it again.
5. Largest text: the place page tabs stand two and two, with no broken word. The spend tabs in the taste questions too, "2–4,000" whole.
6. Largest text and bold text: "Privacy and consents" shows whole.
7. iPhone: sheets leave a little more air at the bottom than before (about 42 points for 24). Does it look right?
8. iPhone: open a sheet with a text field. Is the button reachable over the keyboard?
9. TalkBack and VoiceOver on the place tabs: "tab 1 of 4", and which one is selected.
10. Plan page on a weak connection: tap a time answer, go back at once, come back. Read the line, then clear it with the x. With TalkBack and VoiceOver: is it said once, and is it said by itself when it appears?
11. Plan page on a very weak connection: tap a time answer and wait. Is half a minute without a word acceptable (minor 1)?

Verdict: hold it for the owner, because two majors are left that main does not have on an open page (a refused yes to a new time is taken as saved, and an older time answer can replace a newer one), with a small fix for both tried and passing; the layout commit 0bfbf5982 may land alone on main now.

The layout commit alone, tried and tested on main 4db071e55: it goes on with no conflict and as the same change. The kit's sheet and title tests: 10 files, 668 passed. The app's sheet, tab and plan screen tests: 7 files, 129 passed. Types of app and kit, and lint of what it touches: no errors. The whole run was not repeated on it. It does not have the wider digits of 63616eeff, so "2–4,000" can still break after the dash at large text (minor 8 of round 2).
