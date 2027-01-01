# pxU3, short check of the last repair (pxU3-fix2): Today after midnight and the line for other days

Reviewed commit: `c437c7d7011f3f549136ac4895a5719397413e7f`, the repair alone against `ee8d685ab` joined with `c4c1100f9`; also against `origin/main` at `f6747b16b`
Blockers: 0
Majors: 1 (from this branch, not on main; narrow, and the mend is one sentence)
Minors: 4 (all from this branch)
Tests: pass
Verdict: may it land: **no**, not as it is, by the task's own rule: one sentence is not so. With that one sentence changed (tried, tests pass) it may land, without another check.

The checker did not write the code. Made-up city, a database of its own. "Tried" means done in a running build. "Read" means in the code only.

## 1. The buttons on a set clock

How: the real server and the built web app, both on a set clock, Mon 4 to Sun 10 Jan 2027. Each day at 23:59, 0:01, 1:30, 4:59, 5:01, noon and 6pm. All four buttons, and the page with no button chosen. For each page the server's own reply was put beside what the page draws. The check reads the days by its own rule, not by the code's.

| Asked | Answer |
| --- | --- |
| Is every event that was sent under a button or named in the line? | **Yes.** 245 pages, 2,452 events sent: 1,899 drawn, 553 named in the line, 0 left out without a word |
| Is an event ever under a wrong day? | **No.** 0 of 1,899. Every card also names its right day |
| Is an event of the chosen day ever named as on another day? | **No.** 0 of 553 |
| Is an event drawn twice, or drawn and also named? | **No** |
| Is each sentence so? | **For the whole city, yes. For a single area, no: major 1** |

Monday 1:30am, the case of round 2: "Tomorrow" draws 12 of 12 sent. Saturday 1:30am: 11 of 12, and the other is named. After midnight "Tomorrow" holds two days, the coming one and the next; each card names its day.

Single areas: 480 more pages (1:30am, noon and 6pm, a share of the areas each day, and two areas with one event each and no place that Today shows). No event left out without a word, none under a wrong day.

## 2. Major

### Major 1. "Pick another day" when no button shows the event
- **Where:** `apps/web/src/consumer/lib/today.ts:99` (`quietWords`, the `otherDays` sentence).
- **Trigger:** pick an area where the server sends only events, and all of them are on days that no button covers. Example: Monday noon, an area whose one event is on Wednesday at 6:30pm.
- **Seen:** under all four buttons the page says "There are events on other days. Pick another day or ask Tilly." No other day shows it. 48 of the 480 area pages, at 1:30am, noon and 6pm.
- **Way round:** the line just above names the event and links to the week, where it is listed.
- **Reach:** only a single area with no place to show. Never seen for the whole city. Round 2 saw this sentence with a shaped reply only; here the real server gave it. The repair's own hand-over lists it as a known limit.
- **Why a major:** the task counts a sentence that is not so as one. No event is lost by it.
- **Main too:** no. Main draws every event it is sent, under every button (read).
- **Smallest fix:** one sentence, in `today.ts:99` and in the test that quotes it (`today-day.test.tsx:152`): "The events on other days are named above. You can also ask Tilly." That is so each time it shows, because the line with the names always stands above it. Tried in the tests (98 of 98 pass), not in a running build.

## 3. The line for other days, and its link

- The line is so in all 189 city pages that have it: the names, the "Sold out" warning, and no name that was not sent. The other warnings were read in the code: all of an event's are put in.
- Its link opens "Events next 7 days". Of the 553 named events, 530 are listed there and 23 are not: minor 1.

## 4. Minors

1. **The link's page leaves out bar nights and nightlife.** `apps/web/src/consumer/components/TodayRows.tsx:140`, with `apps/web/app/(consumer)/events/page.tsx` (`BAR_NIGHTS`). An event of those two kinds is named in the line, but the linked page shows it only after its kind is picked. 23 of 553, all of these kinds. The page also stops at 100 events (read, not seen here). Main has the same page, but not the line. Smallest fix, not tried: make each name a link to its own event.
2. **The line does not say which day.** `TodayRows.tsx:140`. Two events with one name read as the same thing: at 0:01 on Monday, "This weekend" drew "Chef's table pop-up" and the line named "Chef's table pop-up" as on another day. Both are true, of two events. Smallest fix, not tried: put the day after the name. Not on main.
3. **STATUS.md points to a hand-over that is not there.** It names `.handover/pxu3-fix2-r1.md`; the file is `.handover/pxU3-fix2.md`. Smallest fix, not tried: correct the name. Not on main.
4. **Two spaces were lost.** `today.ts:70` (`TIME =/`) and `TodayRows.tsx:11` (`quietWords,reasonLeft`). Lint does not mind. Not on main.

## 5. Did anything else change?

No. Against `ee8d685ab` joined with `c4c1100f9`, nine files differ: `today.ts`, `TodayRows.tsx`, `today-day.test.tsx`, `docs/OPEN-ITEMS.md`, `STATUS.md`, `.review/pxU3-r2.md` (the same as in round 2), the new hand-over, and one line taken out of each of the two older hand-overs. No server file, no database step, no package.

## 6. Tests

The whole web app, once, on exactly the reviewed commit:

```
apps/web                                   Test Files  262 passed (262)   Tests  3493 passed (3493)
size check                                 First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 296.2 KB.
today-day.test.tsx, source before the repair   Tests  7 failed | 91 passed (98)
today-day.test.tsx, with the fix of major 1    Tests  98 passed (98)
```

- The 7 that fail without the repair are its six new tests and the changed one, as its author says.
- The changed test is no weaker. It still compares both ends exactly; only the start for "Tomorrow" at 1:30am on Saturday moved, from 0:29 on Sunday to 5:29 on Saturday.
- The new tests do not cover major 1.
- With data in the pages (the running build, a Sunday evening, when few events are left to draw): Today 242.7 KB, "Tomorrow" 243.6 KB, the week's events 236.4 KB, Explore 266.5 KB, `/me/privacy` 296.3 KB. All under 300 KB. Today was not measured at a fuller hour; it has 56 KB to spare.
- Lint on the three changed files: no errors.

## 7. Landing

- `main` moved to `f6747b16b` (search only). `STATUS.md` now clashes: keep both entries. Everything else joins by itself. The search change does not touch the web app or what Today reads. The joined code was not built or tested.

Not checked: a browser, a phone or a screen reader (the pages were read as the server sends them); signed-in and under-18 views; trending rows with data in them; the tests of `packages/ui-web` (nothing there changed in this repair); the separate `typecheck` (the build's own type step passed).

## 8. Ready rows for docs/OPEN-ITEMS.md

If major 1 is mended before landing, leave its row out.

| From | Where | What | Size |
| --- | --- | --- | --- |
| pxU3 check, r3, major 1 | `apps/web/src/consumer/lib/today.ts` (`quietWords`) | In an area whose only events are on days no button covers, the page says "Pick another day", but no button shows them. Say that they are named above. | major |
| pxU3 check, r3, minor 1 | `apps/web/src/consumer/components/TodayRows.tsx` (the line "On other days") | Its link opens the week's events, which leave out bar nights and nightlife until that kind is picked. Make each name a link to its event. | minor |
| pxU3 check, r3, minor 2 | the same line | It names events without their day, so two events with one name cannot be told apart. | low |
