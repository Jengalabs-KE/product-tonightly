# pxU3, last check (pxU3-fix4): the words for the time in the line on Today

Reviewed commit: `1eafe17a2`, against `c94d3993d` (main is still at `14a90f3ab`, and the branch holds it)
Blockers: 0
Majors: 0
Minors: 3 (none stops landing)
Tests: pass (count lines in part 5)
Verdict: may it land: **yes**

The checker did not write the code. Made-up events only. Pages were drawn by the real component with a made-up reply on a set clock. No server and no browser was run.

## 1. Major 1 of round 4: closed

57,792 pages: noon, 6pm and 1:30am, each day of four weeks (an ordinary one, over a month end, over 31 December, over a leap day), all four buttons. Each page held one event or a whole week with an event every hour. Nine more times of day were drawn with an event every half hour: 0:00, 2:00, 4:59, 5:00, 5:01, 16:59, 17:00, 22:00 and 23:59. The check works out the words by its own rule, not with the page's code.

| Does a line in "At other times" contradict | Answer |
| --- | --- |
| the card of the same event? | **No.** 382,536 names, all with the card's day and hour |
| the button? | **No.** Never "Tonight" or "Today" under "Tonight" or "Late night"; never "Tomorrow" or tomorrow's date under "Tomorrow". Under "This weekend" see minor 2 |
| the date at the top of the page? | **No.** At night the line can give that same date, now with its hour and under "At other times", which is so. For "Tomorrow, 1am" see minor 1 |
| the sentence under the buttons? | **No.** 47,900 pages have it, each with the line above it and with the right word for the button |

The same check on the code as it was before finds 720 contradictions with the button in the ordinary week alone. So the check can see the fault, and it is gone.

## 2. The new words agree, and no event is lost

- "On other days" is on no page. Each page with the sentence "The events at other times are named above" has the line "At other times", above it. No page has the sentence without the line, or nothing drawn and the line without the sentence.
- Of 451,584 events sent, 69,048 were drawn and 382,536 named. 0 lost, 0 both drawn and named, 0 named twice.
- Also right, at six times under all four buttons: a place beside events, one event in two rows, a cancelled event (its warning follows the hour), an event with no time, a failed row, a picked area, trends switched off, nothing sent.

## 3. Findings

### Minor 1. "Tomorrow, 1am" is the night after tomorrow's evening
- **Where:** `apps/web/src/consumer/lib/format.ts:149` (`whenLabel`), now also used at `apps/web/src/consumer/components/TodayRows.tsx:140`.
- **Trigger:** by day or in the evening, under a button other than "Tomorrow", an event that starts between 0:00 and 5:00 two dates ahead.
- **Seen:** Monday 7 Dec at noon, an event at 1am on Wednesday 9 Dec: "Tomorrow, 1am". A reader who counts by the calendar takes it for Tuesday. Before this repair the line said "Wed 9 Dec".
- **Why not a major:** it is the product's own rule (the day runs to 5am). The card says the same, on main too, and so does the top of the event's page. The button "Tomorrow" shows the event, and the event's page gives the date. The last report asked for these words.
- **Smallest fix, not tried:** in `whenLabel`, for hours before 5am, say "Tomorrow night" in place of "Tomorrow". It changes every card, so it is a piece of its own.

### Minor 2. In the first hours of Monday, "This weekend" leaves out the night that is still on
- **Where:** `apps/web/src/consumer/lib/today.ts` (`chipRange`), not touched by this repair.
- **Trigger:** Monday between 0:00 and 5:00, button "This weekend", an event later that same night.
- **Seen:** "At other times: (name), Tonight, 2am." and "Nothing listed for this weekend."
- **Why not a major:** the code says on purpose that the weekend is then the coming one, as the server does, so the sentence is so. The event is named. But the shared windows in `windows.ts` end a weekend on Monday at 5am, so two rules meet here.
- **Smallest fix:** none now. Settle it with the open row pxU3-fix1 #1, which asks the same about the hours after midnight.

### Minor 3. A comment still has the old words
- **Where:** `apps/web/src/consumer/lib/today.ts:96`: "With events sent for other days".
- **Trigger:** none for a user.
- **Smallest fix:** "for other times". No row needed.

## 4. Every new test is red without its change, and nothing else changed

| Put back | Red in `today-day.test.tsx` |
| --- | --- |
| both source files | 17: all 10 new tests and the 7 changed ones, as the author says |
| the line only | 12: all 10 new and 2 changed |
| the sentence only | 5 changed |
| only the day in place of day and hour | 12: all 10 new and 2 changed |
| only the words "On other days" | 1: the new test for 1:30am |

Eight files differ. In code: one line and one import in `TodayRows.tsx`, one sentence in `today.ts`, and the test file. The rest is `STATUS.md` (one entry), `docs/OPEN-ITEMS.md` (one row reworded, one added), two hand-overs, and `.review/pxU3-r4.md`, which is the same file as on the checker's branch. No server file, database step or package.

## 5. Tests

```
today-day, today, today-states, look-rules         Test Files  4 passed (4)   Tests  134 passed (134)
today-day.test.tsx, both source files as before    Tests  17 failed | 96 passed (113)
  only the line as before                          Tests  12 failed | 101 passed (113)
  only the sentence as before                      Tests  5 failed | 108 passed (113)
  only the day, without the hour                   Tests  12 failed | 101 passed (113)
  only the words "On other days"                   Tests  1 failed | 112 passed (113)
the checker's sweep and mixed pages, with one      Test Files  1 failed | 5 passed (6)
  extra case (below); not committed                Tests  1 failed | 28 passed (29)
the sweep on the code as before, ordinary week     Tests  1 failed (1)   (as it should be)
typecheck of apps/web                              no errors
lint of the three changed code files               no errors
```

The 28 are the four weeks and the 24 mixed pages. The one red is an extra case, with the page's clock two seconds behind the server's. It flagged 338 names, and none of them is a wrong sentence. In 329 the page was asked for just before 5:00 and answered at 5:00: under "Tomorrow" the line says, for example, "Mon 28 Dec, 6am", the date at the top of the page, and that is so. The checker's rule took its "tomorrow" from the slower clock. The other 9 are minor 2.

Not checked: the real server and a running build; a browser, a phone or a screen reader; the rest of the web tests, the build and the size check; the one older test that is red since 1 January 2027 (round 4, minor 3; main too) was not run again; other cities or time zones.

## 6. Ready rows for docs/OPEN-ITEMS.md

Round 4's row for its minor 3 (the year-dependent test) is not yet in `docs/OPEN-ITEMS.md` on the branch, so it is given again.

| From | Where | What | Size |
| --- | --- | --- | --- |
| pxU3 check, r5, minor 1 (the card on main too) | `apps/web/src/consumer/lib/format.ts` (`whenLabel`) | An event at 1am on Wednesday is "Tomorrow, 1am" on Monday, because the day runs to 5am. By the calendar that reads as Tuesday. Say "Tomorrow night" for the hours before 5am. | minor |
| pxU3 check, r5, minor 2 | `apps/web/src/consumer/lib/today.ts` (`chipRange`); apps/api (GET /today) | On Monday between 0:00 and 5:00, "This weekend" means the coming one, so an event later that night is named at "other times". The shared windows end the weekend on Monday at 5am. Settle with pxU3-fix1 #1. | owner's choice |
| pxU3 check, r4, minor 3 (main too) | `apps/web/app/(consumer)/_lib/test/consumer.test.ts` | One test expects a 2026 date without its year and is red since 1 Jan 2027. Set its clock. | test repair |
