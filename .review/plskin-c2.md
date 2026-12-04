Check: 2
Fixed: 4
Still open: 0
Tests: pass

Checked: fixr2's diff only, `git diff 6b38c7a9 ca7c4a72` (merged as daa81e03 on `oracle/plskin`). Read
`.review/plskin-r2.md` and `.handover/plskin-fixr2.md`. Prototype shots compared: `me-light.png`, `welcome-light.png`.
Revert check: for each major I put the pre-fix source files from 6b38c7a9 back (tests left as fixr2 wrote them), ran
the tests, then restored the files. Nothing from that was committed.

1. [minor] apps/mobile/src/features/me/Profile.tsx:59 Your Takes, Saved places and Lists now open as a view kept in
   Me's own state, not as a route. The "Back to Me" button works, but Android's back gesture leaves Me instead of
   going back to the grouped list, and the view stays open after you switch tabs and return. Fix: give them routes
   (for example `/me/takes`, `/me/saved`, `/me/lists`) or handle the back gesture.
2. [minor] apps/mobile/src/features/onboarding/__tests__/screens.test.tsx:77 "First open draws one logo" does not
   catch the old mark on its own: with the pre-fix FirstOpen.tsx back, it still passes, because the old `Mark` was
   drawn with `label={null}` (hidden from the accessibility tree, so it is not counted as an image). The undo is
   still caught, by `me/__tests__/reskin.test.tsx` "imports no old kit component" (`me/kit.tsx` would need the old
   package again). Fix: in the test, also assert no element whose test ID or svg is the old mark, or count `svg`s.
3. [minor] apps/mobile/src/features/me/__tests__/reskin.test.tsx:51 The Me snapshot used to include your Takes list
   (the first tab). Now no light/dark snapshot or 44-point check covers the Your Takes, Saved places or Lists views.
   The kit's `IconButton` floors at 44 points, so there is no tap-size fault today; only the cover is gone. Fix: add
   the three views to the snapshot and tap-size lists.
4. [minor] apps/mobile/src/shell/__tests__/reskin.test.tsx:304 The Trending alignment test reads the source text
   (no padding on the `<TrendingNow` line; a `-switch` line has `paddingHorizontal`). It fails if the old wrappers
   come back (checked), but it does not measure layout, so a wrapper on another line would pass. Fix: render Today
   and check the Trending header's left edge equals the next shelf's.
5. [low] apps/mobile/src/features/me/Profile.tsx:47 Signed-out Me still uses the smaller `title-1` "Me", while
   signed-in Me uses the large title. Fix: use `large-title` in both.
6. [low] apps/mobile/src/features/me/Profile.tsx:112 The "About me" group's header and its first row both say
   "About me". Fix: title the group "About" or rename the row "Bio".

## The four round-2 majors

- Major 1 (Welcome and First open logos): FIXED. Welcome draws only the Plansy wordmark on a dark brand panel, with
  the prototype's "Everyone's in." words; phone, "Just look around first", Apple and Google are all kept. First open
  draws only the Plansy wordmark. Shown by `shell/__tests__/plansy-build.test.tsx` "no screen text ... still says
  Tonightly", `onboarding/__tests__/screens.test.tsx` "Welcome draws the Plansy wordmark ... keeps its routes" and
  `me/__tests__/reskin.test.tsx` "imports no old kit component": all three fail with the pre-fix files back. Weakness
  in the First open test: finding 2. Known limit weighed: no Welcome photo (needs art); not enough to keep it open.
- Major 2 (Me layout): FIXED. Large "Me" title, profile card (name, handle, persona, joined, Followers, Following,
  Plans), grouped rows (Seen, Your Takes; Saved and crews: Saved places, Lists, Crews; About me with Edit profile),
  no tabs. Everything the old tabs reached is still reachable, with a way back: Takes, saved places, lists with "Move
  to a list" and "Remove from saved", crews, Seen, followers, following, plans, edit profile, settings and the
  signed-out state. Shown by `me/__tests__/screens.test.tsx` (three new Me tests and the updated Spots test; three
  fail with the pre-fix Profile.tsx) and the Me snapshot in `me/__tests__/reskin.test.tsx` (fails with the pre-fix
  file). Known limits weighed (no Stamps, badges, area line, Takes count, row counts, plain row icons): the layout
  the prototype shows is there; these are content gaps waiting for data, not a major. See findings 1, 3, 5, 6.
- Major 3 (Trending): FIXED. TrendingNow imports `Segmented`, `Text` and `space` from `@/src/shell/ui`; the wrappers
  on Today and Explore are gone; only the switch and the compact "none" line are padded, the header, rows and error
  bring their own gutter. Shown by `shell/__tests__/reskin.test.tsx` "imports no old kit component" and the new
  "Trending sits one gutter in" test: both fail with the pre-fix files back. See finding 4.
- Major 4 (Did you go?, Find friends, Invite): FIXED. All three use `../me/kit` and `space` tokens. Shown by
  `me/__tests__/reskin.test.tsx` "writes no spacing of its own" and "imports no old kit component", and the new
  `seen/__tests__/kitSnapshots.test.tsx` light/dark snapshots: all five fail with the pre-fix files back.

## Pins and snapshots

- `me/kit.tsx` no longer re-exports the old `Mark` and `Wordmark`. The pin in `me/__tests__/reskin.test.tsx` was
  changed from "only kit.tsx may import the old package, and only Mark and Wordmark" to "no file in these folders
  imports the old package", now including kit.tsx. That is stricter, not looser (`kit.tsx` imports only types from
  `@tonightly/ui-native/v2`, which the pattern does not match). No assertion was loosened.
- Snapshot changes are only the intended ones: Welcome (light, dark) swaps the two "Tonightly" images for the Plansy
  wordmark on a dark panel and changes the two lines of words; Me (light, dark) moves to the title, card and grouped
  rows; the six new seen snapshots are new. First open's snapshot did not change (the old mark was hidden from it).

## New blockers or majors from fixr2's diff

None found.

## Tests run

- `timeout 900 pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `timeout 900 pnpm -r --filter @tonightly/analytics --filter @tonightly/geo --filter @tonightly/huddle-engine
  --filter @tonightly/fixtures build`: exit 0.
- typecheck: pass (`tsc --noEmit && tsc -p tsconfig.node.json`, exit 0).
- lint: pass (`eslint .`, no errors).
- vitest on the seven named files: `Test Files  7 passed (7)`, `Tests  156 passed (156)`.
- Revert checks (pre-fix source, fixr2's tests): major 1, `Tests  3 failed | 73 passed (76)`; majors 2 to 4,
  11 failed, 85 passed. Source restored afterwards; `git status` clean.
- Not run: the full suite, any phone, simulator or browser check.
