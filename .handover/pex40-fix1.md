Status: stopped early (Mac shutting down), fix written, check not done
What I did: fixed both majors of `.review/pex40-r1.md` (on `origin/oracle/pex40`) and minors 4 and 12.
- Major 1: the reason filter now fails closed. The code decides what is personal (`PUBLIC_REASON_CODES`, `isPersonalReason` in `model.ts`, both kits, same file); no code or an unknown code counts as personal; `shared` left out counts as shared and `personalised` left out counts as off.
- Major 2: `.tn-chips-scroll` in `kit.css` keeps room for the chips' tap padding (padding and a matching negative margin).
- Minor 4: `safeHref()` keeps only http and https links; native catches the `openURL` error.
- Minor 12: the why sheet draws the personalisation switch only with a listener and `shared={false}`.
Tests run: `tsc --noEmit` clean in ui-web and ui-native; `vitest run test/explore.test.tsx` 74 passed in each kit.
Not done: the real tap height was not measured in a browser (the review asks for it); the full kit test runs and lint were not run; minors 3, 5 to 11, 13 to 15 are open; no check round (`.review/pex40-c1.md`) yet.
Next: run lint and the two kits' full tests, measure a kind chip at 390 wide (must be 44), one check by a different reviewer, then hand to the merge seat.
