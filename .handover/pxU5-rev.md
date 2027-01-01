# pxU5-rev: check of the Ask page, sign-in and the first visit, round 1 of 2

Status: finished
Model: opus, effort: high

Reviewed `oracle/pxU5-join` at 5797a2fa5 against main (14a90f3ab). Report: `.review/pxU5-r1.md`.

**Result: 0 blockers, 2 majors, 5 minors. May it land: no, not before major 1 is mended (one line and one test).**

- Major 1, new: an Ask card on the web puts our listing's check date beside the venue's website or the ticket page, which the server gives without a date.
- Major 2, on main too: a new sign-in code that is refused is not said on the web.
- The join keeps a person's last word, with the words of both.

## What changed

Only `.review/pxU5-r1.md` and this file. No product code.

## Tests run

- apps/web, whole app, two parts: `Tests 1661 passed (1661)` and `Tests 1 failed | 1921 passed (1922)`. The one red is known and red on main too (a date whose year has turned).
- apps/mobile, whole app, four parts: `Tests 751 passed (751)`, `Tests 789 passed (789)`, `Tests 1123 passed (1123)`, `Tests 868 passed | 2 skipped (870)`.
- Size check: `First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 295.0 KB.`
- New tests without their change: web `Tests 41 failed | 194 passed (235)`, phone `Tests 17 failed | 163 passed (180)`.
- Small fixes tried in a copy and taken out again: majors 1 and 2 (part) `Tests 105 passed (105)`, minor 2 `Tests 15 passed (15)`.
- Browser walks of the running builds, this branch and main.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The servers that this session started are stopped.

## Known limits

- Phone pages were seen in the app's web build, not on a phone. Large letters were put in by hand.
- The server was a stand-in with made-up answers.
- More under "Not checked" in the report.
- In this session's own throw-away container `/dev/null` was replaced by mistake and put back at once. Nothing in the repository was touched.

## What is left

- Mend major 1, take major 2 along, then round 2.
- Put the rows from the report into `docs/OPEN-ITEMS.md`.
