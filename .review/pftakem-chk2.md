# pftakem-chk2: the repair of the Takes feed, checked

Round: 2
Findings: 5
Blockers: 0
Majors: 0
Minors: 5
Tests: pass

Checked: `origin/claude/pftakem-fix1-me3f22` at `c57ad9c6d`, on a local merge with `origin/main` at `845407c87`, not
pushed. No clash: the branch already holds that `main`. Reviewer: a fresh session that did not write the code. Made-up
data only. Round 1 is `.review/pftakem-chk.md` on `origin/claude/pftakem-chk-review-ytzh1h`.

**It can land.** The major is closed. Nine of the eleven minors are closed as said, one is half closed as said, and one
is open as said. The repair brought three new minors. n1 is the one to fix first.

## Is each round 1 finding closed as said?

| Finding | Builder says | Found |
| --- | --- | --- |
| **M1** reaction undone while the phone feed reads again | Closed | **Closed.** Also when the reaction was sent before the read began, and with two reads running |
| m1 one failed page hides the list (phone) | Closed | **Closed**, for Friends and Yours. A first load that fails still offers "Try again". See n3 |
| m2 changing tab and back is slow (phone) | Closed | **Closed**, and the hand-over is put right. See n1 |
| m3 delete question cannot be closed while sending (phone) | Not done | **Open**, as said |
| m4 delete question outlives its owner (phone) | Closed | **Closed** |
| m5 a Take that was left out comes back (phone) | Closed | **Closed.** See n1 |
| m6 focus lost after a failed Undo or delete, and at the question (web) | Closed | **Closed**, seen in a real browser |
| m7 Escape closes two menus (web) | Closed | **Closed**, seen in a real browser |
| m8 old delete error shows again (web) | Closed | **Closed**, seen in a real browser. See n2 |
| m9 first person's Takes stay after a straight account change (web) | Closed | **Closed**, seen in a real browser |
| m10 two loose phone tests | Half closed | **As said.** Neither failed in 30 runs each, three at once, with type checks running for part of it |
| m11 a vendor's model tier in the hand-over | Closed | **Closed** |

## Blockers and majors

None.

## Minors

New with the repair:

- **n1. Phone: a page of friends' Takes can be missing from the middle of the feed.** It needs at least two pages opened,
  and an older page that lands after a tab change has started the feed again at its first page. That page is then added
  straight under the first one, and the pages between are skipped. Nothing says so, and More Takes does not fetch them.
  - Seen with a throw-away test. The code before the repair and `main` both pass it. It comes from m2 and m5 together:
    the feed now starts again at the first page, and only the late page's own Takes are added.
  - A minor, not a major: it needs a slow page and a quick tab change, nothing is lost on the server, and coming back to
    the screen puts the Takes back (also seen).
  - Where: `loadMore` in `apps/mobile/src/features/takes/Feed.tsx`.
  - Fix: drop an older page if the list no longer ends where that page was asked from. Add a phone test.
- **n2. Web: if the menu is closed while its delete is being sent, a failure is never told.** Seen in a browser: no line
  while closed, and none when opened again. By the old code the line was still there on opening the question again; the
  fix for m8 now clears it. Fix: clear the line only if it has been shown, or keep the menu open while sending.
- **n3. Phone: "We couldn't refresh this" stands above the list, so a person far down the feed does not see it.** Read
  from the code, not seen on a phone. Before the repair the error took the list's place. The builder names the missing
  "Try again", not this. Fix: show it where the person is, or accept it.

Still open from round 1, both named by the builder:

- **m3.** No time limit on calls, so the phone's delete question can wait on a dead connection. It belongs in the shared
  call code, as the builder says.
- **m10, second half.** The one failure on opening the delete question has no known cause. Not seen again here.

The older lines the builder lists under "What is left" from `STATUS.md` (pb7) were not touched. Keep them when landing.

## Did the repair break anything near it?

Only n1 and n2. Also looked at, and right: a tab change clears the "couldn't refresh" line; "Keep it" gives focus back;
a second failed delete gives focus back again; the web feed does not start again when the same person's sign-in renews
(read from the code). Commits carry the right author and no credit lines.

## Tests

On the merge:

```
Web, Takes                  Test Files  7 passed (7)     Tests  115 passed (115)
Web, Seen                   Test Files  2 passed (2)     Tests  17 passed (17)
Phone, Takes, Seen and Me   Test Files  14 passed (14)   Tests  265 passed (265)
Type check, web: exit 0. Type check, phone (both configs): exit 0.
Lint, web Takes folder and the two changed phone files: exit 0.
```

- **"Fails before" is true.** The new tests on the code before the repair: phone `5 failed | 4 passed (9)`, web
  `5 failed | 6 passed (11)`, the ones the builder names.
- Real browser (Chromium, 390 px wide, made-up answers): 11 of 11 checks passed, for m6, m7, m8 and m9.
- The shared packages had to be built first. Before that, the tests could not start.
- The throw-away tests are not in this branch.
- Not done: the full suites, a real phone, Safari or Firefox, a screen reader.
