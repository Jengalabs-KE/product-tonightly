# pxU2-fix2: the night's ways to help, on the phone

Status: finished
Branch: the one this session was given, from `bc79aedbf` joined with `origin/main` at `16cf127`. In `STATUS.md` both entries are kept. The report of round 2 is copied to `.review/pxU2-r2.md`.
Model and effort: the ones the brief sets (effort medium). No helpers.

## Founder said

Nothing beyond the brief.

## What the pages do now

- **Night page, while the night is on.** "We're here" and "I'm home safe", then the way to Home safe, then Directions, Ride and Call, then "Going home" with "Share my trip". What is about the crew comes after. It is the same once somebody has said that they are home, here or elsewhere.
- **Night page before the night and the morning after.** The same row, "Home safe, 999 and 112", stands under the tiles. "We're here" comes next.
- **Night page of a plan that was called off.** The way to Home safe is the first thing.
- **Home safe.** 999 and 112, the trusted contact, the rides, then "I'm home" and the check. It is one page in every state: also with no plan read, called off, and after "I'm home".
- **Late answers.** What comes late comes under the ways to help. A button that tells the crew takes no press in the second after it appeared or moved.
- **A slow or missing answer.** After one second the saved copy is there and says "A copy. Saved 5 min ago." With no copy, the way to Home safe is there at once, with "Try again". After ten seconds: "Still opening your night" and "Your connection may be weak. We keep trying." The words and waits are the website's.
- **Plan page and result.** With no answer yet, "Open the night" is at the bottom when the saved copy, or the tapped row, says that the night is on. When the answer comes, the page takes no tap for a moment.
- **Result and booking page.** No "Book it myself" from the planned end on. A place with no number but a website or Instagram has those buttons. A place with a phone and WhatsApp offers both, and the one that was used is kept with the answer. On the night page the second one is under "Getting there".

Who is told what, and when, does not change. No server file, no database step, no contract change, no new package.

## Findings of round 2

| Finding | State |
|---|---|
| 1 to 5, the night's ways to help | Done |
| 6, 9, 10 | Done |
| 8 | Done on the result. A link straight to the form is a row: pxU2-fix2 #4 |
| 7, 11, 12 | Rows pxU2-fix2 #1, #2, #3 |
| 13 | It has its row: pxU2-fix1 #4 |

## Tests run

```
apps/mobile, src/features/night
 Test Files  11 passed (11)
      Tests  385 passed | 47 skipped (432)
apps/mobile, src/features/plan, half 1
 Test Files  1 failed | 14 passed (15)
      Tests  1 failed | 519 passed (520)
   the one that failed, after its change (bookingWords.test.tsx, the whole file)
      Tests  41 passed (41)
apps/mobile, src/features/plan, half 2
 Test Files  15 passed (15)
      Tests  222 passed | 2 skipped (224)
apps/mobile, src/features/place and src/ui
 Test Files  14 passed (14)
      Tests  174 passed (174)
```

Types clean (both settings of the phone app). Lint clean on every changed file. The whole app was not run. The 47 skipped wait for the website's file, as before.

New tests on the old code (`bc79aedbf`):

```
waysToHelp.test.tsx and nightWay.test.tsx together
      Tests  64 failed | 26 passed (90)
```

The 25 older tests of `nightWay.test.tsx` are green there, and one new one: Home safe of a plan that was called off. It is a guard. All other new tests are red there.

Older tests that changed:
- "called off": it asked that the way to Home safe is gone. It now asks that it is there and works, as ordered.
- "home safe keeps the shape": it asked for no "Trusted contact" while the settings of the check are read. The contact no longer waits for them. It now asks that nothing of the check is there, and that the rides are.
- "switch off … as the organiser": it looked for one "Open their website" on the whole screen. It now looks in the panel, and asks for the one on the result too.

## The table: top edges, in points

Each cell is main / `bc79aedbf` / after. The browser build at 852 high, made-up plan, a contact saved unless the row says none. Organiser and friend were both measured; where they differ the cell has both, as low~high. "-" is: not on the page. 612 loads for each of the three builds, no error on any page. After the last touch (the space around "Change" on Home safe, its height kept) 430 with normal letters was measured again: the same.

A script compared every number: **2,503 pairs of a way to help and the two main buttons of the night page. None is lower than on main, and none is gone.**

