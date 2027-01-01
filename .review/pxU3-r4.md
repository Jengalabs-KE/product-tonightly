# pxU3, short check of the last repair (pxU3-fix3): one sentence on Today, and the day after each name

Reviewed commit: `c94d3993d054a83e6fa7e3e4f12e6572f5864679`, against `c437c7d70` joined with `origin/main` at `14a90f3ab` (main has not moved since)
Blockers: 0
Majors: 1 (from this change, not on main; narrow, and the mend is one line)
Minors: 3
Tests: pass for this change; one older test is red because of the year, on main too
Verdict: may it land: **no**, not as it is, by the task's own rule. Last round's major is closed. But the day that now stands after each name contradicts the line in one case after midnight. With that one line changed (tried, tests pass) it may land.

The checker did not write the code. Made-up events only. "Tried" means drawn by the real component with a made-up reply on a set clock. No server and no browser was run this time.

## 1. Last round's major: the sentence under all four buttons

**Closed.** 56,560 pages: 1:30am, noon and 6pm, seven days in each of four weeks (an ordinary one, and over a month, a year and a leap day), all four buttons. Each page held either one event or a whole week with an event every hour. The check reads the days by its own rule.

| Asked | Answer |
| --- | --- |
| Does a line with the names stand above each "named above"? | **Yes.** 47,620 pages have the sentence, 0 without the line above it. Also so by the code: the sentence needs a reply with cards and nothing drawn, and then each card is an event in the line |
| Also with places, an event with no time, a failed row, one event in two rows? | **Yes** |
| Is "Pick another day" gone? | **Yes.** 0 pages |
| Is an event lost, or drawn and also named? | **No.** 112,448 sent: 17,208 drawn, 95,240 named, 0 lost, 0 twice |
| Is every sentence so? | **No: major 1.** At 1:30am see also minor 1 |

## 2. The day after each name

As a date it is right for all 95,240, over midnight, month, year and leap day, and the warning still follows it. It is the day the event starts, as on the event's own page. In one case that date contradicts the words around it: major 1.

### Major 1. "On other days" names tomorrow's own date under "Tomorrow"
- **Where:** `apps/web/src/consumer/components/TodayRows.tsx:140`.
- **Trigger:** by day or in the evening, the button "Tomorrow", and an event that starts between 0:00 and 5:00 on tomorrow's date.
- **Seen:** Monday 14 Dec at noon, an event at 0:30 on Tuesday. Under "Tomorrow" the page says: "On other days: (name), Tue 15 Dec." and "Nothing listed for tomorrow." Tomorrow is Tue 15 Dec. The same at 6pm, and on 31 Dec for an event at 0:00 on Fri 1 Jan. All 560 such cases in the sweep, none at 1:30am.
- **Why:** the page counts the hours to 5am as the night before and puts the event under "Tonight". The line prints the calendar date. Each is right alone; together they are not so.
- **Reach:** late events, and events whose source gives a date but no time: the discovery service keeps those as 0:00 (`services/discovery/src/discovery/adapters/feeds.py:130`, `partner.py:230`). "Our picks" takes events of the next seven days at any hour. Read in the code; not seen with the real server, and how many such events there are was not counted.
- **Way round:** "Tonight" shows the event. None is lost.
- **From this change?** Yes. Before it the line gave no day, so nothing contradicted it. Main does not have the line.
- **Smallest fix, tried:** use the card's own words in the line, `whenLabel(c.startsAt, now).replace(" · ", ", ")` in place of `dayLabel(c.startsAt)`. The line then says "On other days: (name), Tonight, 12:30am", as the card does; other days read "Wed 16 Dec, 7pm". In the sweep of the ordinary week the contradiction goes from 140 to 0. With the two quoted lines in `today-day.test.tsx` updated, 103 of 103 pass and the types are right. It also tells apart two events with one name on the same day at different hours, which the repair lists as a known limit. Add a test for 0:30 under "Tomorrow".

