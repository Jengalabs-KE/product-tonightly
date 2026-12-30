# pxU2-rev: check of the phone app pages (round 1)

Status: finished

Model and effort: the one the brief sets, no helpers. The name is left out because this repository does not name tools.
Checked: `44be49abd`. Report: `.review/pxU2-r1.md`.

## Founder said

Nothing typed in this session.

## Outcome

No blocker, 8 majors, 14 minors. It may not land yet. Two majors are new with this piece: one on the Home safe page (safety), and one that takes away the way to call or message a place. The other six are on main too.

## What changed

Only two files: this one and the report. No program file.

## Tests run

```
apps/mobile, the whole app, once
 Test Files  208 passed (208)
      Tests  3523 passed | 2 skipped (3525)
packages/ui-native
 Test Files  34 passed (34)
      Tests  1436 passed (1436)
The new tests on the old code (red as they should be)
plan/__tests__/takes     Tests  28 failed | 7 passed (35)
plan/__tests__/look      Tests  7 failed (7)
place/__tests__/book     Tests  28 failed (28)
night/__tests__/screens  Tests  4 failed | 117 passed (121)
```

Types clean in both. Lint clean on the kit and on the four folders of this piece. No size check exists for the app.

Three small fixes were tried in a throw-away copy. With them, one test of 205 in the three files closest to them fails: it asks for the old place of something on the Home safe page.

## Done when

- The report is pushed: yes.
- No test runs any more: yes.
- 1, each fault called closed: walked at 320 and 393, light and dark, letters at twice the size.
- 2, each person in each state: walked as organiser and friend in ten states, as somebody not in the plan, and as somebody not signed in.
- 3, safety first: walked with the clock moved, on slow and broken lines. The public report gives page and severity only.
- 4 and 5, sentences and who sees what: compared with main. Nothing weaker, nobody sees more.
- 6, tests: as above.

## Known limits

- The app's web build, with a made-up server. No real phone.
- An unconfirmed event was checked by its test only.
- The branch has a newer commit, `c5fd53ce2`. It changes the hand-over only.

## Left

- The writer mends 1 and 2 of the report, then round 2.
- The detail of the safety findings is in this session's closing message, for the owner.
- The rows for `docs/OPEN-ITEMS.md` are at the end of the report. They are not put in, because this check changes no other file.
