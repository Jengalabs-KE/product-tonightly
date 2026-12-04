# Review: plmn08, round 1

Reviewed: `git diff origin/main...origin/oracle/plmn08` (base 56b566e0, tip bc49717). Builder hand-over:
`.handover/plmn08-fix1.md`. Reviewer: a fresh session (opus, effort high) that did not write this code.

Round: 1
Findings: 5
Blockers: 0
Majors: 0
1. [minor] apps/mobile/src/shell/standIns.tsx:33 The press timing that System rule 3 asks for still does not happen,
   on phone or web. `transitionDuration: MOTION.press` is the number 120. react-native-web 0.21 turns it into
   `transition-duration:120px`, which is not valid CSS, so the browser drops it. The array `transitionProperty` comes
   out as two fallback lines, so only `opacity` would stay. React Native 0.88 has no style transitions, so the phone
   ignores both. I checked this by running react-native-web's own style compiler on the button's style. The fill, the
   label, "no press feedback when disabled" and the 0.85 dim are right. The test only reads the source text, so it
   passes anyway. Fix: on web, pass `transitionDuration: \`${MOTION.press}ms\`` and the string
   `transitionProperty: "transform, opacity"`. On phone, time the press with `Animated` (or wait for the kit `Button`).
   Test the compiled style, not the source text.
2. [minor] apps/mobile/src/shell/optimistic.ts:109-113 Try again clears the toast with `show(null)`, whatever toast is
   showing. A tap on an old failure toast can clear a newer failure toast for another key, so that later failure is
   no longer shown. Reviewer probe: key a fails, key b fails, then a's Try again runs. Result: no toast is shown, and
   b's failure has been dropped. Fix: keep the failure toast's own id and use `clearIf(id)`, as the undo path does,
   and add this case to the test.
3. [minor] apps/mobile/src/shell/optimistic.ts:144-149 This was already on `main` and was not named. If nobody taps
   Undo and a newer write on the same key was sent during the window, the undo write's call goes out last. Reviewer
   probe: start 0, undo write 1, newer write 2 confirmed, then the window closes and sends 1. The screen shows 2; the
   server has 1. No screen calls `useOptimistic` yet, so nobody hits this today. Fix: when a write runs on a key with
   an open undo window, close that window and send it first, then send the newer write after it. Add a test. Or state
   in the header that undo keys take no other write inside the window.
4. [minor] apps/web/src/consumer/lib/optimistic.ts:91,141 The web twin still has both bugs this part fixed on the phone.
   The phone header (`optimistic.ts:27`) still says "same core, same words", which is no longer true. The hand-over
   names this as off the list, but it gives no next part or `STATUS.md` line for it. Fix: give the web twin its own
   follow-up part with these two changes and their tests, and note it in `STATUS.md` next.
5. [low] apps/mobile/src/features/night/README.md:69 The bullet says it is kept "with no connection, or when the call
   can't reach Plansy". The code also keeps and retries on a 5xx, a 429 and a 401 (`data/homeSafeTell.ts:44-54`).
   Fix: say "with no connection, or any answer other than a refusal (server trouble included)".
Tests: pass
Verdict: minors only

## Was round 1 earned?

Yes. The fix brief has a "Done when". The hand-over gives test counts for the new tests (3/3, 2/2) and the existing
`optimistic.test.tsx` (20/20), a typecheck note, a self-check against "Done when", and known limits. It gives count
lines rather than the full output; that is enough for this round. The builder said typecheck could not finish cleanly
because of unbuilt packages. After building them here it gives 0 errors (below).

## The six fix findings, one answer each

1. Undo with a newer write on the same key restores the start value: **fixed** (`optimistic.ts:157-174`). It ends at
   the server's value in every order below. The no-Undo order is finding 3 (already on `main`).
2. Try again does not clear the failure toast: **fixed** (`optimistic.ts:109-113`), with a stale-tap gap (finding 2).
   Part 4b (a `key` on the toast) is **left and named**: no phone screen renders `toastProps` yet.