## 3. Minors

1. **At 1:30am the line can name the date at the top of the page.** Under "Tonight", "Late night" and, on most days, "This weekend", this evening's event is "On other days: (name), Mon 14 Dec", and the page's own heading says Mon 14 Dec. By the product's rule it is so: the day turns at 5am, and "Tomorrow" shows the event. A reader can still stumble. Not counted as a major, because line, buttons and rule agree and only the heading follows the calendar. Smallest fix, not tried: "At other times:" in the line, and "The events at other times are named above." in the sentence. Not on main.
2. **An event with a date and no time is called "Tonight, 12am" on the evening before.** Older than this change and on main too: it comes from the 0:00 above. The fix of major 1 makes the line agree with the card; it does not mend this. The reply needs to say that the time is not known.
3. **The year-dependent test.** `app/(consumer)/_lib/test/consumer.test.ts` expects "checked 12 Nov" and gets "checked 12 Nov 2026" since 1 Jan 2027. Run on main as well: red there too, as the author expected. Not from this change.

## 4. Did anything else change?

No. After the join with main, six files differ: `TodayRows.tsx` (the day, and a space), `today.ts` (the sentence, and a space), `today-day.test.tsx`, `STATUS.md`, `docs/OPEN-ITEMS.md` (one row) and the hand-over. The join itself only settles the two clashes, with both sides kept, and adds `.review/pxU3-r3.md`, unchanged. No server file, database step or package. Last round's minors 2, 3 and 4 are closed; minor 1 has its row.

## 5. Tests

```
today-day.test.tsx, as it is                       Tests  103 passed (103)
with today, today-states and look-rules            Test Files  4 passed (4)   Tests  124 passed (124)
today-day.test.tsx, both source files as before    Tests  7 failed | 96 passed (103)
  only the sentence as before                      Tests  5 failed | 98 passed (103)
  only the line as before                          Tests  2 failed | 101 passed (103)
today-day.test.tsx, with the fix of major 1        Tests  103 passed (103)
the checker's sweep (not committed)                Test Files  4 passed (4)   Tests  6 passed (6)
consumer.test.ts, this branch                      Tests  1 failed | 204 passed (205)
consumer.test.ts, main                             Tests  1 failed | 203 passed (204)
typecheck of apps/web                              no errors
lint of the three changed files                    no errors
```

The 7 are the five new tests and the two changed ones, as the author says. Each part of the change has a test that is red without it. No test covers major 1.

Not checked: the real server and a running build; a browser, a phone or a screen reader; the rest of the web tests, the build and the size check (the author's counts were not repeated); `packages/ui-web`; how many real events start between 0:00 and 5:00.

## 6. Ready rows for docs/OPEN-ITEMS.md

If major 1 is mended before landing, leave its row out.

| From | Where | What | Size |
| --- | --- | --- | --- |
| pxU3 check, r4, major 1 | `apps/web/src/consumer/components/TodayRows.tsx` (the line "On other days") | Under "Tomorrow", an event that starts between 0:00 and 5:00 on tomorrow's date is named "on other days" with tomorrow's date. Use the card's own words for the time (`whenLabel`). | major |
| pxU3 check, r4, minor 1 | the same line, and `quietWords` in `apps/web/src/consumer/lib/today.ts` | Between midnight and 5am the line can name the date at the top of the page as another day. Say "At other times". | low |
| pxU3 check, r4, minor 2 (main too) | services/discovery (date-only events); apps/api (GET /today) | An event with a date and no time is kept as 0:00, so Today calls it "Tonight, 12am" on the evening before. The reply should say that the time is not known. | minor |
| pxU3 check, r4, minor 3 (main too) | `apps/web/app/(consumer)/_lib/test/consumer.test.ts` | One test expects a 2026 date without its year and is red since 1 Jan 2027. Set its clock. | test repair |
