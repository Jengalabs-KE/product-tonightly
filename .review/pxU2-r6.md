# pxU2, round 6: what pxU2-fix5 changed on the phone's night pages

Reviewed commit: `c54a76f58` on the pxU2-fix5 branch. The change alone: against `c86b3b608`. Ways to help and the join: against `origin/main`, `ea0b331bc`, and the join once more with `af1be4f4c`, which came while I tested.
Checker: a session that did not write it. Report only. Made-up people and places.
This repository is public. A safety fault that is open stands here by page and severity only. The detail is with the owner.

Blockers: 0
Majors: 0
Minors: 2 (both are on main too, and this change does not make them worse)

The major of round 5 is closed. It is gone in every way I found for a page to get shorter.

## Minors

1. **Night page. Safety, minor. On main too.** This change does not touch it. No row names it yet; a ready row is below.
2. **Night page. Safety, minor. On main too.** This is row pxU2-fix5 #2, and it stands as written. I saw it in 2 of my moments, each time on a page that grew.

## The questions asked

1. **The major.** A finger in the browser scrolled the page by a third, two thirds or to its end. Then the page changed by itself. I tried 39 moments of my own at 320, 393 and 430, with normal and double letters, and looked at every drawing.
   - Pages without a word once the change was drawn: 0. When the phone was turned, 1 page had no word for a single drawing.
   - The older build shows the fault with the same tool, so the tool can see it.
   - A way to help was in view before and not after: only minor 1 and minor 2. Where the page got shorter and has a way to help at all, one was in view each time.
   - Every time a way to help was in view at the end, at least one answered.
   - The author's own `--scroll` gives the same: 0 and 0.
2. **Presses in the second after it.** 45 moments of my own: the 39 above, and 6 where a button opens a page and is tapped twice.
   - Touches by a finger: 412 in time, 0 opened something else. 53 came too late to count.
   - Second taps after a page opened: 310 counted, 0 opened something else. On the older build 1 of 24 did, so minor 3 of round 5 is closed.
   - Looked-at presses: 5 pages of the first run showed a wrong one, in the very drawing of the change, on a machine with far too much to do. The same moments on a calmer machine: 0.
   - With the finger still moving on the page, 2 pages showed a wrong one. There the finger itself scrolled the page on, so this is not a fault.
   - A way that stands still: not held. 2 pages of the first run showed it for one or two drawings, and none did in the second run. After a page opens, the ways wait about a second from the last move, as on the older build.
3. **`takes.test.tsx`.** Green with the machine's clock at 2 in the night and at noon.
4. **Minors 2 and 3 of round 5.** Both were built, and both do what the hand-over says.
5. **Tests and join.**
   - Red without their change: 6 tests against the older code, and the one of the whole second with its line taken back. That is what the hand-over says.
   - The rewritten older test is not weaker. It asks for the exact strips that wait, where it asked before only whether the rides wait.
   - The two names added to the list of kept values hold a place on the screen only.
   - The join with main has one conflict, the top of `STATUS.md`. Keep both sides. `docs/OPEN-ITEMS.md` joins by itself. No line of either side is lost. The newest main changes no file of the phone app.

**Ways to help, how high they stand against main:** 1734 pairs, 0 lower. "Call" is not there for a place that has only WhatsApp, as round 5 said; WhatsApp stands in its place.

## Tests: pass

At `c54a76f58`:

```
apps/mobile, night and ui
 Test Files  18 passed (18)
      Tests  553 passed (553)
apps/mobile, the shell
 Test Files  35 passed (35)
      Tests  582 passed (582)
packages/ui-native
 Test Files  35 passed (35)
      Tests  1443 passed (1443)
takes.test.tsx, clock at 2 in the night in Nairobi:   Tests  54 passed (54)
takes.test.tsx, clock at noon in Nairobi:             Tests  54 passed (54)
```

The new tests on the older code, which must be red:

```
steady.test.tsx and waysToHelp.test.tsx on c86b3b608:    Tests  6 failed | 91 passed (97)
steady.test.tsx with the one line taken back:            Tests  1 failed | 22 passed (23)
```

Joined with main `ea0b331bc`, on my disk only:

```
tsc, apps/mobile (both settings) and packages/ui-native: exit 0
eslint, apps/mobile/src/ui, night, RootLayout.tsx, takes.test.tsx, and ui-native press.tsx: exit 0
```

In the browser:

```
the author's own, aim.mjs --scroll
162 pages scrolled by a finger: 0 without a word in view; 0 without the way to help that was there; 405 touches: 0 open something else; 0 came too late to count; 0 failed
my moments, all of them (the machine had too much to do)
{"runs":495,"probes":561572,"noWordRuns":0,"endNoWord":0,"endNoWay":66,"endNoAnswer":0,"wrongRuns":5,"heldRuns":2,"taps":264,"tapWrong":0,"tapLate":30,"unchanged":12,"failed":9}
my moments, most of them again, calmer
{"runs":284,"probes":383059,"noWordRuns":1,"endNoWord":0,"endNoWay":25,"endNoAnswer":0,"wrongRuns":0,"heldRuns":0,"taps":148,"tapWrong":0,"tapLate":23,"unchanged":2,"failed":0}
my moments, the finger still on the page
{"runs":90,"probes":143598,"noWordRuns":0,"endNoWord":0,"endNoWay":17,"endNoAnswer":0,"wrongRuns":2,"heldRuns":0,"failed":0}
a button that opens a page, tapped twice
{"runs":177,"secondOpens":0,"late":15,"failed":0}
{"runs":111,"secondOpens":0,"late":0,"failed":34}
{"runs":22,"secondOpens":0,"late":2,"failed":0}
```

"endNoWay" is minor 1 and minor 2, and nothing else. The 9 that failed did not load in time; their moments ran again with 0 failed. The 34 that failed were cut off by my own time limit; those presses ran again in the line above. "unchanged": in one of my 39 moments nothing on the page changes.

## Not checked

- A real iPhone or Android phone (row pxU2-fix5 #1). Its own scrolling runs on after the finger lifts.
- The author's 74 moments as one run, and his `--touch`. I ran my own moments instead.
- The other tests of the phone app, and the other apps. This change does not touch them.
- A screen reader, the dark look, a real server.

## Verdict

May it land: **yes**. Keep both sides at the top of `STATUS.md`.

## Ready rows for docs/OPEN-ITEMS.md

| Where from | Where | What | When |
|---|---|---|---|
| pxU2-chk6, 2 Jan 2027, #1 | phone app, night page | Safety. The detail is with the owner. Not new. | minor, on main |

The rows pxU2-fix4 #1 and #2 and pxU2-fix5 #1 and #2 stay as they are.
