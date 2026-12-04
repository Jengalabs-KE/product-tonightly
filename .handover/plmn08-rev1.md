# plmn08-rev1 hand-over

Status: finished

Model: opus, effort: high. Task plmn08, part rev1, attempt 1. Branch: claude/plmn08-rev1-a1-bbgoje (from the tip of
`oracle/plmn08`, bc49717).

## Result

Report: `.review/plmn08-r1.md`. Round 1. 5 findings: 0 blockers, 0 majors, 4 minors, 1 low. Tests: pass. Verdict:
minors only. Review can end here for this part. The minors and the items left and named below should go into a later
sweep.

## The six fix findings

1. Undo with a newer write on the same key: fixed. Checked in every order. The no-Undo order is wrong, but that was
   already on `main` (report finding 3).
2. Try again clears the failure toast: fixed. A tap on an old toast can clear a newer failure toast (finding 2). The
   toast `key` (4b) is left and named.
3. An undo-window call that fails after the screen has gone: left and named, still true.
4. TintedButton and System rule 3: fixed in part. The 120 ms press timing does not happen on phone or web (finding 1).
5. Store listing "Shared location: Yes": left and named (file off the list), still true. It needs its own part
   before store submission.
6. Night README Home safe bullet: fixed. There is one small wording gap (finding 5, low).

## Tests

All 5 new tests passed. With `main`'s two files put back, all 5 fail, as they should. `optimistic.test.tsx` passed
20/20. `components.test.tsx` and `reskin.test.tsx` passed 58/58 after building the workspace packages. `tsc --noEmit`
in `apps/mobile` gave 0 errors. No database or device tests touch this diff. Exact commands are in the report.

## Files changed

- .review/plmn08-r1.md (new)
- .handover/plmn08-rev1.md (new)

## Blocked on

Nothing.

## Founder said

(nothing in this session)
