Round: 2
Findings: 5
Blockers: 0
Majors: 1

Checked: the "I decide" fix branch at `79973307`, merged locally (not pushed) into `origin/main` at `4b5b5ff6`, then again at `76cfb9e5`. Main moved during the check and now holds pfw5.
Reviewer: a session that did not write this code. Made-up data only. Line numbers are those of the fix branch.

## Findings

1. [major] `apps/web/app/(guest)/_components/guest/IDecideGuest.tsx:251`. **The bill is back on the link, but the guest does not see it.** It is drawn in a second `<div className="pg">`. `.pg` is a full screen tall (`_styles/guest-v2.css:33`, `min-height: 100dvh`), so the bill always starts exactly one screen down. Above it the page says "This one is over, so there's nothing left to answer", then blank space. Someone who opens the link to pay reads that they are done.
   - How to trigger: a guest is in on a plan that was on, the organiser splits the bill, the end time passes, the guest opens the link. Seen in the built app: at 390 x 844 the bill starts at 844, at 1440 x 900 it starts at 900.
   - The layout was there before the fix, and also affects a plan that is still on: every joined guest gets a blank extra screen, with or without a bill. It is a major because this is the case round 1 finding 1 was about. The bill itself works: scrolling down shows it, with the amount and the number to pay.
   - Smallest fix: draw `GuestSquareUpSection` inside the page's own `pg-section` (pass it to `IDecideView` as children, as `ItsOn` does) and remove the second `pg`. Tried by moving it in the browser: it then starts at 424 on the phone and 470 on the laptop. On an over plan with a bill, also change the line to something like "This one is over. Answers are closed." The present test only checks that the bill is in the HTML; add a browser check that it is on the first screen.

2. [minor] `apps/api/src/modules/votes/routes.ts:34` and `apps/api/src/modules/plans/routes.ts:554`. **A signed-in member can still answer after the end, and from an old page, through two other calls.** `setMyState` is fixed. `castVote` and `putAvailability` check neither the end time nor the version. The hand-over names `putAvailability` and `takePlanSeat` for the end time, but not `castVote`. The phone app's vote screen uses `castVote`, and keeps votes made offline to send later.
   - How to trigger, seen on the real API: (a) one minute after the end, `castVote` "in" is saved, and `putAvailability` "cant" takes the member off the count (2 in, then 1), on a plan that says it is over. (b) A member said yes to 7pm, the organiser moves it to 8pm, the member's vote then arrives from the old page: the count goes from "1 in, 1 before the change" to "2 in, 0 before the change".
   - Rated minor as in round 1: same rule, members only, one person's own answer.
   - Smallest fix: call `requireTime(row, row.aEnd ?? row.wEnd)` in `castLoopVote`, `putAvailability` and `takePlanSeat`. For old pages, refuse `castVote` on an "I decide" plan with `noVoteHere(row)`, as the guest vote already is; or, if the phone app must keep it, give it the same optional `rev`.

3. [minor] `apps/web/app/(guest)/_og/i-decide-card.tsx:36`. **An organiser's name in Arabic removes the place's name from the picture.** The first retry drops the place, not the organiser. The second drops both.
   - How to trigger: place "Mlima Rooftop", organiser's first name in Arabic, name shown. Seen: the picture says "Who wants to go out at 7pm?" and no place.
   - Smallest fix: try `picture(facts, null, bg)` before the two unnamed ones.

4. [minor] `apps/web/app/(guest)/_og/i-decide-card.tsx:38`. **A name in Amharic is drawn as empty boxes.** The fix waits for an error, and this script gives none.
   - How to trigger: a place named in Ethiopic letters. Seen: "Who wants to go to", six boxes, "at 7pm?". A Hebrew name drew correctly.
   - Smallest fix: before drawing, treat a name with letters from a script we have no type for (`\p{Script=Ethiopic}` at least) as a name that cannot be drawn.

5. [minor] `plan/25-i-decide-2026-12-22.md:25`, `apps/api/src/modules/guests/routes.ts:88`, `apps/api/src/modules/plans/i-decide-state.ts:30`. **The text on when the link ends is still not right.** It says two days after the end. A plan that nobody called off or marked as happened expires 48 hours after its start, and the link goes with it. Only a called-off plan has two days from its end.
   - How to trigger, seen: a three-hour plan, 46 hours after its end: `expirePlan` gives `expired`, then the link gives 404.
   - Smallest fix: words only. "The link ends two days after the start time. A called-off plan keeps its page until two days after its end. A plan that happened keeps its page."