3. An undo-window call that fails after the screen has gone shows nothing: **left and named** (it needs a shell toast
   host and a flush when the app closes, in files off the list). Still true on `main`.
4. TintedButton breaks System rule 3: **fixed in part**. The fill, the label, no feedback when disabled and the 0.85
   dim are done. The 120 ms timing is not met on phone or web (finding 1).
5. Store listing says "Shared location: Yes" (`docs/store/listing.md:276`, `:314`): **left and named** (file off the
   list). Still true on `main`. "We're here" sends no location (`useNightMarks.ts:2-3`; `nightHere` stores only a
   time). Needs its own part before store submission.
6. Night README Home safe bullet: **fixed**. It matches `homeSafeTell.ts`, `HomeSafe.tsx:176-182`, `Night.tsx:317` and
   `nightHomeSafe` in `apps/api/src/modules/night/routes.ts:45-84` (one chat line, one notification to each other
   member still in the plan, first tap only). One wording gap remains (finding 5).

## Undo with a newer write, every order

Start 0, undo write U = 1, newer write P = 2. I checked each case by hand against the code and ran the main ones.

- Undo, then P succeeds: screen 2, server 2. Right.
- Undo, then P fails: screen 0, server 0. Right.
- P succeeds, then Undo: screen 2, server 2. Right.
- P fails, then Undo: screen 0, server 0. Right. The screen keeps showing 2 until U settles; that wait was already on
  `main`.
- Three writes U, P1, P2, then Undo U:
  - P1 succeeds, P2 fails: 2. Right.
  - P1 fails, P2 succeeds: 3. Right.
  - Both fail: 0. Right.
- An older write first (P0, U, P1), then Undo U: every outcome ends at the server's value. Right.
- Undo the newer of two undo writes, or undo both in either order: right. The wrapped `revert` is read when it runs.
- Two keys: their chains stay separate. Right.
- No Undo, and U's window closes after P was sent: wrong (finding 3, already on `main`).

## Do the new tests fail without the fix?

Yes. With `main`'s `optimistic.ts` and `standIns.tsx` put back in the working tree, all 5 new tests fail (3 and 2).
With the branch's files they pass. The TintedButton test only reads the source text, so it cannot catch finding 1.

## Repo rules

Only files on the list changed. There are no secrets, no personal data and no hard-coded paths. No commit, file or
branch in the diff names the AI vendor.

## Tests

Each run was wrapped in `timeout 900`.

- Root (the `tests` files): `pnpm exec vitest run unit/plmn08-fix1-optimistic.test.ts unit/plmn08-fix1-tinted-button.test.ts`.
  Test Files 2 passed (2), Tests 5 passed (5).
- Same two tests with `main`'s versions of the two files: Tests 5 failed (5), as expected. The branch files were
  restored afterwards.
- `apps/mobile`: `pnpm exec vitest run src/shell/__tests__/optimistic.test.tsx`. Test Files 1 passed (1), Tests 20
  passed (20).
- `apps/mobile`, after `pnpm -r --filter=@tonightly/mobile^... run build`:
  `vitest run src/shell/__tests__/components.test.tsx src/shell/__tests__/reskin.test.tsx`. Test Files 2 passed (2),
  Tests 58 passed (58). `reskin.test.tsx` draws ConsentCard, so it draws TintedButton.
- `apps/mobile`: `pnpm exec tsc --noEmit`: 0 errors.
- Reviewer probes, scratch files that were not committed:
  - an optimistic-core test for findings 2 and 3; both cases fail as described.
  - react-native-web's style compiler run on TintedButton's style, for finding 1.
- NOT RUN: no database or device tests touch this diff.
- The workspace install stopped on ignored build scripts (esbuild, sharp), but the packages installed and every run
  above worked. Turbo could not start its tasks here ("Exec format error"), so the packages were built with
  `pnpm -r run build`.