| When | Page | Way | 320 | 393 | 430 | 320, double | 393, double | 430, double |
|---|---|---|---|---|---|---|---|---|
| the day before | night | way to Home safe | 1131 / 1147 / 423 | 1115 / 1131 / 423 | 1115 / 1131 / 423 | 2290 / 2476 / 845 | 1914 / 2038 / 737 | 1772 / 1896 / 737 |
| the day before | night | Directions | 343 / 343 / 343 | 343 / 343 / 343 | 343 / 343 / 343 | 657 / 711 / 657 | 549 / 549 / 549 | 549 / 549 / 549 |
| the day before | night | Ride | 343 / 343 / 343 | 343 / 343 / 343 | 343 / 343 / 343 | 657 / 711 / 657 | 549 / 549 / 549 | 549 / 549 / 549 |
| the day before | night | Call | 343 / 343 / 343 | 343 / 343 / 343 | 343 / 343 / 343 | 657 / 711 / 657 | 549 / 549 / 549 | 549 / 549 / 549 |
| the day before | Home safe | 999 | 572 / 104 / 104 | 556 / 104 / 104 | 540 / 104 / 104 | 1191 / 190 / 190 | 1020 / 154 / 154 | 988 / 154 / 154 |
| the day before | Home safe | 112 | 572 / 104 / 104 | 556 / 104 / 104 | 540 / 104 / 104 | 1191 / 250 / 250 | 1020 / 154 / 154 | 988 / 154 / 154 |
| the day before | Home safe | trusted contact | 278 / 406 / 204 | 262 / 390 / 204 | 262 / 390 / 204 | 644 / 894 / 368 | 580 / 734 / 272 | 548 / 702 / 272 |
| the day before | Home safe | message the contact | 304 / 432 / 230 | 288 / 416 / 230 | 288 / 416 / 230 | 724 / 974 / 448 | 624 / 778 / 316 | 592 / 746 / 316 |
| the day before | Home safe | rides | 434 / 578 / 360 | 418 / 562 / 360 | 418 / 562 / 360 | 935 / 1199 / 657 | 800 / 968 / 490 | 768 / 936 / 490 |
| the day before | Home safe, none saved | 999 | 726 / 104 / 104 | 694 / 104 / 104 | 678 / 104 / 104 | 1400 / 190 / 190 | 1268 / 154 / 154 | 1236 / 154 / 154 |
| the day before | Home safe, none saved | trusted contact (form) | 278 / 406 / 204 | 262 / 390 / 204 | 262 / 390 / 204 | 644 / 894 / 368 | 580 / 734 / 272 | 548 / 702 / 272 |
| the day before | Home safe, none saved | rides | 588 / 726 / 440 | 556 / 694 / 424 | 556 / 694 / 424 | 1144 / 1408 / 798 | 1048 / 1216 / 670 | 1016 / 1184 / 670 |
| an hour to go | night | way to Home safe | 1245 / 1265 / 439 | 1229 / 1249 / 439 | 1229 / 1249 / 439 | 2510 / 2704 / 953 | 2098 / 2230 / 809 | 1956 / 2088 / 809 |
| an hour to go | night | Directions | 359 / 359 / 359 | 359 / 359 / 359 | 359 / 359 / 359 | 765 / 819 / 765 | 621 / 621 / 621 | 621 / 621 / 621 |
| an hour to go | night | Ride | 359 / 359 / 359 | 359 / 359 / 359 | 359 / 359 / 359 | 765 / 819 / 765 | 621 / 621 / 621 | 621 / 621 / 621 |
| an hour to go | night | Call | 359 / 359 / 359 | 359 / 359 / 359 | 359 / 359 / 359 | 765 / 819 / 765 | 621 / 621 / 621 | 621 / 621 / 621 |
| an hour to go | Home safe | 999 | 572 / 104 / 104 | 556 / 104 / 104 | 540 / 104 / 104 | 1191 / 190 / 190 | 1020 / 154 / 154 | 988 / 154 / 154 |
| an hour to go | Home safe | 112 | 572 / 104 / 104 | 556 / 104 / 104 | 540 / 104 / 104 | 1191 / 250 / 250 | 1020 / 154 / 154 | 988 / 154 / 154 |
| an hour to go | Home safe | trusted contact | 278 / 406 / 204 | 262 / 390 / 204 | 262 / 390 / 204 | 644 / 894 / 368 | 580 / 734 / 272 | 548 / 702 / 272 |
| an hour to go | Home safe | message the contact | 304 / 432 / 230 | 288 / 416 / 230 | 288 / 416 / 230 | 724 / 974 / 448 | 624 / 778 / 316 | 592 / 746 / 316 |
| an hour to go | Home safe | rides | 434 / 578 / 360 | 418 / 562 / 360 | 418 / 562 / 360 | 935 / 1199 / 657 | 800 / 968 / 490 | 768 / 936 / 490 |
| an hour to go | Home safe, none saved | 999 | 726 / 104 / 104 | 694 / 104 / 104 | 678 / 104 / 104 | 1400 / 190 / 190 | 1268 / 154 / 154 | 1236 / 154 / 154 |
| an hour to go | Home safe, none saved | trusted contact (form) | 278 / 406 / 204 | 262 / 390 / 204 | 262 / 390 / 204 | 644 / 894 / 368 | 580 / 734 / 272 | 548 / 702 / 272 |
| an hour to go | Home safe, none saved | rides | 588 / 726 / 440 | 556 / 694 / 424 | 556 / 694 / 424 | 1144 / 1408 / 798 | 1048 / 1216 / 670 | 1016 / 1184 / 670 |
| the start | night | way to Home safe | 1583 / 1685 / 184 | 1519 / 1621 / 184 | 1503 / 1605 / 184 | 3302 / 3576 / 216 | 2762 / 2974 / 216 | 2666 / 2878 / 216 |
| the start | night | Directions | 359 / 485 / 252 | 343 / 469 / 252 | 343 / 469 / 252 | 729 / 909 / 376 | 585 / 711 / 376 | 585 / 711 / 376 |
| the start | night | Ride | 359 / 485 / 252 | 343 / 469 / 252 | 343 / 469 / 252 | 729 / 909 / 376 | 585 / 711 / 376 | 585 / 711 / 376 |
| the start | night | Call | 359 / 485 / 252 | 343 / 469 / 252 | 343 / 469 / 252 | 729 / 909 / 376 | 585 / 711 / 376 | 585 / 711 / 376 |
| the start | night | rides, "Going home" | 861 / 939 / 370 | 829 / 907 / 370 | 829 / 907 / 370 | 1673 / 1909 / 620 | 1425 / 1607 / 620 | 1393 / 1575 / 620 |
| the start | night | "Share my trip" | 953 / 1037 / 468 | 921 / 1005 / 468 | 921 / 1005 / 468 | 1861 / 2103 / 814 | 1581 / 1769 / 782 | 1549 / 1737 / 782 |
| the start | night | trip to the contact | 1059 / 1143 / 574 | 1011 / 1095 / 558 | 1011 / 1095 / 558 | 2129 / 2371 / 1082 | 1785 / 1973 / 986 | 1753 / 1941 / 986 |
| the start | Home safe | 999 | 572 / 104 / 104 | 556 / 104 / 104 | 540 / 104 / 104 | 1191 / 190 / 190 | 1020 / 154 / 154 | 988 / 154 / 154 |
| the start | Home safe | 112 | 572 / 104 / 104 | 556 / 104 / 104 | 540 / 104 / 104 | 1191 / 250 / 250 | 1020 / 154 / 154 | 988 / 154 / 154 |
| the start | Home safe | trusted contact | 278 / 592 / 204 | 262 / 576 / 204 | 262 / 576 / 204 | 644 / 1296 / 368 | 580 / 1136 / 272 | 548 / 1060 / 272 |
| the start | Home safe | message the contact | 304 / 618 / 230 | 288 / 602 / 230 | 288 / 602 / 230 | 724 / 1376 / 448 | 624 / 1180 / 316 | 592 / 1104 / 316 |
| the start | Home safe | rides | 434 / 764 / 360 | 418 / 748 / 360 | 418 / 748 / 360 | 935 / 1601 / 657 | 800 / 1370 / 490 | 768 / 1294 / 490 |
| the start | Home safe, none saved | 999 | 726 / 104 / 104 | 694 / 104 / 104 | 678 / 104 / 104 | 1400 / 190 / 190 | 1268 / 154 / 154 | 1236 / 154 / 154 |
| the start | Home safe, none saved | trusted contact (form) | 278 / 592 / 204 | 262 / 576 / 204 | 262 / 576 / 204 | 644 / 1296 / 368 | 580 / 1136 / 272 | 548 / 1060 / 272 |
| the start | Home safe, none saved | rides | 588 / 912 / 440 | 556 / 880 / 424 | 556 / 880 / 424 | 1144 / 1810 / 798 | 1048 / 1618 / 670 | 1016 / 1542 / 670 |
| "We're here" | night | way to Home safe | 1599 / 1709 / 184 | 1535 / 1645 / 184 | 1519 / 1629 / 184 | 3386 / 3660 / 260 | 2846 / 3058 / 260 | 2750 / 2962 / 260 |
| "We're here" | night | Directions | 359 / 485 / 252 | 343 / 469 / 252 | 343 / 469 / 252 | 729 / 953 / 420 | 585 / 755 / 420 | 585 / 755 / 420 |
| "We're here" | night | Ride | 359 / 485 / 252 | 343 / 469 / 252 | 343 / 469 / 252 | 729 / 953 / 420 | 585 / 755 / 420 | 585 / 755 / 420 |
| "We're here" | night | Call | 359 / 485 / 252 | 343 / 469 / 252 | 343 / 469 / 252 | 729 / 953 / 420 | 585 / 755 / 420 | 585 / 755 / 420 |
| "We're here" | night | rides, "Going home" | 877 / 963 / 370 | 845 / 931 / 370 | 845 / 931 / 370 | 1757 / 1993 / 664 | 1509 / 1691 / 664 | 1477 / 1659 / 664 |
| "We're here" | night | "Share my trip" | 969 / 1061 / 468 | 937 / 1029 / 468 | 937 / 1029 / 468 | 1945 / 2187 / 858 | 1665 / 1853 / 826 | 1633 / 1821 / 826 |
| "We're here" | night | trip to the contact | 1075 / 1167 / 574 | 1027 / 1119 / 558 | 1027 / 1119 / 558 | 2213 / 2455 / 1126 | 1869 / 2057 / 1030 | 1837 / 2025 / 1030 |
| "We're here" | Home safe | 999 | 572 / 104 / 104 | 556 / 104 / 104 | 540 / 104 / 104 | 1191 / 190 / 190 | 1020 / 154 / 154 | 988 / 154 / 154 |
| "We're here" | Home safe | 112 | 572 / 104 / 104 | 556 / 104 / 104 | 540 / 104 / 104 | 1191 / 250 / 250 | 1020 / 154 / 154 | 988 / 154 / 154 |
| "We're here" | Home safe | trusted contact | 278 / 592 / 204 | 262 / 576 / 204 | 262 / 576 / 204 | 644 / 1296 / 368 | 580 / 1136 / 272 | 548 / 1060 / 272 |
| "We're here" | Home safe | message the contact | 304 / 618 / 230 | 288 / 602 / 230 | 288 / 602 / 230 | 724 / 1376 / 448 | 624 / 1180 / 316 | 592 / 1104 / 316 |
| "We're here" | Home safe | rides | 434 / 764 / 360 | 418 / 748 / 360 | 418 / 748 / 360 | 935 / 1601 / 657 | 800 / 1370 / 490 | 768 / 1294 / 490 |
| "We're here" | Home safe, none saved | 999 | 726 / 104 / 104 | 694 / 104 / 104 | 678 / 104 / 104 | 1400 / 190 / 190 | 1268 / 154 / 154 | 1236 / 154 / 154 |
| "We're here" | Home safe, none saved | trusted contact (form) | 278 / 592 / 204 | 262 / 576 / 204 | 262 / 576 / 204 | 644 / 1296 / 368 | 580 / 1136 / 272 | 548 / 1060 / 272 |
| "We're here" | Home safe, none saved | rides | 588 / 912 / 440 | 556 / 880 / 424 | 556 / 880 / 424 | 1144 / 1810 / 798 | 1048 / 1618 / 670 | 1016 / 1542 / 670 |
| the planned end | night | way to Home safe | 1401 / 1523 / 184 | 1369 / 1491 / 184 | 1353 / 1475 / 184 | 2814 / 3188 / 260 | 2446 / 2722 / 260 | 2382 / 2658 / 260 |
| the planned end | night | Directions | 343 / 485 / 252 | 343 / 485 / 252 | 343 / 485 / 252 | 657 / 989 / 420 | 549 / 791 / 420 | 549 / 791 / 420 |
| the planned end | night | Ride | 343 / 485 / 252 | 343 / 485 / 252 | 343 / 485 / 252 | 657 / 989 / 420 | 549 / 791 / 420 | 549 / 791 / 420 |
| the planned end | night | Call | 343 / 485 / 252 | 343 / 485 / 252 | 343 / 485 / 252 | 657 / 989 / 420 | 549 / 791 / 420 | 549 / 791 / 420 |
| the planned end | night | rides, "Going home" | 861 / 963 / 370 | 845 / 947 / 370 | 845 / 947 / 370 | 1685 / 2029 / 664 | 1473 / 1727 / 664 | 1441 / 1695 / 664 |
| the planned end | night | "Share my trip" | 953 / 1061 / 468 | 937 / 1045 / 468 | 937 / 1045 / 468 | 1873 / 2223 / 858 | 1629 / 1889 / 826 | 1597 / 1857 / 826 |
| the planned end | night | trip to the contact | 1059 / 1167 / 574 | 1027 / 1135 / 558 | 1027 / 1135 / 558 | 2141 / 2491 / 1126 | 1833 / 2093 / 1030 | 1801 / 2061 / 1030 |
| the planned end | Home safe | 999 | 822 / 104 / 104 | 806 / 104 / 104 | 790 / 104 / 104 | 1657 / 190 / 190 | 1486 / 154 / 154 | 1410 / 154 / 154 |
| the planned end | Home safe | 112 | 822 / 104 / 104 | 806 / 104 / 104 | 790 / 104 / 104 | 1657 / 250 / 250 | 1486 / 154 / 154 | 1410 / 154 / 154 |
| the planned end | Home safe | trusted contact | 528 / 656 / 204 | 512 / 640 / 204 | 512 / 640 / 204 | 1110 / 1360 / 368 | 1046 / 1200 / 272 | 970 / 1124 / 272 |
| the planned end | Home safe | message the contact | 554 / 682 / 230 | 538 / 666 / 230 | 538 / 666 / 230 | 1190 / 1440 / 448 | 1090 / 1244 / 316 | 1014 / 1168 / 316 |
| the planned end | Home safe | rides | 684 / 828 / 360 | 668 / 812 / 360 | 668 / 812 / 360 | 1401 / 1665 / 657 | 1266 / 1434 / 490 | 1190 / 1358 / 490 |
| the planned end | Home safe, none saved | 999 | 976 / 104 / 104 | 944 / 104 / 104 | 928 / 104 / 104 | 1866 / 190 / 190 | 1734 / 154 / 154 | 1658 / 154 / 154 |
| the planned end | Home safe, none saved | trusted contact (form) | 528 / 656 / 204 | 512 / 640 / 204 | 512 / 640 / 204 | 1110 / 1360 / 368 | 1046 / 1200 / 272 | 970 / 1124 / 272 |
| the planned end | Home safe, none saved | rides | 838 / 976 / 440 | 806 / 944 / 424 | 806 / 944 / 424 | 1610 / 1874 / 798 | 1514 / 1682 / 670 | 1438 / 1606 / 670 |
| 1am | night | way to Home safe | 1401 / 1523 / 184 | 1369 / 1491 / 184 | 1353 / 1475 / 184 | 2846 / 3220 / 260 | 2446 / 2722 / 260 | 2382 / 2658 / 260 |
| 1am | night | Directions | 343 / 485 / 252 | 343 / 485 / 252 | 343 / 485 / 252 | 689 / 1021 / 420 | 549 / 791 / 420 | 549 / 791 / 420 |
| 1am | night | Ride | 343 / 485 / 252 | 343 / 485 / 252 | 343 / 485 / 252 | 689 / 1021 / 420 | 549 / 791 / 420 | 549 / 791 / 420 |
| 1am | night | Call | 343 / 485 / 252 | 343 / 485 / 252 | 343 / 485 / 252 | 689 / 1021 / 420 | 549 / 791 / 420 | 549 / 791 / 420 |
| 1am | night | rides, "Going home" | 861 / 963 / 370 | 845 / 947 / 370 | 845 / 947 / 370 | 1717 / 2061 / 664 | 1473 / 1727 / 664 | 1441 / 1695 / 664 |
| 1am | night | "Share my trip" | 953 / 1061 / 468 | 937 / 1045 / 468 | 937 / 1045 / 468 | 1905 / 2255 / 858 | 1629 / 1889 / 826 | 1597 / 1857 / 826 |
| 1am | night | trip to the contact | 1059 / 1167 / 574 | 1027 / 1135 / 558 | 1027 / 1135 / 558 | 2173 / 2523 / 1126 | 1833 / 2093 / 1030 | 1801 / 2061 / 1030 |
| 1am | Home safe | 999 | 822 / 104 / 104 | 806 / 104 / 104 | 790 / 104 / 104 | 1657 / 190 / 190 | 1486 / 154 / 154 | 1410 / 154 / 154 |
| 1am | Home safe | 112 | 822 / 104 / 104 | 806 / 104 / 104 | 790 / 104 / 104 | 1657 / 250 / 250 | 1486 / 154 / 154 | 1410 / 154 / 154 |
| 1am | Home safe | trusted contact | 528 / 656 / 204 | 512 / 640 / 204 | 512 / 640 / 204 | 1110 / 1360 / 368 | 1046 / 1200 / 272 | 970 / 1124 / 272 |
| 1am | Home safe | message the contact | 554 / 682 / 230 | 538 / 666 / 230 | 538 / 666 / 230 | 1190 / 1440 / 448 | 1090 / 1244 / 316 | 1014 / 1168 / 316 |
| 1am | Home safe | rides | 684 / 828 / 360 | 668 / 812 / 360 | 668 / 812 / 360 | 1401 / 1665 / 657 | 1266 / 1434 / 490 | 1190 / 1358 / 490 |
| 1am | Home safe, none saved | 999 | 976 / 104 / 104 | 944 / 104 / 104 | 928 / 104 / 104 | 1866 / 190 / 190 | 1734 / 154 / 154 | 1658 / 154 / 154 |
| 1am | Home safe, none saved | trusted contact (form) | 528 / 656 / 204 | 512 / 640 / 204 | 512 / 640 / 204 | 1110 / 1360 / 368 | 1046 / 1200 / 272 | 970 / 1124 / 272 |
| 1am | Home safe, none saved | rides | 838 / 976 / 440 | 806 / 944 / 424 | 806 / 944 / 424 | 1610 / 1874 / 798 | 1514 / 1682 / 670 | 1438 / 1606 / 670 |
| after "I'm home" | night | way to Home safe | 1425 / 1555 / 184 | 1393 / 1523 / 184 | 1377 / 1507 / 184 | 2854 / 3344 / 272 | 2486 / 2842 / 236 | 2422 / 2778 / 236 |
| after "I'm home" | night | Directions | 343 / 623 / 252 | 343 / 607 / 252 | 343 / 607 / 252 | 657 / 1455 / 464 | 549 / 1189 / 396 | 549 / 1189 / 396 |
| after "I'm home" | night | Ride | 343 / 623 / 252 | 343 / 607 / 252 | 343 / 607 / 252 | 657 / 1455 / 464 | 549 / 1189 / 396 | 549 / 1189 / 396 |
| after "I'm home" | night | Call | 343 / 623 / 252 | 343 / 607 / 252 | 343 / 607 / 252 | 657 / 1455 / 464 | 549 / 1189 / 396 | 549 / 1189 / 396 |
| after "I'm home" | night | rides, "Going home" | 885 / 995 / 370 | 869 / 979 / 370 | 869 / 979 / 370 | 1725 / 2185 / 708 | 1513 / 1847 / 640 | 1481 / 1815 / 640 |
| after "I'm home" | night | "Share my trip" | 977 / 1093 / 468 | 961 / 1077 / 468 | 961 / 1077 / 468 | 1913 / 2379 / 902 | 1669 / 2009 / 802 | 1637 / 1977 / 802 |
| after "I'm home" | night | trip to the contact | 1083 / 1199 / 574 | 1051 / 1167 / 558 | 1051 / 1167 / 558 | 2181 / 2647 / 1170 | 1873 / 2213 / 1006 | 1841 / 2181 / 1006 |
| after "I'm home" | Home safe | 999 | 520 / 104 / 104 | 520 / 104 / 104 | 482 / 104 / 104 | 1026 / 190 / 190 | 898 / 154 / 154 | 828 / 154 / 154 |
| after "I'm home" | Home safe | 112 | 520 / 104 / 104 | 520 / 104 / 104 | 482 / 104 / 104 | 1026 / 250 / 250 | 898 / 154 / 154 | 828 / 154 / 154 |
| after "I'm home" | Home safe | trusted contact | 226 / 350 / 204 | 226 / 350 / 204 | 204 / 328 / 204 | 444 / 686 / 368 | 388 / 534 / 272 | 388 / 534 / 272 |
| after "I'm home" | Home safe | message the contact | 252 / 376 / 230 | 252 / 376 / 230 | 230 / 354 / 230 | 524 / 766 / 448 | 432 / 578 / 316 | 432 / 578 / 316 |
| after "I'm home" | Home safe | rides | 382 / 522 / 360 | 382 / 522 / 360 | 360 / 500 / 360 | 770 / 1026 / 692 | 678 / 838 / 560 | 608 / 768 / 490 |
| after "I'm home" | Home safe, none saved | 999 | 674 / 104 / 104 | 658 / 104 / 104 | 620 / 104 / 104 | 1200 / 190 / 190 | 1076 / 154 / 154 | 1076 / 154 / 154 |
| after "I'm home" | Home safe, none saved | trusted contact (form) | 226 / 350 / 204 | 226 / 350 / 204 | 204 / 328 / 204 | 444 / 686 / 368 | 388 / 534 / 272 | 388 / 534 / 272 |
| after "I'm home" | Home safe, none saved | rides | 536 / 670 / 440 | 520 / 654 / 424 | 498 / 632 / 424 | 944 / 1200 / 798 | 856 / 1016 / 670 | 856 / 1016 / 670 |
| home, said elsewhere | night | way to Home safe | 1425 / 1555 / 184 | 1393 / 1523 / 184 | 1377 / 1507 / 184 | 2854 / 3344 / 272 | 2486 / 2842 / 236 | 2422 / 2778 / 236 |
| home, said elsewhere | night | Directions | 343 / 623 / 252 | 343 / 607 / 252 | 343 / 607 / 252 | 657 / 1455 / 464 | 549 / 1189 / 396 | 549 / 1189 / 396 |
| home, said elsewhere | night | Ride | 343 / 623 / 252 | 343 / 607 / 252 | 343 / 607 / 252 | 657 / 1455 / 464 | 549 / 1189 / 396 | 549 / 1189 / 396 |
| home, said elsewhere | night | Call | 343 / 623 / 252 | 343 / 607 / 252 | 343 / 607 / 252 | 657 / 1455 / 464 | 549 / 1189 / 396 | 549 / 1189 / 396 |
| home, said elsewhere | night | rides, "Going home" | 885 / 995 / 370 | 869 / 979 / 370 | 869 / 979 / 370 | 1725 / 2185 / 708 | 1513 / 1847 / 640 | 1481 / 1815 / 640 |
| home, said elsewhere | night | "Share my trip" | 977 / 1093 / 468 | 961 / 1077 / 468 | 961 / 1077 / 468 | 1913 / 2379 / 902 | 1669 / 2009 / 802 | 1637 / 1977 / 802 |
| home, said elsewhere | night | trip to the contact | 1083 / 1199 / 574 | 1051 / 1167 / 558 | 1051 / 1167 / 558 | 2181 / 2647 / 1170 | 1873 / 2213 / 1006 | 1841 / 2181 / 1006 |
| home, said elsewhere | Home safe | 999 | 822 / 104 / 104 | 806 / 104 / 104 | 790 / 104 / 104 | 1657 / 190 / 190 | 1486 / 154 / 154 | 1410 / 154 / 154 |
| home, said elsewhere | Home safe | 112 | 822 / 104 / 104 | 806 / 104 / 104 | 790 / 104 / 104 | 1657 / 250 / 250 | 1486 / 154 / 154 | 1410 / 154 / 154 |
| home, said elsewhere | Home safe | trusted contact | 528 / 350 / 204 | 512 / 350 / 204 | 512 / 328 / 204 | 1110 / 686 / 368 | 1046 / 534 / 272 | 970 / 534 / 272 |
| home, said elsewhere | Home safe | message the contact | 554 / 376 / 230 | 538 / 376 / 230 | 538 / 354 / 230 | 1190 / 766 / 448 | 1090 / 578 / 316 | 1014 / 578 / 316 |
| home, said elsewhere | Home safe | rides | 684 / 522 / 360 | 668 / 522 / 360 | 668 / 500 / 360 | 1401 / 1026 / 692 | 1266 / 838 / 560 | 1190 / 768 / 490 |
| home, said elsewhere | Home safe, none saved | 999 | 976 / 104 / 104 | 944 / 104 / 104 | 928 / 104 / 104 | 1866 / 190 / 190 | 1734 / 154 / 154 | 1658 / 154 / 154 |
| home, said elsewhere | Home safe, none saved | trusted contact (form) | 528 / 350 / 204 | 512 / 350 / 204 | 512 / 328 / 204 | 1110 / 686 / 368 | 1046 / 534 / 272 | 970 / 534 / 272 |
| home, said elsewhere | Home safe, none saved | rides | 838 / 670 / 440 | 806 / 654 / 424 | 806 / 632 / 424 | 1610 / 1200 / 798 | 1514 / 1016 / 670 | 1438 / 1016 / 670 |
| asked by the crew | night | way to Home safe | 1311 / 1433 / 184 | 1295 / 1417 / 184 | 1263 / 1385 / 184 | 2568 / 2942 / 260 | 2232 / 2508 / 260 | 2136 / 2412 / 260 |
| asked by the crew | night | Directions | 343 / 485 / 252 | 343 / 485 / 252 | 343 / 485 / 252 | 657 / 989 / 420 | 549 / 791 / 420 | 549 / 791 / 420 |
| asked by the crew | night | Ride | 343 / 485 / 252 | 343 / 485 / 252 | 343 / 485 / 252 | 657 / 989 / 420 | 549 / 791 / 420 | 549 / 791 / 420 |
| asked by the crew | night | Call | 343 / 485 / 252 | 343 / 485 / 252 | 343 / 485 / 252 | 657 / 989 / 420 | 549 / 791 / 420 | 549 / 791 / 420 |
| asked by the crew | night | rides, "Going home" | 771 / 873 / 370 | 771 / 873 / 370 | 755 / 857 / 370 | 1439 / 1783 / 664 | 1259 / 1513 / 664 | 1195 / 1449 / 664 |
| asked by the crew | night | "Share my trip" | 863 / 971 / 468 | 863 / 971 / 468 | 847 / 955 / 468 | 1627 / 1977 / 858 | 1415 / 1675 / 826 | 1351 / 1611 / 826 |
| asked by the crew | night | trip to the contact | 969 / 1077 / 574 | 953 / 1061 / 558 | 937 / 1045 / 558 | 1895 / 2245 / 1126 | 1619 / 1879 / 1030 | 1555 / 1815 / 1030 |
| asked by the crew | Home safe | 999 | 844 / 104 / 104 | 806 / 104 / 104 | 790 / 104 / 104 | 1745 / 190 / 190 | 1486 / 154 / 154 | 1454 / 154 / 154 |
| asked by the crew | Home safe | 112 | 844 / 104 / 104 | 806 / 104 / 104 | 790 / 104 / 104 | 1745 / 250 / 250 | 1486 / 154 / 154 | 1454 / 154 / 154 |
| asked by the crew | Home safe | trusted contact | 550 / 678 / 204 | 512 / 640 / 204 | 512 / 640 / 204 | 1198 / 1448 / 368 | 1046 / 1200 / 272 | 1014 / 1168 / 272 |
| asked by the crew | Home safe | message the contact | 576 / 704 / 230 | 538 / 666 / 230 | 538 / 666 / 230 | 1278 / 1528 / 448 | 1090 / 1244 / 316 | 1058 / 1212 / 316 |
| asked by the crew | Home safe | rides | 706 / 850 / 360 | 668 / 812 / 360 | 668 / 812 / 360 | 1489 / 1753 / 657 | 1266 / 1434 / 490 | 1234 / 1402 / 490 |
| asked by the crew | Home safe, none saved | 999 | 998 / 104 / 104 | 944 / 104 / 104 | 928 / 104 / 104 | 1954 / 190 / 190 | 1734 / 154 / 154 | 1702 / 154 / 154 |
| asked by the crew | Home safe, none saved | trusted contact (form) | 550 / 678 / 204 | 512 / 640 / 204 | 512 / 640 / 204 | 1198 / 1448 / 368 | 1046 / 1200 / 272 | 1014 / 1168 / 272 |
| asked by the crew | Home safe, none saved | rides | 860 / 998 / 440 | 806 / 944 / 424 | 806 / 944 / 424 | 1698 / 1962 / 798 | 1514 / 1682 / 670 | 1482 / 1650 / 670 |
| called off | night | way to Home safe | 703 / - / 64 | 671 / - / 64 | 671 / - / 64 | 1448 / - / 96 | 1216 / - / 96 | 1138 / - / 96 |
| called off | Home safe | 999 | 572 / 104 / 104 | 556 / 104 / 104 | 540 / 104 / 104 | 1191 / 190 / 190 | 1020 / 154 / 154 | 988 / 154 / 154 |
| called off | Home safe | 112 | 572 / 104 / 104 | 556 / 104 / 104 | 540 / 104 / 104 | 1191 / 250 / 250 | 1020 / 154 / 154 | 988 / 154 / 154 |
| called off | Home safe | trusted contact | 278 / 406 / 204 | 262 / 390 / 204 | 262 / 390 / 204 | 644 / 894 / 368 | 580 / 734 / 272 | 548 / 702 / 272 |
| called off | Home safe | message the contact | 304 / 432 / 230 | 288 / 416 / 230 | 288 / 416 / 230 | 724 / 974 / 448 | 624 / 778 / 316 | 592 / 746 / 316 |
| called off | Home safe | rides | 434 / 578 / 360 | 418 / 562 / 360 | 418 / 562 / 360 | 935 / 1199 / 657 | 800 / 968 / 490 | 768 / 936 / 490 |
| called off | Home safe, none saved | 999 | 726 / 104 / 104 | 694 / 104 / 104 | 678 / 104 / 104 | 1400 / 190 / 190 | 1268 / 154 / 154 | 1236 / 154 / 154 |
| called off | Home safe, none saved | trusted contact (form) | 278 / 406 / 204 | 262 / 390 / 204 | 262 / 390 / 204 | 644 / 894 / 368 | 580 / 734 / 272 | 548 / 702 / 272 |
| called off | Home safe, none saved | rides | 588 / 726 / 440 | 556 / 694 / 424 | 556 / 694 / 424 | 1144 / 1408 / 798 | 1048 / 1216 / 670 | 1016 / 1184 / 670 |
| the morning after | night | way to Home safe | 1235 / 1251 / 595 | 1203 / 1219 / 579 | 1203 / 1219 / 579 | 2336 / 2432 / 1153 | 2064 / 2188 / 1013 | 1984 / 2108 / 965 |
| the morning after | night | Directions | 515 / 515 / 515 | 499 / 499 / 499 | 499 / 499 / 499 | 965 / 965 / 965 | 825 / 825 / 825 | 777 / 777 / 777 |
| the morning after | night | Ride | 515 / 515 / 515 | 499 / 499 / 499 | 499 / 499 / 499 | 965 / 965 / 965 | 825 / 825 / 825 | 777 / 777 / 777 |
| the morning after | night | Call | 515 / 515 / 515 | 499 / 499 / 499 | 499 / 499 / 499 | 965 / 965 / 965 | 825 / 825 / 825 | 777 / 777 / 777 |
| the morning after | Home safe | 999 | 572 / 104 / 104 | 556 / 104 / 104 | 540 / 104 / 104 | 1191 / 190 / 190 | 1020 / 154 / 154 | 988 / 154 / 154 |
| the morning after | Home safe | 112 | 572 / 104 / 104 | 556 / 104 / 104 | 540 / 104 / 104 | 1191 / 250 / 250 | 1020 / 154 / 154 | 988 / 154 / 154 |
| the morning after | Home safe | trusted contact | 278 / 592 / 204 | 262 / 576 / 204 | 262 / 576 / 204 | 644 / 1296 / 368 | 580 / 1136 / 272 | 548 / 1060 / 272 |
| the morning after | Home safe | message the contact | 304 / 618 / 230 | 288 / 602 / 230 | 288 / 602 / 230 | 724 / 1376 / 448 | 624 / 1180 / 316 | 592 / 1104 / 316 |
| the morning after | Home safe | rides | 434 / 764 / 360 | 418 / 748 / 360 | 418 / 748 / 360 | 935 / 1601 / 657 | 800 / 1370 / 490 | 768 / 1294 / 490 |
| the morning after | Home safe, none saved | 999 | 726 / 104 / 104 | 694 / 104 / 104 | 678 / 104 / 104 | 1400 / 190 / 190 | 1268 / 154 / 154 | 1236 / 154 / 154 |
| the morning after | Home safe, none saved | trusted contact (form) | 278 / 592 / 204 | 262 / 576 / 204 | 262 / 576 / 204 | 644 / 1296 / 368 | 580 / 1136 / 272 | 548 / 1060 / 272 |
| the morning after | Home safe, none saved | rides | 588 / 912 / 440 | 556 / 880 / 424 | 556 / 880 / 424 | 1144 / 1810 / 798 | 1048 / 1618 / 670 | 1016 / 1542 / 670 |
| slow, copy | night | way to Home safe | - / - / 184 | - / - / 184 | - / - / 184 | - / - / 216 | - / - / 216 | - / - / 216 |
| slow, copy | night | Directions | - / - / 252 | - / - / 252 | - / - / 252 | - / - / 376 | - / - / 376 | - / - / 376 |
| slow, copy | night | Ride | - / - / 252 | - / - / 252 | - / - / 252 | - / - / 376 | - / - / 376 | - / - / 376 |
| slow, copy | night | Call | - / - / 252 | - / - / 252 | - / - / 252 | - / - / 376 | - / - / 376 | - / - / 376 |
| slow, copy | night | rides, "Going home" | - / - / 370 | - / - / 370 | - / - / 370 | - / - / 620 | - / - / 620 | - / - / 620 |
| slow, copy | night | "Share my trip" | - / - / 468 | - / - / 468 | - / - / 468 | - / - / 814 | - / - / 782 | - / - / 782 |
| slow, copy | night | trip to the contact | - / - / 574 | - / - / 558 | - / - / 558 | - / - / 1082 | - / - / 986 | - / - / 986 |
| slow, copy | Home safe | 999 | 510 / 104 / 104 | 510 / 104 / 104 | 510 / 104 / 104 | 564 / 190 / 190 | 528 / 154 / 154 | 528 / 154 / 154 |
| slow, copy | Home safe | 112 | 510 / 104 / 104 | 510 / 104 / 104 | 510 / 104 / 104 | 564 / 250 / 250 | 528 / 154 / 154 | 528 / 154 / 154 |
| slow, copy | Home safe | trusted contact | - / - / 204 | - / - / 204 | - / - / 204 | - / - / 368 | - / - / 272 | - / - / 272 |
| slow, copy | Home safe | message the contact | - / - / 230 | - / - / 230 | - / - / 230 | - / - / 448 | - / - / 316 | - / - / 316 |
| slow, copy | Home safe | rides | - / - / 360 | - / - / 360 | - / - / 360 | - / - / 657 | - / - / 490 | - / - / 490 |
| slow, copy | Home safe, none saved | 999 | 510 / 104 / 104 | 510 / 104 / 104 | 510 / 104 / 104 | 564 / 190 / 190 | 528 / 154 / 154 | 528 / 154 / 154 |
| slow, copy | Home safe, none saved | trusted contact (form) | - / - / 204 | - / - / 204 | - / - / 204 | - / - / 368 | - / - / 272 | - / - / 272 |
| slow, copy | Home safe, none saved | rides | - / - / 440 | - / - / 424 | - / - / 424 | - / - / 798 | - / - / 670 | - / - / 670 |
| failed, copy | night | way to Home safe | 1293 / 1377 / 184 | 1277 / 1361 / 184 | 1243 / 1345 / 184 | 2580 / 2762 / 216 | 2208 / 2328~2332 / 216 | 2144~2187 / 2264 / 216 |
| failed, copy | night | Directions | 433 / 485 / 252 | 433 / 485 / 252 | 415 / 485 / 252 | 909 / 945 / 376 | 765 / 747~751 / 376 | 765~773 / 747 / 376 |
| failed, copy | night | Ride | 433 / 485 / 252 | 433 / 485 / 252 | 415 / 485 / 252 | 909 / 945 / 376 | 765 / 747~751 / 376 | 765~773 / 747 / 376 |
| failed, copy | night | Call | 433 / 485 / 252 | 433 / 485 / 252 | 415 / 485 / 252 | 909 / 945 / 376 | 765 / 747~751 / 376 | 765~773 / 747 / 376 |
| failed, copy | night | rides, "Going home" | 753 / 817 / 370 | 753 / 817 / 370 | 735 / 817 / 370 | 1451 / 1603 / 620 | 1235 / 1333~1337 / 620 | 1203~1211 / 1301 / 620 |
| failed, copy | night | "Share my trip" | 845 / 915 / 468 | 845 / 915 / 468 | 827 / 915 / 468 | 1639 / 1797 / 814 | 1391 / 1495~1499 / 782 | 1359~1367 / 1463 / 782 |
| failed, copy | night | trip to the contact | 951 / 1021 / 574 | 935 / 1005 / 558 | 917 / 1005 / 558 | 1907 / 2065 / 1082 | 1595 / 1699~1703 / 986 | 1563 / 1667 / 986 |
| failed, copy | Home safe | 999 | 912 / 104 / 104 | 896 / 104 / 104 | 862 / 104 / 104 | 1909 / 190 / 190 | 1702 / 154 / 154 | 1626 / 154 / 154 |
| failed, copy | Home safe | 112 | 912 / 104 / 104 | 896 / 104 / 104 | 862 / 104 / 104 | 1909 / 250 / 250 | 1702 / 154 / 154 | 1626 / 154 / 154 |
| failed, copy | Home safe | trusted contact | 618 / 656 / 204 | 602 / 640 / 204 | 584 / 640 / 204 | 1362 / 1360 / 368 | 1262 / 1200 / 272 | 1186 / 1124 / 272 |
| failed, copy | Home safe | message the contact | 644 / 682 / 230 | 628 / 666 / 230 | 610 / 666 / 230 | 1442 / 1440 / 448 | 1306 / 1244 / 316 | 1230 / 1168 / 316 |
| failed, copy | Home safe | rides | 774 / 828 / 360 | 758 / 812 / 360 | 740 / 812 / 360 | 1653 / 1665 / 657 | 1482 / 1434 / 490 | 1406 / 1358 / 490 |
| failed, copy | Home safe, none saved | 999 | 1066 / 104 / 104 | 1034 / 104 / 104 | 1000 / 104 / 104 | 2118 / 190 / 190 | 1950 / 154 / 154 | 1874 / 154 / 154 |
| failed, copy | Home safe, none saved | trusted contact (form) | 618 / 656 / 204 | 602 / 640 / 204 | 584 / 640 / 204 | 1362 / 1360 / 368 | 1262 / 1200 / 272 | 1186 / 1124 / 272 |
| failed, copy | Home safe, none saved | rides | 928 / 976 / 440 | 896 / 944 / 424 | 878 / 944 / 424 | 1862 / 1874 / 798 | 1730 / 1682 / 670 | 1654 / 1606 / 670 |
| no connection, copy | night | way to Home safe | 1361 / 1445 / 252 | 1315 / 1417 / 240 | 1299 / 1401 / 240 | 2720~2723 / 2938 / 392 | 2312 / 2468 / 356 | 2212 / 2368 / 320 |
| no connection, copy | night | Directions | 501 / 553 / 320 | 471 / 541 / 308 | 471 / 541 / 308 | 1049~1052 / 1121 / 552 | 869 / 887 / 516 | 833 / 851 / 480 |
| no connection, copy | night | Ride | 501 / 553 / 320 | 471 / 541 / 308 | 471 / 541 / 308 | 1049~1052 / 1121 / 552 | 869 / 887 / 516 | 833 / 851 / 480 |
| no connection, copy | night | Call | 501 / 553 / 320 | 471 / 541 / 308 | 471 / 541 / 308 | 1049~1052 / 1121 / 552 | 869 / 887 / 516 | 833 / 851 / 480 |
| no connection, copy | night | rides, "Going home" | 821 / 885 / 438 | 791 / 873 / 426 | 791 / 873 / 426 | 1591~1594 / 1779 / 796 | 1339 / 1473 / 760 | 1271 / 1405 / 724 |
| no connection, copy | night | "Share my trip" | 913 / 983 / 536 | 883 / 971 / 524 | 883 / 971 / 524 | 1779~1782 / 1973 / 990 | 1495 / 1635 / 922 | 1427 / 1567 / 886 |
| no connection, copy | night | trip to the contact | 1019 / 1089 / 642 | 973 / 1061 / 614 | 973 / 1061 / 614 | 2047~2050 / 2241 / 1258 | 1699 / 1839 / 1126 | 1631 / 1771 / 1090 |
| no connection, copy | Home safe | 999 | 980 / 172 / 172 | 934 / 160 / 160 | 918 / 160 / 160 | 2049 / 366 / 366 | 1806 / 294 / 294 | 1694 / 258 / 258 |
| no connection, copy | Home safe | 112 | 980 / 172 / 172 | 934 / 160 / 160 | 918 / 160 / 160 | 2049 / 426 / 426 | 1806 / 294 / 294 | 1694 / 258 / 258 |
| no connection, copy | Home safe | trusted contact | 686 / 724 / 272 | 640 / 696 / 260 | 640 / 696 / 260 | 1502 / 1536 / 544 | 1366~1374 / 1340 / 412 | 1254 / 1228 / 376 |
| no connection, copy | Home safe | message the contact | 712 / 750 / 298 | 666 / 722 / 286 | 666 / 722 / 286 | 1582 / 1616 / 624 | 1410~1418 / 1384 / 456 | 1298 / 1272 / 420 |
| no connection, copy | Home safe | rides | 842 / 896 / 428 | 796 / 868 / 416 | 796 / 868 / 416 | 1793 / 1841 / 833 | 1586~1594 / 1574 / 630 | 1474 / 1462 / 594 |
| no connection, copy | Home safe, none saved | 999 | 1134 / 172 / 172 | 1072 / 160 / 160 | 1056 / 160 / 160 | 2258 / 366 / 366 | 2054 / 294 / 294 | 1942 / 258 / 258 |
| no connection, copy | Home safe, none saved | trusted contact (form) | 686 / 724 / 272 | 640 / 696 / 260 | 640 / 696 / 260 | 1502 / 1536 / 544 | 1366 / 1340 / 412 | 1254 / 1228 / 376 |
| no connection, copy | Home safe, none saved | rides | 996 / 1044 / 508 | 934 / 1000 / 480 | 934 / 1000 / 480 | 2002 / 2050 / 974 | 1834 / 1822 / 810 | 1722 / 1710 / 774 |
| slow, no copy | night | way to Home safe | - / - / 184 | - / - / 184 | - / - / 184 | - / - / 216 | - / - / 216 | - / - / 216 |
| slow, no copy | Home safe | 999 | 510 / 104 / 104 | 510 / 104 / 104 | 510 / 104 / 104 | 564 / 190 / 190 | - / 154 / 154 | 528 / 154 / 154 |
| slow, no copy | Home safe | 112 | 510 / 104 / 104 | 510 / 104 / 104 | 510 / 104 / 104 | 564 / 250 / 250 | - / 154 / 154 | 528 / 154 / 154 |
| slow, no copy | Home safe | trusted contact | - / - / 204 | - / - / 204 | - / - / 204 | - / - / 368 | - / - / 272 | - / - / 272 |
| slow, no copy | Home safe | message the contact | - / - / 230 | - / - / 230 | - / - / 230 | - / - / 448 | - / - / 316 | - / - / 316 |
| slow, no copy | Home safe | rides | - / - / 360 | - / - / 360 | - / - / 360 | - / - / 622 | - / - / 490 | - / - / 490 |
| slow, no copy | Home safe, none saved | 999 | 510 / 104 / 104 | 510 / 104 / 104 | 510 / 104 / 104 | 564 / 190 / 190 | 528 / 154 / 154 | 528 / 154 / 154 |
| slow, no copy | Home safe, none saved | trusted contact (form) | - / - / 204 | - / - / 204 | - / - / 204 | - / - / 368 | - / - / 272 | - / - / 272 |
| slow, no copy | Home safe, none saved | rides | - / - / 440 | - / - / 424 | - / - / 424 | - / - / 798 | - / - / 670 | - / - / 670 |
| failed, no copy | night | way to Home safe | - / - / 184 | - / - / 184 | - / - / 184 | - / - / 300 | - / - / 244 | - / - / 244 |
| failed, no copy | Home safe | 999 | 372 / 104 / 104 | 372 / 104 / 104 | 372 / 104 / 104 | - / 190 / 190 | 528~550 / 154 / 154 | 528 / 154 / 154 |
| failed, no copy | Home safe | 112 | 372 / 104 / 104 | 372 / 104 / 104 | 372 / 104 / 104 | - / 250 / 250 | 528~550 / 154 / 154 | 528 / 154 / 154 |
| failed, no copy | Home safe | trusted contact | - / - / 204 | - / - / 204 | - / - / 204 | - / - / 368 | - / - / 272 | - / - / 272 |
| failed, no copy | Home safe | message the contact | - / - / 230 | - / - / 230 | - / - / 230 | - / - / 448 | - / - / 316 | - / - / 316 |
| failed, no copy | Home safe | rides | - / - / 360 | - / - / 360 | - / - / 360 | - / - / 622 | - / - / 490 | - / - / 490 |
| failed, no copy | Home safe, none saved | 999 | 372 / 104 / 104 | 372 / 104 / 104 | 372 / 104 / 104 | 564~630 / 190 / 190 | - / 154 / 154 | 528~550 / 154 / 154 |
| failed, no copy | Home safe, none saved | trusted contact (form) | - / - / 204 | - / - / 204 | - / - / 204 | - / - / 368 | - / - / 272 | - / - / 272 |
| failed, no copy | Home safe, none saved | rides | - / - / 440 | - / - / 424 | - / - / 424 | - / - / 798 | - / - / 670 | - / - / 670 |
| no connection, no copy | night | way to Home safe | - / - / 252 | - / - / 240 | - / - / 240 | - / - / 528 | - / - / 532 | - / - / 464 |
| no connection, no copy | Home safe | 999 | 290 / 172 / 172 | 260 / 160 / 160 | 260 / 160 / 160 | 740 / 366 / 366 | - / 294 / 294 | 452 / 258 / 258 |
| no connection, no copy | Home safe | 112 | 290 / 172 / 172 | 260 / 160 / 160 | 260 / 160 / 160 | 740 / 426 / 426 | - / 294 / 294 | 452 / 258 / 258 |
| no connection, no copy | Home safe | trusted contact | - / - / 272 | - / - / 260 | - / - / 260 | - / - / 544 | - / - / 412 | - / - / 376 |
| no connection, no copy | Home safe | message the contact | - / - / 298 | - / - / 286 | - / - / 286 | - / - / 624 | - / - / 456 | - / - / 420 |
| no connection, no copy | Home safe | rides | - / - / 428 | - / - / 416 | - / - / 416 | - / - / 798 | - / - / 630 | - / - / 594 |
| no connection, no copy | Home safe, none saved | 999 | 290 / 172 / 172 | 260 / 160 / 160 | 260 / 160 / 160 | 668 / 366 / 366 | 668 / 294 / 294 | 448~452 / 258 / 258 |
| no connection, no copy | Home safe, none saved | trusted contact (form) | - / - / 272 | - / - / 260 | - / - / 260 | - / - / 544 | - / - / 412 | - / - / 376 |
| no connection, no copy | Home safe, none saved | rides | - / - / 508 | - / - / 480 | - / - / 480 | - / - / 974 | - / - / 810 | - / - / 774 |

The order and presence of all of these is held without a browser in `waysToHelp.test.tsx`.

While each answer (plan, place, booking, the crew's part) came 2.5 seconds late, at 320 and 393 after the planned end, no way to help moved, and the place of the first ride took a tap for that ride only, or for nothing.

## Done when

- 1 to 6 done: yes.
- The table holds: yes, see above.
- Counts are here: yes.
- Pushed, and no test runs: yes.

## Known limits

- **"I'm home" on Home safe stands lower than on main**, because the numbers, the contact and the rides come first: 507 to 671 with normal letters, where main has 179 to 337. With normal letters it is in the first view at 852 high. The night page has "I'm home safe" at the top.
- On Home safe the contact stands before the rides. The other way round the contact would be lower than on main.
- "Share" on the night page is a round button with a sign and no word. Its spoken name is "Share my plan".
- Letters were doubled in the browser. A real phone and its own large letters were not tried. The server was made up.
- With double letters and no copy, the way to Home safe moves down 20 to 56 points when the answer comes. It takes no tap for a moment then.

## What is left

The rows pxU2-fix2 #1 to #5 and pxU2-fix1 #2 to #4 in `docs/OPEN-ITEMS.md`.