## Round 1 findings, one by one

1. Major, bill gone after the end: **not closed for the guest** (finding 1 above). The data side is closed: after the end, the split can be made, and the guest's link returns it. Closed for the organiser and members: "The bill" card with "Square up" is drawn on their page.
2. Major, first-screen check stopped on `[rev]`: **closed.** It runs to the end and measures `/p/<code>/u/1` (269.5 KB) and `/plans/ask` (231.5 KB).
3. Major, booking page over 300 KB: **closed.** 232.6 KB, limit unchanged. The calls load on first use; if that load fails, the screen shows its normal error. I did not click through this screen signed in.
4. Minor, Arabic place name: **closed.** The picture is drawn without the name. Findings 3 and 4 are the cases beside it.
5. Minor, long name over the logo: **closed.** In a browser at nine widths from 320 to 1440, with and without the organiser's name, on both merges: logo ends at 38, text starts at 56 or lower. From 640 up the logo is not on the picture.
6. Minor, members after the end: **closed for joining and for `setMyState`;** finding 2 is what is left.
7. Minor, a member's old page: **closed for the web page;** finding 2 is what is left. `rev` is optional, so today's phone app, which sends none, still counts.
8. Minor, wrong text about the link's end: **partly closed** (finding 5).

The joins limit is 20 an hour, one setting (`JOIN_PER_PLAN_HOUR`). Typed suggestions are not built, as said. I saw nothing else near the fix that it broke.

## Landing with main (pfw5 is on it now)

A merge into `76cfb9e5` conflicts in two files.

- **`STATUS.md`:** keep both sides, main's three entries first, then the two "I decide" entries.
- **`apps/web/app/(guest)/_styles/guest-v2.css`:** one conflict, at the end of the file. Main's side is empty. From the branch's side keep everything from the line `/* ---------- "I decide" (plan/25)` to the end. Delete the block above it, `@media (prefers-reduced-motion: reduce) { .pg-tick ... .pg-btn ... }`: pfw5 replaced it, and keeping it would undo pfw5's Reduce Motion rules.
- **`apps/api/src/modules/votes/routes.ts`: no conflict any more.** The branch already merged pfgaps. The result is main's file plus three things: the two "I decide" imports, the `answered_at` line in `castLoopVote`, and `if (isIDecide(row)) return sayItsOn(...)` before `lockOnLeader` in `lockPlan`. Main's `planTotals` with `isOpen` is kept. If it conflicts because the branch is applied another way, that is the result to aim for.

Settled this way, the two work together: types are clean and every test below passes. The "I decide" page still turns its buttons off while it saves, where pfw5's page does not. That is pfw5's finding 11, already noted.

## Tests

Tests: pass

On the fix + main at `4b5b5ff6`:
- API, whole suite in three parts, each on its own fresh database: `Tests 437 passed | 1 expected fail (438)`, `Tests 465 passed | 9 expected fail (474)`, `Tests 506 passed (506)`. These include five throwaway probes of mine, not committed.
- Web: `Test Files 103 passed (103)`, `Tests 1868 passed (1868)`
- First screens with `--all`: 60 measured, `Budget kept.`

On the fix + main at `76cfb9e5` (with pfw5), settled as above:
- Web: `Test Files 107 passed (107)`, `Tests 1896 passed (1896)`
- Contracts: `Tests 317 passed (317)`. Huddle engine: `Tests 236 passed (236)`
- API, "I decide" and guest files: `Test Files 7 passed (7)`, `Tests 99 passed (99)`. Main's two new commits change no API code.
- Typecheck, web and API: clean
- `First screens: 60 measured, 0 over 300.0 KB; biggest /venues/0eb3c8b6-1a39-5abb-9b4f-63f852d68398 at 291.3 KB.`
- Browser, "I decide" from start to "It's on" on the real API, phone and laptop, light and dark: `4 passed`. The fix session had not run this again.
- Browser, guest page: `58 passed`

Not run: lint, the phone app's tests, and the `tests` package, where the hand-over reports one failure that is on main already.

Verdict: not ready to land. One major is left: put the bill on the guest's first screen, a small change in one web file. Minors 2 to 5 can wait.
