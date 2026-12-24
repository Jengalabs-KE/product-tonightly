# pxlook2-chk

Status: finished
Run as: opus, effort high, as the brief names.

Review of commit 83a021844f66ae0d1a3df31302683eed75641100 against main ec4f8a8b217f2c62dda6511df41451fef6282a85.
Report: `.review/pxlook2-r1.md`. Blockers 0, majors 1, minors 8. Verdict: ready to land.

The major is older than the change: a second chip (`apps/mobile/src/features/me/kit.tsx`) has the same fault and was left. With 2 times text, long choices in the report sheet and the Take form are drawn over each other. It needs its own small repair before the friends' phone build.

## What changed
Two files: the report and this hand-over. No code. `docs/OPEN-ITEMS.md` was not changed; nine rows are ready at the end of the report.

## Tests run
Types and lint: exit 0 in both packages.

@tonightly/ui-native, all tests:

     Test Files  29 passed (29)
          Tests  1377 passed (1377)

@tonightly/mobile, all tests:

     Test Files  173 passed (173)
          Tests  2625 passed | 2 skipped (2627)

The doubtful test's file (features/me screens), ten runs on this commit and ten on main, 20 of 20:

          Tests  64 passed (64)

## Done when
The brief has no "Done when" list, so these are its asks:
- 1, chips at normal, 1.5 and 2 times text: done, read, drawn and measured.
- 2, other places that use the app's Chip: done, 18 files. None counts on 36; one holds room of 44.
- 3, the bottom bar: done, contrast worked out in light and dark.
- 4, the 30 stored pictures and the open-items rows: pictures done, all 30 pairs. Rows read; three cannot be checked from the repository (minor 8).
- 5, the two places left: done, both minor, rows written.
- The whole run on exactly this commit: done, all pass.
- The doubtful test ten times, and on main: done. A chance fault; not seen in 20 runs. The cause is by reading.

## Known limits
- No real phone. Drawn in a browser, and measured with the phone's layout engine using estimated letter widths, so exact widths differ a little on a phone.
- The drawing and measuring scripts were local and are not committed.

## What is left
- The repair of the second chip (major 1).
- The nine rows, to be added to `docs/OPEN-ITEMS.md` by the lander.
