# pftakem-chk: the Takes feed's open minors, checked

Round: 1
Findings: 12
Blockers: 0
Majors: 1
Minors: 11
Tests: pass

Checked: `origin/claude/pftakem-hjidu4` at `d38be0408`, on a local merge with `origin/main`, not pushed. First with `main` at `738877d76`, then again with `main` at `845407c87`. No clash either time. Reviewer: a fresh session that did not write the code. Made-up data only.

**Fix M1 before this lands.** Five of the six items are closed. The sixth, a reaction undone on screen, is closed for More Takes on phone and web, but the new re-read brings it back on the phone.

## The questions asked

| Question | Answer |
| --- | --- |
| Is each item closed? | **All but one.** See the table below and M1. |
| Does one person ever see another person's list? | **Phone: no. Web: not after a normal sign-out and sign-in, also from another browser tab.** One rare web case is older than this work: m9. An open delete question can outlive its owner on the phone, with no list or words in it: m4. |
| Paging | Works. No repeats, right order. Costs: m1, m2, m5. |
| Undo | Works on the web, words kept. After a failed Undo, focus is lost: m6. |
| Delete | Works on both. m3, m4, m6 and m8 are around it. |
| Reactions | Web: right. Phone: M1. |
| Menus | Escape closes the web menu. With two menus open: m7. |
| Focus | Right after Undo and after a delete that works. Lost when either fails: m6. |

## Item by item

| Item in `STATUS.md` (pb7) | Phone | Web |
| --- | --- | --- |
| More Takes drops back to the first page | **Closed** | Was not listed; right |
| Reaction undone while More Takes loads | **Closed for More Takes. Comes back during the new re-read: M1** | **Closed** |
| Second reaction dropped with no sign | Was not listed | **Closed**, seen in a browser |
| Focus lost after Undo and after deleting | Was not listed | **Closed** when they work; not when they fail (m6) |
| Menu does not close on Escape | Not relevant | **Closed** |
| Delete error off screen | **Closed** | Was not listed; right |
| Reaction chips 30 px tall | 36 drawn, 44 to tap | 30 drawn, 44 to tap, measured in a browser. Skipping it is right |
| Feed has no component test | Has tests | **Closed**, 6 new tests |
| Another account's late answer | Fixed apart; still holds | See m9 |
| Old error line after a failed Undo; error line stays on tab change; web Undo shows the server's own words; two loose phone tests; Agree / Want to go / Useful | **Still open** | **Still open** |

The builder's hand-over names the last row as not touched. Keep those lines in `STATUS.md` when landing.

## Major

**M1. Phone: a reaction given while the feed reads itself again is undone on screen.**

- Coming back to the screen now reads every page that had been opened, one after another. The first page's answer is kept until the last one lands, then replaces the list. A reaction given in between goes back to the old count.
- The reaction is saved. Only the screen is wrong, until the next read.
- On `main` the same tap stayed, because only the first page was read. The more pages opened, the longer the gap. Reading a Take and coming back is the usual path, so this can show more often than the fault it closes.
- It is a major because it is new, and because the item it breaks is one this work set out to close.
- Where: `apps/mobile/src/features/takes/Feed.tsx:111`, with `me/data/load.ts` putting the answer in whole.
- Fix: do as the web does. Its `refreshed` (`takes/_lib/feed.ts`) keeps reactions tapped since the read began. Add a phone test for it.

## Minors

New with this work:

- **m1. Phone: one failed page on return hides the whole list.** The load error replaces every Take, also those already read. On `main` only a failed first page did that. The builder names it as a known limit. Fix: keep what is shown and say it could not be refreshed, as the web does.
- **m2. Phone: changing tab and back is slower, and the hand-over says otherwise.** It says this "still starts at the first page, as before". In fact it now reads every opened page again, and shows only the loading state until the last lands. On `main` the first page showed at once. Coming back can also take up to 50 reads (the feed's own page limit), not "at most 20 extra": each of the 20 rounds may read 3 pages. Fix: show the first page as it lands, or forget the depth on a tab change; correct the hand-over.
- **m3. Phone: the delete question cannot be closed while a delete is being sent.** "Keep it" is off, and the back button and the close control are refused. Our call code sets no time limit, so on a dead connection the person waits on it. Fix: a time limit on the call.
- **m4. Phone: after a failed delete, the question stays open through a sign-out and into the next person's sign-in.** It shows no list, name or words. On `main` it closed after a failure. Fix: close the menu and the question when the account changes.
- **m7. Web: with two menus open, Escape closes both, and focus goes to the later card,** not the one in use. Fix: close only the menu that holds focus, or let one be open at a time.
- **m10. Two of the four new phone tests can fail on a busy machine.** Each failed once in 45 repeats, while other tests ran. `feedPages.test.tsx:75` (older pages stay) and `:118` (opening the delete question). Every normal run passed. Fix for the first: let the screen settle after the second page lands before coming back.
- **m11. The builder's hand-over names a vendor's model tier** (line 5), against rule 8. Reword it when landing.

Older than this work, near it:

- **m5. Phone: a Take that the re-read left out can come back** when an older page lands late. That covers a Take that was deleted or hidden, or whose author was blocked. `main` does it too. Fix: add only the newly read items, not the whole old list (`Feed.tsx`, `loadMore`; the web's `appendOlder` is built the same way, but is not reached like this).
- **m6. Web: focus falls to the page after a failed Undo, after a failed delete, and when Delete turns into the question.** Seen in a browser; the test tool does not show it, because it keeps focus on a switched-off button. Fix: move focus to the question, and back to the button after a failure.
- **m8. Web: an old "We couldn't delete it" line still shows when the menu is opened again.** The phone now clears its own. Fix: clear it when the menu closes.
- **m9. Web: if a browser tab goes straight from one account to another without noticing the sign-out, the first person's Takes stay on screen.** The app's normal ways in and out always pass through signed-out, which clears it, so this needs a tab that missed the change. Fix: key the feed by account, as the phone does.

## Tests

On the merge with `845407c87`:

```
Web, Takes                  Test Files  7 passed (7)     Tests  110 passed (110)
Web, Seen                   Test Files  1 passed (1)     Tests  11 passed (11)
Phone, Takes, Seen and Me   Test Files  14 passed (14)   Tests  260 passed (260)
Type check, web: exit 0. Type check, phone (both configs): exit 0.
```

- Lint on the two Takes folders: exit 0, on the first merge. Those files are the same in the second.
- The new tests do test the fixes. Against the old code, 5 of 6 web tests and 3 of 4 phone tests fail. The other two are the extra guards the builder names.
- The faults above were seen with throw-away tests on the old and the new phone code, and in a real browser (Chromium, 390 px wide) for the web. Both ran before the second merge, which brought no change to the Takes, Seen or shared list files. The throw-away files are removed.
- m3's missing time limit and m9's reach were read from the code. m9's effect was seen in the browser.
- Not done: the full suites, a real phone, Safari or Firefox, a screen reader.
