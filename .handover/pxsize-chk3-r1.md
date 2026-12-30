pxsize-chk3

Status: finished

- Run: pxsize-chk3-r1-a1 (review, report only). Ran as: opus, effort high.
- Read: the last repair of pxsize-fix2 at `3c16b197a`, against `352c11bdd` and `main` (`d9959bbac`).
- Report: `.review/pxsize-r3.md`.

## Result

May it land: **yes**. No blocker, no major, 3 minors.

- All four findings of round 2 are closed.
- Two small faults are new with this repair, both in the swipe view. A held arrow key votes on card after card. After the
  last card, a pitch that comes later takes the keyboard. `main` and `352c11bdd` have neither. Each is mended by one short
  line, and both lines were tried. Best done before landing, or straight after.
- One older test went red once on a busy machine.
- Rows for `docs/OPEN-ITEMS.md` are in the report.

## What changed

Only this file and `.review/pxsize-r3.md`. The code is as it was at `3c16b197a`. The checker's own probe files were
removed, and the join with `main` was undone after measuring.

## Tests run

The whole web app once, in two halves, on `3c16b197a`:

```
 Test Files  2 failed | 116 passed (118)
      Tests  18 failed | 1721 passed (1739)
 Test Files  3 failed | 115 passed (118)
      Tests  10 failed | 1398 passed (1408)
```

All 28 came from starting the run one folder too high (the checker's mistake). Those files again, from `apps/web`:

```
 Test Files  3 passed (3)
      Tests  106 passed (106)
 Test Files  3 passed (3)
      Tests  62 passed (62)
```

Each change taken away: every one turns its tests red (the counts are in the report).

Joined with today's `main`, not committed: `168 passed (168)` in the ten files around the changes; types, lint and page
sizes exit 0, `Budget kept.`, the biggest pages at 297.6 KB of 300.

## Done when

- The report is written: yes. It is committed and not pushed, as the server part of the brief says.
- No test runs any more: yes.

## Known limits

- No browser, as the brief says for the server. So the slow line of finding 1 was not made again: round 2 measured the
  same number on the same path.
- A held key and the later pitch were tried in the test page, not in a real browser.
- At most 2 workers at a time, all through the gate. Two halves ran side by side with one worker each.
- The first call for page sizes and lint was cut off by the 10-minute limit of a call; both were run again to the end.

## What is left

- To decide: mend the two new minors before landing, or land and take the rows over.

## Founder said

Nothing.
