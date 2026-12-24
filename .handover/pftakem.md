# pftakem: Takes feed open minors (pb7)

Status: finished

Model and effort: sonnet, medium (as the brief set).
Branch: `claude/pftakem-hjidu4`.
Start: `origin/oracle/stack-1224m-land` at `738877d76`. When work began `origin/main` did not yet hold the account fix
(`00911872e`), so the branch started from the stack the brief names. `origin/main` has since landed at `738877d76`, so
the branch now sits directly on main.

## What changed, item by item

1. **More Takes dropped back to the first page (phone).** Coming back to the screen now reads the feed again from the top,
   as far as it had been read (`readSeenAgain` in `takes/Feed.tsx`, at most 20 extra reads). Commit `98c5fc163`.
2. **A reaction undone on screen while more loaded (phone and web).** Older Takes are now added under what is on screen
   then, not under what was there when they were asked for. Commit `a8fb346a0`.
3. **A second reaction dropped with no sign (web).** The card says: "That tap didn't count: your last reaction was still
   sending." It clears on the next tap that counts, or a tab change. Commit `cb7179280`.
4. **Focus lost after Undo and after deleting (web).** After Undo, focus goes to the form's question. After a delete, it
   goes to the next Take's "..." button, else the one before, else the chosen tab. Commit `86233f992`.
5. **Menu did not close on Escape (web).** It now does, and focus goes back to the "..." button. It stays open while a
   delete is being sent, so a failure can be read. Commit `e4121a567`.
6. **Error off screen after a failed delete (phone).** The sheet that asked stays open and says it there. It cannot be
   closed while the delete is being sent. Commit `c16a0fb7b`.

## Skipped or not mine

- **Small reaction chips: skipped, the tap area is already 44 on both.** Web: the small chip is drawn 30px tall with a
  44px tap area (`packages/ui-web/src/v2/v2.css` lines 502, 507 and 509). Phone: the chip is drawn 36 tall with a
  `TAP` minimum height (`apps/mobile/src/features/me/kit.tsx`, `Chip`). If Nilay wants web chips that look bigger,
  drop `size="sm"` on the reaction chips in `takes/_components/TakesFeed.tsx`.
- **The other account's feed:** fixed apart (`00911872e`). Not touched.
- **"Agree / Want to go / Useful":** left for Nilay.
- Other open minors under the same STATUS.md heading that the brief did not list (old error lines on the phone, the web
  Undo error words, the two loose phone checks): not touched.

## Tests run

Each item's test failed before its fix, except two extra guards that already passed: the phone "screen comes back while
the next page is on its way", and the web "Escape while the delete is on its way".
New files: `apps/mobile/src/features/takes/__tests__/feedPages.test.tsx` and
`apps/web/app/(consumer)/takes/_tests/feed-live.test.tsx`.

Web, `npx vitest run "app/(consumer)/takes/"`:

     Test Files  7 passed (7)
          Tests  110 passed (110)

Phone, `npx vitest run src/features/takes src/features/seen/__tests__/seen src/features/me/__tests__/reskin`:

     Test Files  9 passed (9)
          Tests  134 passed (134)

Also clean: `tsc --noEmit` for web and phone, and eslint on the two Takes folders. The full suite was not run (brief).
Nothing was looked at in a real browser or on a phone.

## Done when

- Each item has its test on the side it was seen: yes for items 1 to 6. Chips: skipped, shown by the lines above.
- After an account change nothing of the old account is shown: not this session's item (ADDED 24 Dec 09:24). The existing
  `takes/__tests__/oneAccount.test.tsx` still passes with these changes.

## Known limits

- Coming back to a long feed now asks for several pages instead of one. If any of them fails, the list shows the load
  error with "Try again", as a failed first page already did.
- Switching to another tab and back still starts at the first page, as before. Only the return to the screen was listed.
- The web chips' look and the new web line have not been seen on a screen.

## Shared files

None changed: only the Takes folders on phone and web. No package, lockfile or migration changes. STATUS.md not edited.

## STATUS.md line (for the merge session)

pftakem (24 Dec): Takes pb7 minors closed. Phone: older pages stay on return to the screen; a failed delete is said in
its sheet. Web: focus kept after Undo and delete; Escape closes the menu; an ignored second reaction is said on the
card. Both: a reaction given while older Takes load stays. Small chips left as they are (tap area already 44).
